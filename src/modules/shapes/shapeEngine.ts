import type {
  ConnectorEndpointAnchor,
  PageElement,
  Point2D,
  ShapeDataPayload,
  ShapeElement,
  ShapeKind,
  ShapePortName,
} from '../../types/inkdesk';

function drawArrowhead(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  strokeWidth: number,
): void {
  const angle = Math.atan2(toY - fromY, toX - fromX);
  const headLen = Math.max(10, strokeWidth * 3.8);
  const spread = Math.PI / 6.5;

  ctx.beginPath();
  ctx.moveTo(toX, toY);
  ctx.lineTo(
    toX - headLen * Math.cos(angle - spread),
    toY - headLen * Math.sin(angle - spread),
  );
  ctx.moveTo(toX, toY);
  ctx.lineTo(
    toX - headLen * Math.cos(angle + spread),
    toY - headLen * Math.sin(angle + spread),
  );
  ctx.stroke();
}

export function renderShapeElement(
  ctx: CanvasRenderingContext2D,
  shape: ShapeElement,
): void {
  const { position, size, rotation, shapeKind, strokeColour, fillColour, strokeWidth, opacity, data } =
    shape;
  const cx = position.x + size.width / 2;
  const cy = position.y + size.height / 2;

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = strokeColour;
  ctx.lineWidth = strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const hasFill = fillColour && fillColour !== 'transparent';
  if (hasFill) {
    ctx.fillStyle = fillColour;
  }

  // Line-based shapes store exact endpoints in data (in page units)
  if (shapeKind === 'line' || shapeKind === 'arrow' || shapeKind === 'connector') {
    const x1 = data.x1 ?? position.x;
    const y1 = data.y1 ?? position.y;
    const x2 = data.x2 ?? position.x + size.width;
    const y2 = data.y2 ?? position.y + size.height;

    // Apply rotation around bounding center if user rotated a line/arrow
    if (rotation !== 0) {
      ctx.translate(cx, cy);
      ctx.rotate(rotation);
      ctx.translate(-cx, -cy);
    }

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    if (shapeKind === 'arrow' || shapeKind === 'connector') {
      drawArrowhead(ctx, x1, y1, x2, y2, strokeWidth);
    }

    ctx.restore();
    return;
  }

  if (shapeKind === 'curve') {
    const x1 = data.x1 ?? position.x;
    const y1 = data.y1 ?? position.y + size.height;
    const x2 = data.x2 ?? position.x + size.width;
    const y2 = data.y2 ?? position.y;
    const qx = data.cx ?? (x1 + x2) / 2;
    const qy = data.cy ?? Math.min(y1, y2) - Math.max(30, size.height * 0.45);

    if (rotation !== 0) {
      ctx.translate(cx, cy);
      ctx.rotate(rotation);
      ctx.translate(-cx, -cy);
    }

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(qx, qy, x2, y2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Transform around shape center for box/closed shapes
  ctx.translate(cx, cy);
  if (rotation !== 0) {
    ctx.rotate(rotation);
  }
  const hw = size.width / 2;
  const hh = size.height / 2;

  if (shapeKind === 'rectangle' || shapeKind === 'square') {
    ctx.beginPath();
    ctx.rect(-hw, -hh, size.width, size.height);
    if (hasFill) ctx.fill();
    ctx.stroke();
  } else if (shapeKind === 'circle' || shapeKind === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(1, hw), Math.max(1, hh), 0, 0, Math.PI * 2);
    if (hasFill) ctx.fill();
    ctx.stroke();
  } else if (shapeKind === 'arc') {
    const startRad = ((data.startAngleDeg ?? 0) * Math.PI) / 180;
    const endRad = ((data.endAngleDeg ?? 360) * Math.PI) / 180;
    const r = Math.max(1, Math.min(hw, hh));
    ctx.beginPath();
    ctx.arc(0, 0, r, startRad, endRad);
    if (hasFill && Math.abs((data.endAngleDeg ?? 360) - (data.startAngleDeg ?? 0)) >= 359) {
      ctx.fill();
    }
    ctx.stroke();
  } else if (shapeKind === 'triangle') {
    ctx.beginPath();
    ctx.moveTo(0, -hh);
    ctx.lineTo(hw, hh);
    ctx.lineTo(-hw, hh);
    ctx.closePath();
    if (hasFill) ctx.fill();
    ctx.stroke();
  } else if (shapeKind === 'polygon') {
    const sides = Math.max(3, data.sides ?? 6);
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / sides;
      const px = Math.cos(a) * hw;
      const py = Math.sin(a) * hh;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (hasFill) ctx.fill();
    ctx.stroke();
  } else if (shapeKind === 'star') {
    const spikes = 5;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / spikes;
      const factor = i % 2 === 0 ? 1 : 0.42;
      const px = Math.cos(a) * hw * factor;
      const py = Math.sin(a) * hh * factor;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (hasFill) ctx.fill();
    ctx.stroke();
  } else if (shapeKind === 'freeform') {
    const pts = data.points ?? [];
    if (pts.length > 0) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x - hw, pts[0].y - hh);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x - hw, pts[i].y - hh);
      }
      ctx.closePath();
      if (hasFill) ctx.fill();
      ctx.stroke();
    }
  } else if (shapeKind === 'speech-bubble') {
    const bodyH = size.height * 0.78;
    const bodyTop = -hh;
    const bodyBottom = bodyTop + bodyH;
    const r = Math.min(12, size.width * 0.15, bodyH * 0.25);

    ctx.beginPath();
    ctx.moveTo(-hw + r, bodyTop);
    ctx.lineTo(hw - r, bodyTop);
    ctx.quadraticCurveTo(hw, bodyTop, hw, bodyTop + r);
    ctx.lineTo(hw, bodyBottom - r);
    ctx.quadraticCurveTo(hw, bodyBottom, hw - r, bodyBottom);
    ctx.lineTo(-hw + size.width * 0.36, bodyBottom);
    ctx.lineTo(-hw + size.width * 0.18, hh);
    ctx.lineTo(-hw + size.width * 0.22, bodyBottom);
    ctx.lineTo(-hw + r, bodyBottom);
    ctx.quadraticCurveTo(-hw, bodyBottom, -hw, bodyBottom - r);
    ctx.lineTo(-hw, bodyTop + r);
    ctx.quadraticCurveTo(-hw, bodyTop, -hw + r, bodyTop);
    ctx.closePath();
    if (hasFill) ctx.fill();
    ctx.stroke();
  } else if (shapeKind === 'callout') {
    const boxLeft = -hw + size.width * 0.22;
    const boxW = Math.max(16, size.width * 0.78);
    const boxH = Math.max(16, size.height * 0.72);
    const boxTop = -hh;
    const r = Math.min(8, boxW * 0.12, boxH * 0.2);

    // Rounded callout box
    ctx.beginPath();
    ctx.roundRect(boxLeft, boxTop, boxW, boxH, r);
    if (hasFill) ctx.fill();
    ctx.stroke();

    // Leader line + dot pointing to bottom-left target
    ctx.beginPath();
    ctx.moveTo(boxLeft, boxTop + boxH * 0.55);
    ctx.lineTo(-hw + 4, hh - 4);
    ctx.stroke();

    ctx.save();
    ctx.fillStyle = strokeColour;
    ctx.beginPath();
    ctx.arc(-hw + 4, hh - 4, Math.max(2.5, strokeWidth * 1.1), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

export function buildShapeElement(params: {
  pageId: string;
  shapeKind: ShapeKind;
  position: Point2D;
  size: { width: number; height: number };
  strokeColour: string;
  fillColour: string;
  strokeWidth: number;
  opacity: number;
  layerOrder: number;
  rotation?: number;
  data?: ShapeDataPayload;
}): ShapeElement {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    pageId: params.pageId,
    type: 'shape',
    shapeKind: params.shapeKind,
    position: params.position,
    size: {
      width: Math.max(1, params.size.width),
      height: Math.max(1, params.size.height),
    },
    rotation: params.rotation ?? 0,
    layerOrder: params.layerOrder,
    groupId: null,
    strokeColour: params.strokeColour,
    fillColour: params.fillColour,
    strokeWidth: params.strokeWidth,
    opacity: params.opacity,
    data: params.data ?? {},
    createdAt: now,
    updatedAt: now,
  };
}

export function getShapePorts(shape: ShapeElement): Record<ShapePortName, Point2D> {
  const cx = shape.position.x + shape.size.width / 2;
  const cy = shape.position.y + shape.size.height / 2;
  const hw = shape.size.width / 2;
  const hh = shape.size.height / 2;

  const rotatePt = (dx: number, dy: number): Point2D => {
    if (!shape.rotation) return { x: cx + dx, y: cy + dy };
    const cos = Math.cos(shape.rotation);
    const sin = Math.sin(shape.rotation);
    return {
      x: cx + dx * cos - dy * sin,
      y: cy + dx * sin + dy * cos,
    };
  };

  return {
    center: { x: cx, y: cy },
    top: rotatePt(0, -hh),
    right: rotatePt(hw, 0),
    bottom: rotatePt(0, hh),
    left: rotatePt(-hw, 0),
  };
}

export function findNearestShapePort(
  elements: readonly PageElement[],
  point: Point2D,
  maxDistance = 24,
): { anchor: ConnectorEndpointAnchor; point: Point2D } | null {
  let bestDist = maxDistance;
  let result: { anchor: ConnectorEndpointAnchor; point: Point2D } | null = null;

  for (const el of elements) {
    if (el.type !== 'shape') continue;
    if (el.shapeKind === 'connector' || el.shapeKind === 'line' || el.shapeKind === 'arrow') {
      continue;
    }
    const ports = getShapePorts(el);
    const portNames: ShapePortName[] = ['top', 'right', 'bottom', 'left', 'center'];
    for (const port of portNames) {
      const pt = ports[port];
      const d = Math.hypot(pt.x - point.x, pt.y - point.y);
      if (d <= bestDist) {
        bestDist = d;
        result = { anchor: { elementId: el.id, port }, point: pt };
      }
    }
  }

  return result;
}

export function updateConnectorsForMovedElements(
  updatedElementsMap: Map<string, PageElement>,
  allPageElements: readonly PageElement[],
): ShapeElement[] {
  const updatedConnectors: ShapeElement[] = [];

  for (const el of allPageElements) {
    if (el.type !== 'shape' || el.shapeKind !== 'connector') continue;
    const baseConn = (updatedElementsMap.get(el.id) as ShapeElement | undefined) ?? el;
    const startAnchor = baseConn.data.startAnchor;
    const endAnchor = baseConn.data.endAnchor;
    if (!startAnchor && !endAnchor) continue;

    let x1 = baseConn.data.x1 ?? baseConn.position.x;
    let y1 = baseConn.data.y1 ?? baseConn.position.y;
    let x2 = baseConn.data.x2 ?? baseConn.position.x + baseConn.size.width;
    let y2 = baseConn.data.y2 ?? baseConn.position.y + baseConn.size.height;
    let changed = false;

    if (startAnchor) {
      const target = updatedElementsMap.get(startAnchor.elementId);
      if (target && target.type === 'shape') {
        const pt = getShapePorts(target)[startAnchor.port];
        x1 = pt.x;
        y1 = pt.y;
        changed = true;
      }
    }
    if (endAnchor) {
      const target = updatedElementsMap.get(endAnchor.elementId);
      if (target && target.type === 'shape') {
        const pt = getShapePorts(target)[endAnchor.port];
        x2 = pt.x;
        y2 = pt.y;
        changed = true;
      }
    }

    if (changed) {
      const minX = Math.min(x1, x2);
      const minY = Math.min(y1, y2);
      const maxX = Math.max(x1, x2);
      const maxY = Math.max(y1, y2);
      updatedConnectors.push({
        ...baseConn,
        position: { x: minX, y: minY },
        size: { width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) },
        rotation: 0,
        data: {
          ...baseConn.data,
          x1,
          y1,
          x2,
          y2,
        },
        updatedAt: Date.now(),
      });
    }
  }

  return updatedConnectors;
}
