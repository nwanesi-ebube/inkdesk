/**
 * Generates build/icon.png (1024x1024) and build/icon.ico (multi-size 16..256)
 * from the Inkdesk icon geometry using pure Node.js built-ins (zero external deps).
 *
 * If generation ever fails, prints clear instructions for supplying your own
 * build/icon.png and build/icon.ico.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const BUILD_DIR = path.join(ROOT, 'build');
const OUT_PNG = path.join(BUILD_DIR, 'icon.png');
const OUT_ICO = path.join(BUILD_DIR, 'icon.ico');

// ---------------------------------------------------------------------------
// Minimal PNG encoder (RGBA 8-bit)
// ---------------------------------------------------------------------------

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filter type 0 (None)
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Signed-distance shape helpers matching build/icon.svg (1024x1024 space)
// ---------------------------------------------------------------------------

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function sdRoundedRect(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return out + inside - r;
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp01((pax * bax + pay * bay) / (bax * bax + bay * bay));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function sdPolygon(px, py, verts) {
  let d = Infinity;
  let s = 1;
  for (let i = 0, j = verts.length - 1; i < verts.length; j = i, i += 1) {
    const [ix, iy] = verts[i];
    const [jx, jy] = verts[j];
    const ex = jx - ix;
    const ey = jy - iy;
    const wx = px - ix;
    const wy = py - iy;
    const t = clamp01((wx * ex + wy * ey) / (ex * ex + ey * ey));
    const bx = wx - ex * t;
    const by = wy - ey * t;
    d = Math.min(d, bx * bx + by * by);
    const c1 = py >= iy;
    const c2 = py < jy;
    const c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}

function blendOver(buf, idx, r, g, b, alpha) {
  if (alpha <= 0) return;
  const da = buf[idx + 3] / 255;
  const outA = alpha + da * (1 - alpha);
  if (outA <= 0) return;
  buf[idx] = Math.round((r * alpha + buf[idx] * da * (1 - alpha)) / outA);
  buf[idx + 1] = Math.round((g * alpha + buf[idx + 1] * da * (1 - alpha)) / outA);
  buf[idx + 2] = Math.round((b * alpha + buf[idx + 2] * da * (1 - alpha)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

const PEN_VERTS = [
  [588, 696],
  [732, 448],
  [808, 492],
  [664, 740],
  [576, 772],
];

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const scale = 1024 / size;
  const aa = Math.max(1.0, scale * 0.9);

  const cov = (dist) => clamp01(0.5 - dist / aa);

  for (let y = 0; y < size; y += 1) {
    const py = (y + 0.5) * scale;
    for (let x = 0; x < size; x += 1) {
      const px = (x + 0.5) * scale;
      const idx = (y * size + x) * 4;

      // 1. Background ink-blue rounded square
      const bgCov = cov(sdRoundedRect(px, py, 512, 512, 512, 512, 216));
      if (bgCov <= 0) continue;
      blendOver(rgba, idx, 0x22, 0x53, 0xc8, bgCov);

      // 2. White notebook page
      const pageCov = cov(sdRoundedRect(px, py, 484, 512, 268, 320, 56));
      if (pageCov > 0) blendOver(rgba, idx, 0xff, 0xff, 0xff, pageCov);

      // 3. Yellow index tab sticking out right edge
      const tabCov = cov(sdRoundedRect(px, py, 800, 384, 48, 96, 40));
      // Keep left edge flat against page
      const tabClip = px >= 752 - aa * 0.5 ? tabCov : 0;
      if (tabClip > 0) blendOver(rgba, idx, 0xff, 0xe1, 0x4d, tabClip);

      // 4. Ruled lines (#D5DCE6)
      const l1 = cov(sdSegment(px, py, 304, 336, 664, 336) - 12);
      const l2 = cov(sdSegment(px, py, 304, 448, 620, 448) - 12);
      const l3 = cov(sdSegment(px, py, 304, 560, 536, 560) - 12);
      const lineCov = Math.max(l1, l2, l3);
      if (lineCov > 0) blendOver(rgba, idx, 0xd5, 0xdc, 0xe6, lineCov);

      // 5. Yellow highlighter stroke
      const hlCov = cov(sdSegment(px, py, 304, 672, 492, 672) - 16);
      if (hlCov > 0) blendOver(rgba, idx, 0xff, 0xe1, 0x4d, hlCov);

      // 6. Dark ink pen polygon
      const penCov = cov(sdPolygon(px, py, PEN_VERTS));
      if (penCov > 0) blendOver(rgba, idx, 0x17, 0x23, 0x3f, penCov);

      // 7. Yellow dot accent on pen body
      const dotCov = cov(Math.hypot(px - 696, py - 592) - 20);
      if (dotCov > 0) blendOver(rgba, idx, 0xff, 0xe1, 0x4d, dotCov);
    }
  }
  return rgba;
}

// ---------------------------------------------------------------------------
// Pack multiple PNG frames into a valid Windows .ico container
// ---------------------------------------------------------------------------

function encodeIco(pngEntries) {
  const count = pngEntries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: ICO
  header.writeUInt16LE(count, 4);

  const dir = Buffer.alloc(count * 16);
  let offset = 6 + count * 16;
  const buffers = [];

  for (let i = 0; i < count; i += 1) {
    const { size, png } = pngEntries[i];
    const base = i * 16;
    dir[base] = size >= 256 ? 0 : size; // width (0 means 256)
    dir[base + 1] = size >= 256 ? 0 : size; // height
    dir[base + 2] = 0; // palette count
    dir[base + 3] = 0; // reserved
    dir.writeUInt16LE(1, base + 4); // colour planes
    dir.writeUInt16LE(32, base + 6); // bits per pixel
    dir.writeUInt32LE(png.length, base + 8);
    dir.writeUInt32LE(offset, base + 12);
    offset += png.length;
    buffers.push(png);
  }

  return Buffer.concat([header, dir, ...buffers]);
}

function main() {
  try {
    fs.mkdirSync(BUILD_DIR, { recursive: true });

    const png1024 = encodePng(1024, 1024, renderIcon(1024));
    fs.writeFileSync(OUT_PNG, png1024);

    const icoSizes = [16, 24, 32, 48, 64, 128, 256];
    const icoEntries = icoSizes.map((size) => ({
      size,
      png: encodePng(size, size, renderIcon(size)),
    }));
    const icoBuffer = encodeIco(icoEntries);
    fs.writeFileSync(OUT_ICO, icoBuffer);

    console.log(
      `Generated icons:\n  - ${path.relative(ROOT, OUT_PNG)} (1024x1024, ${png1024.length} bytes)\n  - ${path.relative(ROOT, OUT_ICO)} (${icoSizes.join(', ')} px, ${icoBuffer.length} bytes)`,
    );
  } catch (err) {
    console.error('Failed to generate desktop app icons automatically.');
    console.error(err instanceof Error ? err.message : String(err));
    console.error('');
    console.error('To supply your own icons manually:');
    console.error('  1. Export build/icon.svg as a 1024x1024 PNG and save it as build/icon.png.');
    console.error('  2. Convert build/icon.png to a Windows .ico containing 16, 32, 48, and 256 px sizes and save it as build/icon.ico.');
    console.error('  3. Re-run the desktop build.');
    process.exit(1);
  }
}

main();
