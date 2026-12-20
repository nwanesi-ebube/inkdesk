import React from 'react';
import {
  Brush,
  Feather,
  Highlighter,
  Pen,
  Pencil,
  PenTool,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type { PenIconStyle, PenToolKind } from '../../types/inkdesk';

interface PenIconProps {
  tool: PenToolKind;
  colour: string;
  width: number;
  style?: PenIconStyle;
  active?: boolean;
  compact?: boolean;
}

/**
 * Original upright inline SVG artwork for each pen instrument in Inkdesk.
 * Visually shows live ink colour on tip/band and relative nib thickness.
 */
const UprightPenSvg: React.FC<{
  tool: PenToolKind;
  colour: string;
  width: number;
  compact?: boolean;
}> = ({ tool, colour, width, compact }) => {
  const safeColour = colour || '#17233F';
  const dotRadius = Math.max(1.2, Math.min(4.2, tool === 'highlighter' ? 3.8 : width * 0.42));
  const hClass = compact ? 'h-8 w-5' : 'h-11 w-6';

  if (tool === 'highlighter') {
    return (
      <svg viewBox="0 0 28 52" className={hClass} aria-hidden="true">
        {/* Chisel felt tip */}
        <path d="M9 12 L19 6 L19 18 L9 18 Z" fill={safeColour} stroke="#334155" strokeWidth="1.2" strokeLinejoin="round" />
        {/* Collar */}
        <rect x="7" y="18" width="14" height="5" rx="1.5" fill="#475569" />
        {/* Wide body */}
        <rect x="5" y="23" width="18" height="26" rx="3" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.2" />
        {/* Live colour band */}
        <rect x="6" y="29" width="16" height="9" fill={safeColour} opacity="0.88" />
        {/* Bottom bevel */}
        <rect x="8" y="42" width="12" height="3" rx="1.5" fill="#CBD5E1" />
      </svg>
    );
  }

  if (tool === 'pencil') {
    return (
      <svg viewBox="0 0 28 52" className={hClass} aria-hidden="true">
        {/* Graphite lead point */}
        <path d="M14 3 L17.2 10 L10.8 10 Z" fill={safeColour} />
        {/* Sharpened cedar cone */}
        <path d="M10.8 10 L17.2 10 L20 18 L8 18 Z" fill="#F3D2A2" stroke="#9A6B3A" strokeWidth="1" strokeLinejoin="round" />
        {/* Hex wood barrel */}
        <rect x="8" y="18" width="12" height="24" fill={safeColour} stroke="#334155" strokeWidth="1" />
        <line x1="12" y1="18" x2="12" y2="42" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1.4" />
        <line x1="16" y1="18" x2="16" y2="42" stroke="#000000" strokeOpacity="0.18" strokeWidth="1.2" />
        {/* Metal ferrule */}
        <rect x="8" y="42" width="12" height="4" fill="#CBD5E1" stroke="#64748B" strokeWidth="0.8" />
        {/* Eraser cap */}
        <rect x="8.5" y="46" width="11" height="4" rx="1.5" fill="#F472B6" stroke="#BE185D" strokeWidth="0.8" />
      </svg>
    );
  }

  if (tool === 'fountain') {
    return (
      <svg viewBox="0 0 28 52" className={hClass} aria-hidden="true">
        {/* Split metal nib */}
        <path d="M14 2 L19.5 14 L17.5 19 L10.5 19 L8.5 14 Z" fill="#E2E8F0" stroke="#334155" strokeWidth="1.1" strokeLinejoin="round" />
        <line x1="14" y1="2.5" x2="14" y2="12" stroke="#334155" strokeWidth="0.9" />
        <circle cx="14" cy="12" r="1.4" fill={safeColour} />
        {/* Grip collar */}
        <rect x="9.5" y="19" width="9" height="4" rx="1" fill="#1E293B" />
        {/* Gold ring */}
        <rect x="8.5" y="23" width="11" height="2.4" fill="#D4A017" />
        {/* Classic barrel */}
        <rect x="8" y="25.4" width="12" height="24" rx="3" fill={safeColour} stroke="#1E293B" strokeWidth="1" />
        <rect x="10.2" y="27" width="2.2" height="19" rx="1" fill="#FFFFFF" opacity="0.28" />
      </svg>
    );
  }

  if (tool === 'brush') {
    return (
      <svg viewBox="0 0 28 52" className={hClass} aria-hidden="true">
        {/* Tapered bristle tuft */}
        <path d="M14 2 C17 7 18.8 12.5 17.5 18 L10.5 18 C9.2 12.5 11 7 14 2 Z" fill={safeColour} stroke="#1E293B" strokeWidth="0.9" />
        {/* Ferrule */}
        <path d="M9.5 18 L18.5 18 L17.5 25 L10.5 25 Z" fill="#E2E8F0" stroke="#475569" strokeWidth="1" />
        {/* Tapered handle */}
        <path d="M10.5 25 L17.5 25 L19 48 C19 49.5 9 49.5 9 48 Z" fill="#334155" />
        <rect x="10.5" y="29" width="7" height="5" fill={safeColour} />
      </svg>
    );
  }

  if (tool === 'calligraphy') {
    return (
      <svg viewBox="0 0 28 52" className={hClass} aria-hidden="true">
        {/* Flat angled chisel nib */}
        <path d="M8.5 8 L19.5 3.5 L18 18 L10 18 Z" fill="#E2E8F0" stroke="#334155" strokeWidth="1.1" strokeLinejoin="round" />
        <path d="M8.5 8 L19.5 3.5" stroke={safeColour} strokeWidth="2.6" strokeLinecap="round" />
        <line x1="14" y1="6.5" x2="14" y2="14" stroke="#334155" strokeWidth="0.9" />
        {/* Collar */}
        <rect x="9" y="18" width="10" height="4" rx="1" fill="#1E293B" />
        {/* Barrel */}
        <rect x="8.5" y="22" width="11" height="27" rx="2.5" fill={safeColour} stroke="#1E293B" strokeWidth="1" />
        <rect x="10" y="26" width="8" height="2.5" fill="#F8FAFC" opacity="0.55" />
      </svg>
    );
  }

  if (tool === 'fineliner') {
    return (
      <svg viewBox="0 0 28 52" className={hClass} aria-hidden="true">
        {/* Needle tip */}
        <line x1="14" y1="2.5" x2="14" y2="8.5" stroke={safeColour} strokeWidth="1.8" strokeLinecap="round" />
        <rect x="12" y="8.5" width="4" height="6" fill="#CBD5E1" stroke="#475569" strokeWidth="0.8" />
        {/* Tapered nose */}
        <path d="M10.5 14.5 L17.5 14.5 L19 20 L9 20 Z" fill={safeColour} />
        {/* Slim technical barrel */}
        <rect x="9" y="20" width="10" height="29" rx="1.8" fill="#F8FAFC" stroke="#64748B" strokeWidth="1" />
        <rect x="9.5" y="25" width="9" height="6" fill={safeColour} />
        <rect x="9.5" y="45" width="9" height="4" rx="1" fill={safeColour} />
      </svg>
    );
  }

  if (tool === 'gel') {
    return (
      <svg viewBox="0 0 28 52" className={hClass} aria-hidden="true">
        {/* Glossy rounded gel tip */}
        <circle cx="14" cy="5.5" r={Math.min(2.8, dotRadius * 0.8 + 1.1)} fill={safeColour} />
        <path d="M10 17 L14 6.5 L18 17 Z" fill="#E2E8F0" stroke="#475569" strokeWidth="0.9" />
        {/* Grip */}
        <rect x="8.5" y="17" width="11" height="10" rx="2" fill={safeColour} opacity="0.92" />
        {/* Clear-ish barrel */}
        <rect x="8.5" y="27" width="11" height="22" rx="2.5" fill="#F1F5F9" stroke="#64748B" strokeWidth="1" />
        <rect x="12" y="28" width="4" height="19" rx="1.5" fill={safeColour} />
        <line x1="10.5" y1="29" x2="10.5" y2="45" stroke="#FFFFFF" strokeWidth="1.2" opacity="0.7" />
      </svg>
    );
  }

  if (tool === 'custom') {
    return (
      <svg viewBox="0 0 28 52" className={hClass} aria-hidden="true">
        <path d="M14 4 L18.5 16 L9.5 16 Z" fill={safeColour} stroke="#334155" strokeWidth="1" />
        <rect x="8.5" y="16" width="11" height="5" fill="#64748B" />
        <rect x="8" y="21" width="12" height="28" rx="3" fill="#FFFFFF" stroke="#475569" strokeWidth="1.1" />
        <rect x="9" y="27" width="10" height="8" fill={safeColour} />
        <circle cx="14" cy="41" r="2.6" fill="none" stroke={safeColour} strokeWidth="1.4" />
      </svg>
    );
  }

  // Ballpoint (default)
  return (
    <svg viewBox="0 0 28 52" className={hClass} aria-hidden="true">
      {/* Ball nib */}
      <circle cx="14" cy="4.2" r={Math.max(1.2, Math.min(2.6, dotRadius * 0.6 + 0.8))} fill={safeColour} />
      {/* Metal cone */}
      <path d="M10 15.5 L14 5 L18 15.5 Z" fill="#CBD5E1" stroke="#475569" strokeWidth="0.9" strokeLinejoin="round" />
      {/* Barrel */}
      <rect x="8.5" y="15.5" width="11" height="33" rx="2.5" fill={safeColour} stroke="#1E293B" strokeWidth="1" />
      {/* Grip band */}
      <rect x="9" y="19" width="10" height="6" fill="#FFFFFF" opacity="0.22" />
      {/* Specular highlight */}
      <rect x="10.2" y="27" width="2" height="17" rx="1" fill="#FFFFFF" opacity="0.3" />
    </svg>
  );
};

export const PenToolIcon: React.FC<PenIconProps> = ({
  tool,
  colour,
  width,
  style = 'gallery',
  active = false,
  compact = false,
}) => {
  if (style === 'dots') {
    const size = compact ? 22 : 26;
    const tipSize = Math.max(5, Math.min(size - 6, tool === 'highlighter' ? 14 : width * 1.45 + 4));
    return (
      <span
        className={`relative inline-flex items-center justify-center rounded-full border transition-transform ${
          active
            ? 'scale-110 border-[var(--ink-accent)] ring-2 ring-[var(--ink-accent)]/35'
            : 'border-black/20 dark:border-white/25'
        }`}
        style={{ width: size, height: size, backgroundColor: `${colour}22` }}
        aria-hidden="true"
      >
        <span
          className="rounded-full border border-black/15"
          style={{
            width: tipSize,
            height: tipSize,
            backgroundColor: colour,
            opacity: tool === 'highlighter' ? 0.65 : 1,
          }}
        />
      </span>
    );
  }

  if (style === 'outline') {
    const iconClass = compact ? 'h-4 w-4' : 'h-[18px] w-[18px]';
    const Icon =
      tool === 'highlighter'
        ? Highlighter
        : tool === 'pencil'
          ? Pencil
          : tool === 'fountain'
            ? Feather
            : tool === 'brush'
              ? Brush
              : tool === 'calligraphy'
                ? PenTool
                : tool === 'fineliner'
                  ? Pen
                  : tool === 'gel'
                    ? Sparkles
                    : tool === 'custom'
                      ? SlidersHorizontal
                      : Pen;
    return (
      <span className="relative inline-flex items-center justify-center" aria-hidden="true">
        <Icon className={iconClass} />
        <span
          className="mt-0.5 block h-1 w-4 rounded-full absolute -bottom-1 left-1/2 -translate-x-1/2"
          style={{ backgroundColor: colour }}
        />
      </span>
    );
  }

  return <UprightPenSvg tool={tool} colour={colour} width={width} compact={compact} />;
};
