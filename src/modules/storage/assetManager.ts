import { useEffect, useState } from 'react';
import type { Asset } from '../../types/inkdesk';
import { db } from './db';

export interface StorageHealthInfo {
  usage: number;
  quota: number;
  percentUsed: number;
  nearlyFull: boolean;
  warningMessage: string | null;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function getFileExtension(filename: string): string {
  const parts = filename.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function inferMimeType(file: Pick<File, 'name' | 'type'>): string {
  if (file.type && file.type.trim().length > 0) return file.type;
  const ext = getFileExtension(file.name);
  switch (ext) {
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
    case 'gif':
      return 'image/gif';
    case 'mp3':
      return 'audio/mpeg';
    case 'wav':
      return 'audio/wav';
    case 'ogg':
      return 'audio/ogg';
    case 'm4a':
      return 'audio/mp4';
    case 'aac':
      return 'audio/aac';
    case 'flac':
      return 'audio/flac';
    case 'mp4':
      return 'video/mp4';
    case 'webm':
      return 'video/webm';
    case 'mov':
      return 'video/quicktime';
    case 'ogv':
      return 'video/ogg';
    case 'pdf':
      return 'application/pdf';
    case 'docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case 'doc':
      return 'application/msword';
    case 'xlsx':
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    case 'xls':
      return 'application/vnd.ms-excel';
    case 'pptx':
      return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    case 'ppt':
      return 'application/vnd.ms-powerpoint';
    default:
      return 'application/octet-stream';
  }
}

export async function estimateStorageHealth(): Promise<StorageHealthInfo> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
      return { usage: 0, quota: 0, percentUsed: 0, nearlyFull: false, warningMessage: null };
    }
    const est = await navigator.storage.estimate();
    const usage = est.usage ?? 0;
    const quota = est.quota ?? 0;
    if (quota <= 0) {
      return { usage, quota: 0, percentUsed: 0, nearlyFull: false, warningMessage: null };
    }
    const percentUsed = Math.min(100, Math.round((usage / quota) * 100));
    const remaining = quota - usage;
    const nearlyFull = percentUsed >= 80 || remaining < 25 * 1024 * 1024;
    const warningMessage = nearlyFull
      ? `Browser storage is nearly full (${percentUsed}% used, ${formatBytes(Math.max(0, remaining))} remaining). Delete unused recordings or documents from the Recycle bin before adding very large files.`
      : null;
    return { usage, quota, percentUsed, nearlyFull, warningMessage };
  } catch {
    return { usage: 0, quota: 0, percentUsed: 0, nearlyFull: false, warningMessage: null };
  }
}

export async function readBlobWithProgress(
  blob: Blob,
  onProgress?: (percent: number) => void,
): Promise<ArrayBuffer> {
  onProgress?.(5);
  const total = blob.size;
  if (typeof blob.stream === 'function' && total > 256 * 1024) {
    const reader = blob.stream().getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        if (total > 0) {
          onProgress?.(Math.min(95, Math.round((received / total) * 90) + 5));
        }
      }
    }
    const merged = new Uint8Array(received);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    onProgress?.(100);
    return merged.buffer;
  }
  const buf = await blob.arrayBuffer();
  onProgress?.(100);
  return buf;
}

async function computeBlobSha256(buf: ArrayBuffer): Promise<string | undefined> {
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle?.digest) return undefined;
    const digest = await crypto.subtle.digest('SHA-256', buf);
    const bytes = new Uint8Array(digest);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return undefined;
  }
}

export async function saveFileAsAsset(
  blob: Blob,
  name: string,
  mimeType: string,
  onProgress?: (percent: number, stage?: string) => void,
): Promise<{ asset: Asset; deduplicated: boolean; storageWarning: string | null }> {
  if (blob.size <= 0) {
    throw new Error(`“${name}” is empty (0 bytes). Choose a valid non-empty file.`);
  }

  const healthBefore = await estimateStorageHealth();
  if (healthBefore.quota > 0 && healthBefore.usage + blob.size > healthBefore.quota) {
    throw new Error(
      `Not enough browser storage space for “${name}” (${formatBytes(blob.size)}). Free up space or empty the Recycle bin first.`,
    );
  }

  onProgress?.(10, `Reading ${name}…`);
  const buffer = await readBlobWithProgress(blob, (pct) =>
    onProgress?.(Math.round(pct * 0.7), `Reading ${name}…`),
  );

  onProgress?.(78, 'Checking stored files…');
  const hash = await computeBlobSha256(buffer);

  await db.open();
  if (hash) {
    const existing = await db.assets.filter((a) => a.size === blob.size && a.hash === hash).first();
    if (existing) {
      onProgress?.(100, 'Reused existing stored asset');
      const healthAfter = await estimateStorageHealth();
      return {
        asset: existing,
        deduplicated: true,
        storageWarning: healthAfter.warningMessage,
      };
    }
  }

  const cleanMime = mimeType || 'application/octet-stream';
  const storedBlob = new Blob([buffer], { type: cleanMime });
  const asset: Asset = {
    id: crypto.randomUUID(),
    name,
    mimeType: cleanMime,
    size: storedBlob.size,
    data: storedBlob,
    createdAt: Date.now(),
    hash,
  };

  onProgress?.(90, 'Saving to notebook storage…');
  try {
    await db.assets.put(asset);
  } catch (err) {
    if (err instanceof Error && err.name === 'QuotaExceededError') {
      throw new Error(
        `Browser storage became full while saving “${name}”. Delete unused media or pages and try again.`,
      );
    }
    throw err;
  }

  onProgress?.(100, 'Saved');
  const healthAfter = await estimateStorageHealth();
  return {
    asset,
    deduplicated: false,
    storageWarning: healthAfter.warningMessage,
  };
}

