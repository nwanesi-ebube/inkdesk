import React, { useState } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eraser,
  FileSpreadsheet,
  Highlighter,
  Maximize,
  MessageSquareText,
  Minus,
  Pen,
  Radio,
  Ruler,
  Shrink,
  Sigma,
  Sparkles,
  Square,
  Target,
  Video,
  Wrench,
} from 'lucide-react';
import type { ActiveCanvasTool, ShapeKind } from '../../types/inkdesk';
import { SymbolEmojiPopover } from '../insert/SymbolEmojiPopover';

interface TeachingModeBarProps {
  isFullscreenNative: boolean;
  isReadOnly: boolean;
  activeTool: ActiveCanvasTool;
  activeShapeKind: ShapeKind;
  rulerVisible: boolean;
  protractorVisible: boolean;
  floatingToolbarVisible: boolean;
  screenRecordingSupported: boolean;
  recorderOpen: boolean;
  pageIndex: number;
  pageCount: number;
  pageTitle: string;
  isGraphPaper: boolean;
  isBlankWhiteboard: boolean;
  onSelectTool: (tool: ActiveCanvasTool) => void;
  onSelectShape: (kind: ShapeKind) => void;
  onOpenEquation: () => void;
  onInsertSymbol: (char: string) => void;
  onToggleRuler: () => void;
  onToggleProtractor: () => void;
  onSwitchToGraphBoard: () => void;
  onSwitchToBlankWhiteboard: () => void;
  onPrevPage: () => void;
  onNextPage: () => void;
  onToggleFloatingToolbar: () => void;
  onToggleRecorder: () => void;
  onTryNativeFullscreen: () => void;
  onExitTeachingMode: () => void;
}

