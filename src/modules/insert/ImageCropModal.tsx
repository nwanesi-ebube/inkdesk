import React, { useEffect, useRef, useState } from 'react';
import { Crop, RotateCcw, X } from 'lucide-react';
import type { ImageElement } from '../../types/inkdesk';
import { useAssetResource } from '../storage/assetManager';

interface ImageCropModalProps {
  image: ImageElement | null;
  onApplyCrop: (
    orig: ImageElement,
    crop: { x: number; y: number; width: number; height: number } | undefined,
    nextSize: { width: number; height: number },
  ) => void;
  onClose: () => void;
}

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  image,
  onApplyCrop,
  onClose,
}) => {
  const { url } = useAssetResource(image?.assetId ?? '');
  const [cropRect, setCropRect] = useState({ x: 0, y: 0, width: 1, height: 1 });
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se';
    startClientX: number;
    startClientY: number;
    orig: { x: number; y: number; width: number; height: number };
  } | null>(null);

  useEffect(() => {
    if (!image) return;
    setCropRect(image.crop ? { ...image.crop } : { x: 0, y: 0, width: 1, height: 1 });
  }, [image]);

  if (!image) return null;

  const startHandle = (
    e: React.PointerEvent,
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se',
  ) => {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      mode,
      startClientX: e.clientX,
      startClientY: e.clientY,
      orig: { ...cropRect },
    };
  };

  const onMove = (e: React.PointerEvent) => {
    const ds = dragRef.current;
    const stage = stageRef.current;
    if (!ds || !stage) return;
    const box = stage.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) return;

    const dx = (e.clientX - ds.startClientX) / box.width;
    const dy = (e.clientY - ds.startClientY) / box.height;
    const minSpan = 0.08;

    let { x, y, width, height } = ds.orig;
    if (ds.mode === 'move') {
      x = Math.max(0, Math.min(1 - width, x + dx));
      y = Math.max(0, Math.min(1 - height, y + dy));
    } else {
      const right = x + width;
      const bottom = y + height;
      if (ds.mode === 'nw' || ds.mode === 'sw') {
        const nextX = Math.max(0, Math.min(right - minSpan, x + dx));
        width = right - nextX;
        x = nextX;
      }
      if (ds.mode === 'ne' || ds.mode === 'se') {
        width = Math.max(minSpan, Math.min(1 - x, width + dx));
      }
      if (ds.mode === 'nw' || ds.mode === 'ne') {
        const nextY = Math.max(0, Math.min(bottom - minSpan, y + dy));
        height = bottom - nextY;
        y = nextY;
      }
      if (ds.mode === 'sw' || ds.mode === 'se') {
        height = Math.max(minSpan, Math.min(1 - y, height + dy));
      }
    }

    setCropRect({
      x: Math.round(x * 1000) / 1000,
      y: Math.round(y * 1000) / 1000,
      width: Math.round(width * 1000) / 1000,
      height: Math.round(height * 1000) / 1000,
    });
  };

  const onUp = (e: React.PointerEvent) => {
    dragRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleApply = () => {
    const prevCrop = image.crop ?? { x: 0, y: 0, width: 1, height: 1 };
    const isFull =
      cropRect.x <= 0.005 &&
      cropRect.y <= 0.005 &&
      cropRect.width >= 0.99 &&
      cropRect.height >= 0.99;
    const nextCrop = isFull ? undefined : cropRect;
    const targetCrop = nextCrop ?? { x: 0, y: 0, width: 1, height: 1 };

    const nextSize = {
      width: Math.max(48, Math.round(image.size.width * (targetCrop.width / prevCrop.width))),
      height: Math.max(36, Math.round(image.size.height * (targetCrop.height / prevCrop.height))),
    };
    onApplyCrop(image, nextCrop, nextSize);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Crop image"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--ink-border)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Crop className="h-4 w-4 text-[var(--ink-accent)]" />
            <h2 className="text-base font-semibold">Crop image</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close crop dialog"
            className="rounded-lg p-1 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center gap-3 overflow-auto bg-[var(--ink-desk)] p-6">
          {url ? (
            <div ref={stageRef} className="relative inline-block max-h-[55vh] select-none overflow-hidden rounded shadow-lg">
              <img
                src={url}
                alt="Crop preview"
                draggable={false}
                className="block max-h-[55vh] max-w-full object-contain"
              />
              {/* Dimmed overlay outside crop box */}
              <div
                onPointerDown={(e) => startHandle(e, 'move')}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
                style={{
                  left: `${cropRect.x * 100}%`,
                  top: `${cropRect.y * 100}%`,
                  width: `${cropRect.width * 100}%`,
                  height: `${cropRect.height * 100}%`,
                  boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.55)',
                }}
                className="absolute cursor-move border-2 border-white"
              >
                {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                  <div
                    key={corner}
                    onPointerDown={(e) => startHandle(e, corner)}
                    onPointerMove={onMove}
                    onPointerUp={onUp}
                    onPointerCancel={onUp}
                    className={`absolute h-3.5 w-3.5 rounded-sm border border-[var(--ink-accent)] bg-white shadow ${
                      corner === 'nw'
                        ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                        : corner === 'ne'
                          ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                          : corner === 'sw'
                            ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                            : '-right-1.5 -bottom-1.5 cursor-nwse-resize'
                    }`}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="py-10 text-sm text-[var(--ink-text-muted)]">Loading image…</div>
          )}

          <p className="text-xs text-[var(--ink-text-muted)]">
            Drag the corner handles or move the frame. Cropping is non-destructive and can be reset or undone anytime.
          </p>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--ink-border)] px-5 py-3">
          <button
            type="button"
            onClick={() => setCropRect({ x: 0, y: 0, width: 1, height: 1 })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ink-border)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--ink-surface-muted)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset crop</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--ink-border)] px-4 py-1.5 text-sm font-medium hover:bg-[var(--ink-surface-muted)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="rounded-lg bg-[var(--ink-accent)] px-4 py-1.5 text-sm font-semibold text-white hover:opacity-90"
            >
              Apply crop
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