export async function getAssetById(assetId: string): Promise<Asset | undefined> {
  await db.open();
  return db.assets.get(assetId);
}

// Shared reference-free session cache of ObjectURLs backed by IndexedDB Assets
const objectUrlCache = new Map<string, { url: string; asset: Asset }>();
const inFlightLoads = new Map<string, Promise<{ url: string; asset: Asset } | null>>();

export async function resolveAssetUrl(
  assetId: string,
): Promise<{ url: string; asset: Asset } | null> {
  const cached = objectUrlCache.get(assetId);
  if (cached) return cached;

  const inflight = inFlightLoads.get(assetId);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const asset = await getAssetById(assetId);
      if (!asset) return null;
      const url = URL.createObjectURL(asset.data);
      const entry = { url, asset };
      objectUrlCache.set(assetId, entry);
      return entry;
    } finally {
      inFlightLoads.delete(assetId);
    }
  })();

  inFlightLoads.set(assetId, promise);
  return promise;
}

export function useAssetResource(assetId: string): {
  url: string | null;
  asset: Asset | null;
  loading: boolean;
  missing: boolean;
} {
  const initial = objectUrlCache.get(assetId) ?? null;
  const [state, setState] = useState<{
    url: string | null;
    asset: Asset | null;
    loading: boolean;
    missing: boolean;
  }>({
    url: initial?.url ?? null,
    asset: initial?.asset ?? null,
    loading: !initial,
    missing: false,
  });

  useEffect(() => {
    let active = true;
    const cached = objectUrlCache.get(assetId);
    if (cached) {
      setState({ url: cached.url, asset: cached.asset, loading: false, missing: false });
      return;
    }
    setState({ url: null, asset: null, loading: true, missing: false });
    void resolveAssetUrl(assetId)
      .then((res) => {
        if (!active) return;
        if (!res) {
          setState({ url: null, asset: null, loading: false, missing: true });
        } else {
          setState({ url: res.url, asset: res.asset, loading: false, missing: false });
        }
      })
      .catch(() => {
        if (active) setState({ url: null, asset: null, loading: false, missing: true });
      });
    return () => {
      active = false;
    };
  }, [assetId]);

  return state;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const SUPPORTED_IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);
const SUPPORTED_AUDIO_EXTS = new Set(['mp3', 'wav', 'ogg', 'webm', 'm4a', 'aac', 'flac']);
const SUPPORTED_VIDEO_EXTS = new Set(['mp4', 'webm', 'ogv', 'mov']);

export function isSupportedImageFile(file: Pick<File, 'name' | 'type'>): boolean {
  const mime = inferMimeType(file).toLowerCase();
  const ext = getFileExtension(file.name);
  if (
    mime === 'image/png' ||
    mime === 'image/jpeg' ||
    mime === 'image/webp' ||
    mime === 'image/gif'
  ) {
    return true;
  }
  return SUPPORTED_IMAGE_EXTS.has(ext);
}

export function isSupportedAudioFile(file: Pick<File, 'name' | 'type'>): boolean {
  const mime = inferMimeType(file).toLowerCase();
  const ext = getFileExtension(file.name);
  return mime.startsWith('audio/') || SUPPORTED_AUDIO_EXTS.has(ext);
}

export function isSupportedVideoFile(file: Pick<File, 'name' | 'type'>): boolean {
  const mime = inferMimeType(file).toLowerCase();
  const ext = getFileExtension(file.name);
  return mime.startsWith('video/') || SUPPORTED_VIDEO_EXTS.has(ext);
}

export async function validateImageBlob(
  blob: Blob,
  fileName: string,
): Promise<{ width: number; height: number }> {
  if (blob.size <= 0) {
    throw new Error(`“${fileName}” is empty and cannot be inserted as an image.`);
  }
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<{ width: number; height: number }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          resolve({ width: img.naturalWidth, height: img.naturalHeight });
        } else {
          reject(
            new Error(
              `“${fileName}” has invalid image dimensions and may be damaged. Try saving it again as PNG, JPG, WEBP, or GIF.`,
            ),
          );
        }
      };
      img.onerror = () => {
        reject(
          new Error(
            `Could not decode “${fileName}”. The file may be damaged or is not a valid PNG, JPG, WEBP, or GIF image.`,
          ),
        );
      };
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function validateMediaBlob(
  blob: Blob,
  kind: 'audio' | 'video',
  fileName: string,
): Promise<void> {
  if (blob.size <= 0) {
    throw new Error(`“${fileName}” is empty and cannot be played.`);
  }
  const url = URL.createObjectURL(blob);
  try {
    await new Promise<void>((resolve, reject) => {
      const el = document.createElement(kind);
      let settled = false;
      const done = (err?: Error) => {
        if (settled) return;
        settled = true;
        el.removeAttribute('src');
        el.load();
        if (err) reject(err);
        else resolve();
      };
      const timer = window.setTimeout(() => {
        done(
          new Error(
            `Could not read “${fileName}” as ${kind}. The file may be damaged or use a codec your browser cannot play.`,
          ),
        );
      }, 4500);
      el.onloadedmetadata = () => {
        window.clearTimeout(timer);
        done();
      };
      el.onerror = () => {
        window.clearTimeout(timer);
        done(
          new Error(
            `“${fileName}” could not be decoded as ${kind}. Check that the file is not damaged and uses MP3, WAV, OGG, WebM, or MP4.`,
          ),
        );
      };
      el.preload = 'metadata';
      el.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