export const TeachingModeBar: React.FC<TeachingModeBarProps> = ({
  isFullscreenNative,
  isReadOnly,
  activeTool,
  activeShapeKind,
  rulerVisible,
  protractorVisible,
  floatingToolbarVisible,
  screenRecordingSupported,
  recorderOpen,
  pageIndex,
  pageCount,
  pageTitle,
  isGraphPaper,
  isBlankWhiteboard,
  onSelectTool,
  onSelectShape,
  onOpenEquation,
  onInsertSymbol,
  onToggleRuler,
  onToggleProtractor,
  onSwitchToGraphBoard,
  onSwitchToBlankWhiteboard,
  onPrevPage,
  onNextPage,
  onToggleFloatingToolbar,
  onToggleRecorder,
  onTryNativeFullscreen,
  onExitTeachingMode,
}) => {
  const [symbolsOpen, setSymbolsOpen] = useState(false);

  const btn = (active: boolean) =>
    `ink-touch-btn inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg border px-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-accent)] disabled:opacity-35 ${
      active
        ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F]'
        : 'border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] hover:border-[var(--ink-accent)]'
    }`;

  return (
    <header
      aria-label="Teaching and presentation controls"
      className="relative z-40 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--ink-border)] bg-[var(--ink-surface)]/95 px-2 sm:px-3 py-1.5 text-xs shadow-sm backdrop-blur-sm"
    >
      {/* Left: Page navigation (PageUp / PageDown + clickable arrows) */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={pageIndex <= 0}
          onClick={onPrevPage}
          title="Previous page (PageUp)"
          aria-label="Previous page"
          className={btn(false)}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="max-w-[140px] sm:max-w-[160px] truncate px-1 text-xs font-semibold tabular-nums">
          {pageTitle} ({pageIndex + 1}/{Math.max(1, pageCount)})
        </span>
        <button
          type="button"
          disabled={pageIndex < 0 || pageIndex >= pageCount - 1}
          onClick={onNextPage}
          title="Next page (PageDown)"
          aria-label="Next page"
          className={btn(false)}
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Center: Teaching presentation & board tools */}
      <div className="relative flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => onSelectTool('laser')}
          title="Laser pointer (fading trail, never saved)"
          aria-pressed={activeTool === 'laser'}
          className={btn(activeTool === 'laser')}
        >
          <Radio className="h-3.5 w-3.5 text-red-500" />
          <span>Laser</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTool('pointer')}
          title="Spotlight pointer (never saved)"
          aria-pressed={activeTool === 'pointer'}
          className={btn(activeTool === 'pointer')}
        >
          <Target className="h-3.5 w-3.5 text-amber-500" />
          <span>Spotlight</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTool('line-pointer')}
          title="Straight-line pointer (never saved)"
          aria-pressed={activeTool === 'line-pointer'}
          className={btn(activeTool === 'line-pointer')}
        >
          <Minus className="h-3.5 w-3.5 -rotate-45 text-red-500" />
          <span>Line pointer</span>
        </button>

        <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-[var(--ink-border)]" />

        <button
          type="button"
          disabled={isReadOnly}
          onClick={() => onSelectTool('pen')}
          title="Pen"
          aria-pressed={activeTool === 'pen'}
          className={btn(activeTool === 'pen')}
        >
          <Pen className="h-3.5 w-3.5" />
          <span>Pen</span>
        </button>
        <button
          type="button"
          disabled={isReadOnly}
          onClick={() => onSelectTool('highlighter')}
          title="Highlighter"
          aria-label="Highlighter"
          aria-pressed={activeTool === 'highlighter'}
          className={btn(activeTool === 'highlighter')}
        >
          <Highlighter className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={isReadOnly}
          onClick={() => onSelectTool('eraser')}
          title="Eraser"
          aria-label="Eraser"
          aria-pressed={activeTool === 'eraser'}
          className={btn(activeTool === 'eraser')}
        >
          <Eraser className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={isReadOnly}
          onClick={() => onSelectShape('arrow')}
          title="Draw arrow"
          aria-pressed={activeTool === 'shape' && activeShapeKind === 'arrow'}
          className={btn(activeTool === 'shape' && activeShapeKind === 'arrow')}
        >
          <ArrowUpRight className="h-3.5 w-3.5" />
          <span>Arrow</span>
        </button>
        <button
          type="button"
          disabled={isReadOnly}
          onClick={() => onSelectShape('callout')}
          title="Draw text callout"
          aria-pressed={activeTool === 'shape' && activeShapeKind === 'callout'}
          className={btn(activeTool === 'shape' && activeShapeKind === 'callout')}
        >
          <MessageSquareText className="h-3.5 w-3.5" />
          <span>Callout</span>
        </button>
        <button
          type="button"
          disabled={isReadOnly}
          onClick={onOpenEquation}
          title="Insert equation"
          className={btn(false)}
        >
          <Sigma className="h-3.5 w-3.5" />
          <span>Equation</span>
        </button>

        <div className="relative">
          <button
            type="button"
            disabled={isReadOnly}
            onClick={() => setSymbolsOpen((o) => !o)}
            title="Insert symbols or Greek letters"
            aria-expanded={symbolsOpen}
            className={btn(symbolsOpen)}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Symbols</span>
          </button>
          {symbolsOpen && (
            <SymbolEmojiPopover
              onInsertCharacter={(ch) => {
                onInsertSymbol(ch);
              }}
              onClose={() => setSymbolsOpen(false)}
            />
          )}
        </div>

        <button
          type="button"
          onClick={onToggleRuler}
          title="Toggle ruler"
          aria-label="Toggle ruler"
          aria-pressed={rulerVisible}
          className={btn(rulerVisible)}
        >
          <Ruler className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleProtractor}
          title="Toggle protractor"
          aria-label="Toggle protractor"
          aria-pressed={protractorVisible}
          className={btn(protractorVisible)}
        >
          <Compass className="h-3.5 w-3.5" />
        </button>

        <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-[var(--ink-border)]" />

        <button
          type="button"
          disabled={isReadOnly}
          onClick={onSwitchToGraphBoard}
          title="Switch board to graph paper (keeps ink)"
          aria-pressed={isGraphPaper}
          className={btn(isGraphPaper)}
        >
          <FileSpreadsheet className="h-3.5 w-3.5" />
          <span>Graph board</span>
        </button>
        <button
          type="button"
          disabled={isReadOnly}
          onClick={onSwitchToBlankWhiteboard}
          title="Switch board to blank whiteboard (keeps ink)"
          aria-pressed={isBlankWhiteboard}
          className={btn(isBlankWhiteboard)}
        >
          <Square className="h-3.5 w-3.5" />
          <span>Whiteboard</span>
        </button>
      </div>

      {/* Right: Floating toolbar, recording, fullscreen retry, Exit */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleFloatingToolbar}
          title="Toggle floating toolbar (F)"
          aria-pressed={floatingToolbarVisible}
          className={btn(floatingToolbarVisible)}
        >
          <Wrench className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Toolbar (F)</span>
        </button>

        {screenRecordingSupported && (
          <button
            type="button"
            onClick={onToggleRecorder}
            title="Record screen and microphone"
            aria-pressed={recorderOpen}
            className={btn(recorderOpen)}
          >
            <Video className="h-3.5 w-3.5 text-[#C22F2F]" />
            <span className="hidden md:inline">Record</span>
          </button>
        )}

        {!isFullscreenNative && (
          <button
            type="button"
            onClick={onTryNativeFullscreen}
            title="Enter browser full screen (focus mode active)"
            className={btn(false)}
          >
            <Maximize className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={onExitTeachingMode}
          title="Exit teaching mode (Esc)"
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--ink-accent)] px-3 text-xs font-semibold text-white whitespace-nowrap hover:opacity-95"
        >
          <Shrink className="h-3.5 w-3.5" />
          <span>Exit (Esc)</span>
        </button>
      </div>
    </header>
  );
};
