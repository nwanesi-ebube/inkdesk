import React from 'react';
import { PEN_TIP_MARKER_OPTIONS } from '../../constants/app';
import type { PenTipMarkerStyle } from '../../types/inkdesk';

interface PenTipMarkerPickerProps {
  value: PenTipMarkerStyle;
  penColour: string;
  penWidth?: number;
  onChange: (style: PenTipMarkerStyle) => void;
  compact?: boolean;
}

const MarkerPreviewSvg: React.FC<{
  style: PenTipMarkerStyle;
  colour: string;
  strokeWidthPx: number;
}> = ({ style, colour, strokeWidthPx }) => {
  const ringR = Math.max(4, Math.min(11, strokeWidthPx * 1.4));
  const dotR = Math.max(2, Math.min(4.5, strokeWidthPx * 0.7));
  return (
    <svg
      width={34}
      height={34}
      viewBox="0 0 34 34"
      className="shrink-0 rounded-md border border-slate-300/70 bg-white shadow-inner"
      aria-hidden="true"
    >
      {/* Subtle contact cross point reference dot for nibs */}
      {style === 'dot' && (
        <>
          <circle cx="17" cy="17" r={dotR + 1.4} fill="rgba(255,255,255,0.95)" />
          <circle cx="17" cy="17" r={dotR} fill={colour} stroke="rgba(15,23,42,0.85)" strokeWidth="0.9" />
        </>
      )}
      {style === 'ring' && (
        <>
          <circle cx="17" cy="17" r={ringR} fill="none" stroke="rgba(15,23,42,0.85)" strokeWidth="1.4" />
        </>
      )}
      {style === 'dot-in-ring' && (
        <>
          <circle cx="17" cy="17" r={Math.max(6, ringR)} fill="none" stroke="rgba(15,23,42,0.85)" strokeWidth="1.2" />
          <circle cx="17" cy="17" r="2.2" fill={colour} />
        </>
      )}
      {style === 'pen-nib' && (
        <g transform="translate(11, 11) rotate(-45)">
          <path d="M0,0 L12,-4 L17,-3 L17,3 L12,4 Z" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.2" />
          <path d="M0,0 L7,-2.2 L7,2.2 Z" fill={colour} />
        </g>
      )}
      {style === 'pencil-tip' && (
        <g transform="translate(10, 10) rotate(-45)">
          <path d="M0,0 L11,-4 L19,-4 L19,4 L11,4 Z" fill="#F3D2A2" stroke="#0F172A" strokeWidth="1.1" />
          <path d="M0,0 L5,-1.8 L5,1.8 Z" fill={colour} />
          <rect x="11" y="-4" width="8" height="8" fill={colour} stroke="#0F172A" strokeWidth="0.9" />
        </g>
      )}
      {style === 'fountain-nib' && (
        <g transform="translate(10, 10) rotate(-45)">
          <path
            d="M0,0 Q7,-5 13,-5 L18,-3 L18,3 L13,5 Q7,5 0,0 Z"
            fill="#E2E8F0"
            stroke="#0F172A"
            strokeWidth="1.2"
          />
          <line x1="0" y1="0" x2="9" y2="0" stroke={colour} strokeWidth="1.1" />
          <circle cx="9.8" cy="0" r="1.5" fill={colour} />
        </g>
      )}
      {style === 'crosshair' && (
        <g stroke="#0F172A" strokeWidth="1.1">
          <line x1="17" y1="7" x2="17" y2="14" />
          <line x1="17" y1="20" x2="17" y2="27" />
          <line x1="7" y1="17" x2="14" y2="17" />
          <line x1="20" y1="17" x2="27" y2="17" />
          <circle cx="17" cy="17" r="1.1" fill={colour} stroke="none" />
        </g>
      )}
      {style === 'system' && (
        <path
          d="M12,7 L12,24 L16.2,19.8 L19.6,26.2 L22.2,24.8 L18.8,18.4 L24.5,18.4 Z"
          fill="#FFFFFF"
          stroke="#0F172A"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )}
      {style === 'none' && (
        <g stroke="#94A3B8" strokeWidth="1.2" strokeDasharray="3 2">
          <rect x="8" y="8" width="18" height="18" rx="4" fill="none" />
          <line x1="10" y1="24" x2="24" y2="10" strokeDasharray="none" />
        </g>
      )}
    </svg>
  );
};

export const PenTipMarkerPicker: React.FC<PenTipMarkerPickerProps> = ({
  value,
  penColour,
  penWidth = 3.2,
  onChange,
  compact = false,
}) => {
  return (
    <div
      className={compact ? 'grid grid-cols-1 gap-1' : 'grid gap-2 sm:grid-cols-3'}
      role="radiogroup"
      aria-label="Pen tip marker style"
    >
      {PEN_TIP_MARKER_OPTIONS.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.id)}
            className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors ${
              active
                ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)] hover:bg-[var(--ink-surface-muted)]'
            }`}
          >
            <MarkerPreviewSvg style={opt.id} colour={penColour} strokeWidthPx={penWidth} />
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-[var(--ink-text)]">{opt.label}</div>
              {!compact && (
                <div className="line-clamp-1 text-[10px] text-[var(--ink-text-muted)]">
                  {opt.description}
                </div>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
};
