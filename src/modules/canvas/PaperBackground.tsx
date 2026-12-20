import React, { useMemo } from 'react';
import { UNITS_PER_MM } from '../../constants/app';
import type { Page } from '../../types/inkdesk';
import { isDarkColour, normalizePaperColour } from '../ink/inkRenderer';

interface PaperBackgroundProps {
  page: Page;
  width: number;
  height: number;
  zoom: number;
}

/**
 * Pure CSS + SVG paper surface beneath all transparent ink canvases.
 * Because the paper is never a <canvas>, a failing or lost canvas context
 * can never turn the page background black.
 */
export const PaperBackground: React.FC<PaperBackgroundProps> = ({
  page,
  width,
  height,
  zoom,
}) => {
  const paperColour = normalizePaperColour(page.paper?.colour);
  const darkPaper = isDarkColour(paperColour);
  const pattern = page.paper?.pattern ?? 'ruled';
  const lineColour = page.paper?.lineColour || (darkPaper ? '#334155' : '#CBD5E1');
  const lineAlpha = Math.max(0.2, Math.min(1, page.paper?.lineOpacity ?? 0.85));
  const rawSpacing =
    page.paper?.spacing && page.paper.spacing > 3
      ? page.paper.spacing
      : Math.round(7.1 * UNITS_PER_MM * 100) / 100;
  const uid = useMemo(() => `ink-paper-${page.id.replace(/[^a-zA-Z0-9_-]/g, '')}`, [page.id]);

  const margin = Math.round(14 * UNITS_PER_MM);
  const textColour = darkPaper ? 'rgba(226, 232, 240, 0.72)' : 'rgba(51, 65, 85, 0.78)';
  const tpl = page.template;

  // Pattern geometry (in page units)
  const ruledSpacing =
    pattern === 'wide-ruled'
      ? page.paper?.spacing && page.paper.spacing > 3
        ? rawSpacing
        : Math.round(8.7 * UNITS_PER_MM * 100) / 100
      : pattern === 'narrow-ruled'
        ? page.paper?.spacing && page.paper.spacing > 3
          ? rawSpacing
          : Math.round(6.35 * UNITS_PER_MM * 100) / 100
        : rawSpacing;
  const ruledTopMargin = Math.round(24 * UNITS_PER_MM);
  const ruledLeftMargin = Math.round(26 * UNITS_PER_MM);

  const gridSpacing =
    pattern === 'small-grid'
      ? page.paper?.spacing && page.paper.spacing > 3
        ? rawSpacing
        : Math.round(4 * UNITS_PER_MM * 100) / 100
      : pattern === 'large-grid'
        ? page.paper?.spacing && page.paper.spacing > 3
          ? rawSpacing
          : Math.round(10 * UNITS_PER_MM * 100) / 100
        : rawSpacing;

  const engMinor = Math.max(4, Math.min(18, rawSpacing > 12 ? 2 * UNITS_PER_MM : rawSpacing));
  const engMajor = engMinor * 5;
  const dotSpacing = Math.max(8, rawSpacing);
  const isoStep = Math.max(12, rawSpacing);
  const isoRowH = isoStep * Math.sin(Math.PI / 3);

  const showRuled = pattern === 'ruled' || pattern === 'wide-ruled' || pattern === 'narrow-ruled';
  const showGrid = pattern === 'grid' || pattern === 'small-grid' || pattern === 'large-grid';
  const showRuledMargin =
    showRuled &&
    (tpl === 'ruled' ||
      tpl === 'college-ruled' ||
      tpl === 'wide-ruled' ||
      tpl === 'narrow-ruled');

  return (
    <div
      data-ink-layer="paper"
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 z-0 select-none overflow-hidden"
      style={{
        width: `${Math.round(width * zoom)}px`,
        height: `${Math.round(height * zoom)}px`,
        backgroundColor: paperColour,
      }}
    >
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="block h-full w-full"
      >
        <defs>
          {showRuled && (
            <pattern
              id={`${uid}-ruled`}
              width={width}
              height={ruledSpacing}
              patternUnits="userSpaceOnUse"
              y={ruledTopMargin}
            >
              <line
                x1={0}
                y1={0}
                x2={width}
                y2={0}
                stroke={lineColour}
                strokeWidth={0.85}
                strokeOpacity={lineAlpha}
              />
            </pattern>
          )}
          {showGrid && (
            <pattern
              id={`${uid}-grid`}
              width={gridSpacing}
              height={gridSpacing}
              patternUnits="userSpaceOnUse"
            >
              <path
                d={`M ${gridSpacing} 0 L 0 0 0 ${gridSpacing}`}
                fill="none"
                stroke={lineColour}
                strokeWidth={0.7}
                strokeOpacity={lineAlpha}
              />
            </pattern>
          )}
          {pattern === 'engineering' && (
            <pattern
              id={`${uid}-eng`}
              width={engMajor}
              height={engMajor}
              patternUnits="userSpaceOnUse"
            >
              {Array.from({ length: 4 }, (_, i) => (
                <React.Fragment key={i}>
                  <line
                    x1={(i + 1) * engMinor}
                    y1={0}
                    x2={(i + 1) * engMinor}
                    y2={engMajor}
                    stroke={lineColour}
                    strokeWidth={0.55}
                    strokeOpacity={lineAlpha}
                  />
                  <line
                    x1={0}
                    y1={(i + 1) * engMinor}
                    x2={engMajor}
                    y2={(i + 1) * engMinor}
                    stroke={lineColour}
                    strokeWidth={0.55}
                    strokeOpacity={lineAlpha}
                  />
                </React.Fragment>
              ))}
              <path
                d={`M ${engMajor} 0 L 0 0 0 ${engMajor}`}
                fill="none"
                stroke={lineColour}
                strokeWidth={1.25}
                strokeOpacity={lineAlpha}
              />
            </pattern>
          )}
          {pattern === 'dotted' && (
            <pattern
              id={`${uid}-dotted`}
              width={dotSpacing}
              height={dotSpacing}
              patternUnits="userSpaceOnUse"
            >
              <circle
                cx={dotSpacing / 2}
                cy={dotSpacing / 2}
                r={1.1}
                fill={lineColour}
                fillOpacity={lineAlpha}
              />
            </pattern>
          )}
          {pattern === 'isometric' && (
            <pattern
              id={`${uid}-iso`}
              width={isoStep}
              height={isoRowH * 2}
              patternUnits="userSpaceOnUse"
            >
              <line x1={0} y1={0} x2={isoStep} y2={0} stroke={lineColour} strokeWidth={0.6} strokeOpacity={lineAlpha} />
              <line x1={0} y1={isoRowH} x2={isoStep} y2={isoRowH} stroke={lineColour} strokeWidth={0.6} strokeOpacity={lineAlpha} />
              <line x1={0} y1={0} x2={isoStep} y2={isoRowH * 2} stroke={lineColour} strokeWidth={0.6} strokeOpacity={lineAlpha} />
              <line x1={isoStep} y1={0} x2={0} y2={isoRowH * 2} stroke={lineColour} strokeWidth={0.6} strokeOpacity={lineAlpha} />
            </pattern>
          )}
        </defs>

        {/* Explicit SVG background rect matching validated paper colour */}
        <rect x={0} y={0} width={width} height={height} fill={paperColour} />

        {/* Repeating ruling / grid / dots / engineering / isometric pattern */}
        {showRuled && (
          <rect
            x={0}
            y={ruledTopMargin}
            width={width}
            height={Math.max(0, height - ruledTopMargin - 16)}
            fill={`url(#${uid}-ruled)`}
          />
        )}
        {showRuledMargin && (
          <line
            x1={ruledLeftMargin}
            y1={0}
            x2={ruledLeftMargin}
            y2={height}
            stroke={darkPaper ? '#F87171' : '#E6A8A8'}
            strokeWidth={1}
            strokeOpacity={lineAlpha}
          />
        )}
        {showGrid && <rect x={0} y={0} width={width} height={height} fill={`url(#${uid}-grid)`} />}
        {pattern === 'engineering' && (
          <rect x={0} y={0} width={width} height={height} fill={`url(#${uid}-eng)`} />
        )}
        {pattern === 'dotted' && (
          <rect x={0} y={0} width={width} height={height} fill={`url(#${uid}-dotted)`} />
        )}
        {pattern === 'isometric' && (
          <rect x={0} y={0} width={width} height={height} fill={`url(#${uid}-iso)`} />
        )}

        {/* Template overlays */}
        {tpl === 'college-ruled' && (
          <line
            x1={Math.round(28 * UNITS_PER_MM)}
            y1={0}
            x2={Math.round(28 * UNITS_PER_MM)}
            y2={height}
            stroke={darkPaper ? '#F87171' : '#E17070'}
            strokeWidth={1.1}
            strokeOpacity={lineAlpha}
          />
        )}

        {tpl === 'music-manuscript' && (() => {
          const lineGap = Math.round(2.4 * UNITS_PER_MM);
          const staffHeight = lineGap * 4;
          const staffGap = Math.round(13 * UNITS_PER_MM);
          const staves: number[] = [];
          for (let y = Math.round(24 * UNITS_PER_MM); y + staffHeight < height - margin; y += staffHeight + staffGap) {
            staves.push(y);
          }
          return (
            <g stroke={lineColour} strokeWidth={0.9} strokeOpacity={lineAlpha}>
              {staves.map((sy) => (
                <g key={sy}>
                  {[0, 1, 2, 3, 4].map((i) => (
                    <line key={i} x1={margin} y1={sy + i * lineGap} x2={width - margin} y2={sy + i * lineGap} />
                  ))}
                  <line x1={margin} y1={sy} x2={margin} y2={sy + staffHeight} />
                  <line x1={width - margin} y1={sy} x2={width - margin} y2={sy + staffHeight} />
                </g>
              ))}
            </g>
          );
        })()}

        {tpl === 'maths-working' && (() => {
          const headerY = Math.round(24 * UNITS_PER_MM);
          const answerX = Math.max(width * 0.72, width - Math.round(52 * UNITS_PER_MM));
          return (
            <g fontFamily='"Atkinson Hyperlegible", system-ui, sans-serif' fontSize={11} fontWeight={600} opacity={lineAlpha}>
              <line x1={margin} y1={headerY} x2={width - margin} y2={headerY} stroke={darkPaper ? '#60A5FA' : '#3B82F6'} strokeWidth={1.4} />
              <line x1={answerX} y1={headerY} x2={answerX} y2={height - margin} stroke={darkPaper ? '#60A5FA' : '#3B82F6'} strokeWidth={1.4} />
              <text x={margin + 4} y={headerY - 8} fill={textColour}>WORKING</text>
              <text x={answerX + 8} y={headerY - 8} fill={textColour}>ANSWER / CHECK</text>
            </g>
          );
        })()}

        {tpl === 'cornell-notes' && (() => {
          const headerY = Math.round(26 * UNITS_PER_MM);
          const cueX = Math.round(Math.min(width * 0.3, 62 * UNITS_PER_MM));
          const summaryY = height - Math.round(46 * UNITS_PER_MM);
          return (
            <g fontFamily='"Atkinson Hyperlegible", system-ui, sans-serif' fontSize={11} fontWeight={600} opacity={lineAlpha}>
              <line x1={margin} y1={headerY} x2={width - margin} y2={headerY} stroke={darkPaper ? '#F87171' : '#DC6B6B'} strokeWidth={1.4} />
              <line x1={cueX} y1={headerY} x2={cueX} y2={summaryY} stroke={darkPaper ? '#F87171' : '#DC6B6B'} strokeWidth={1.4} />
              <line x1={margin} y1={summaryY} x2={width - margin} y2={summaryY} stroke={darkPaper ? '#F87171' : '#DC6B6B'} strokeWidth={1.4} />
              <text x={margin + 2} y={headerY - 10} fill={textColour}>TOPIC / DATE</text>
              <text x={margin + 2} y={headerY + 16} fill={textColour}>CUES &amp; QUESTIONS</text>
              <text x={cueX + 10} y={headerY + 16} fill={textColour}>NOTES</text>
              <text x={margin + 2} y={summaryY + 16} fill={textColour}>SUMMARY</text>
            </g>
          );
        })()}

        {tpl === 'lesson-plan' && (() => {
          const innerW = width - margin * 2;
          const headerH = Math.round(24 * UNITS_PER_MM);
          const box1Y = margin + headerH + 10;
          const rowH = Math.max(80, (height - box1Y - margin - 24) / 3);
          const halfW = (innerW - 10) / 2;
          const box2Y = box1Y + rowH;
          const box3Y = box2Y + rowH;
          return (
            <g fill="none" stroke={lineColour} strokeWidth={1.1} opacity={lineAlpha} fontFamily='"Atkinson Hyperlegible", system-ui, sans-serif' fontSize={11} fontWeight={600}>
              <rect x={margin} y={margin} width={innerW} height={headerH} />
              <text x={margin + 8} y={margin + 16} fill={textColour} stroke="none">LESSON TOPIC &amp; SUBJECT / CLASS</text>
              <rect x={margin} y={box1Y} width={halfW} height={rowH - 10} />
              <text x={margin + 8} y={box1Y + 16} fill={textColour} stroke="none">LEARNING OBJECTIVES</text>
              <rect x={margin + halfW + 10} y={box1Y} width={halfW} height={rowH - 10} />
              <text x={margin + halfW + 18} y={box1Y + 16} fill={textColour} stroke="none">MATERIALS &amp; RESOURCES</text>
              <rect x={margin} y={box2Y} width={innerW} height={rowH - 10} />
              <text x={margin + 8} y={box2Y + 16} fill={textColour} stroke="none">TEACHING &amp; LEARNING ACTIVITIES</text>
              <rect x={margin} y={box3Y} width={innerW} height={Math.max(20, height - margin - box3Y)} />
              <text x={margin + 8} y={box3Y + 16} fill={textColour} stroke="none">CHECK FOR UNDERSTANDING &amp; HOMEWORK</text>
            </g>
          );
        })()}

        {tpl === 'meeting-notes' && (() => {
          const innerW = width - margin * 2;
          const topH = Math.round(28 * UNITS_PER_MM);
          const agendaY = margin + topH + 12;
          const notesY = agendaY + Math.round(38 * UNITS_PER_MM);
          const actionsY = height - Math.round(62 * UNITS_PER_MM);
          return (
            <g fill="none" stroke={lineColour} strokeWidth={1.1} opacity={lineAlpha} fontFamily='"Atkinson Hyperlegible", system-ui, sans-serif' fontSize={11} fontWeight={600}>
              <rect x={margin} y={margin} width={innerW} height={topH} />
              <text x={margin + 8} y={margin + 16} fill={textColour} stroke="none">MEETING TITLE / DATE / ATTENDEES</text>
              <rect x={margin} y={agendaY} width={innerW} height={Math.round(32 * UNITS_PER_MM)} />
              <text x={margin + 8} y={agendaY + 16} fill={textColour} stroke="none">AGENDA</text>
              <rect x={margin} y={notesY} width={innerW} height={Math.max(80, actionsY - notesY - 12)} />
              <text x={margin + 8} y={notesY + 16} fill={textColour} stroke="none">DISCUSSION NOTES</text>
              <rect x={margin} y={actionsY} width={innerW} height={Math.max(20, height - margin - actionsY)} />
              <text x={margin + 8} y={actionsY + 16} fill={textColour} stroke="none">ACTION ITEMS &amp; OWNERS</text>
            </g>
          );
        })()}

        {tpl === 'todo-list' && (() => {
          const headerY = Math.round(24 * UNITS_PER_MM);
          const step = Math.round(9.2 * UNITS_PER_MM);
          const splitX = Math.max(width * 0.68, width - Math.round(62 * UNITS_PER_MM));
          const rows: number[] = [];
          for (let y = headerY + step; y < height - margin; y += step) rows.push(y);
          return (
            <g fill="none" stroke={lineColour} strokeWidth={1.1} opacity={lineAlpha} fontFamily='"Atkinson Hyperlegible", system-ui, sans-serif' fontSize={11} fontWeight={600}>
              <text x={margin} y={headerY - 8} fill={textColour} stroke="none">TO-DO LIST</text>
              <text x={splitX + 10} y={headerY - 8} fill={textColour} stroke="none">TOP PRIORITIES</text>
              <line x1={margin} y1={headerY} x2={width - margin} y2={headerY} />
              <line x1={splitX} y1={headerY} x2={splitX} y2={height - margin} />
              {rows.map((ry) => (
                <g key={ry}>
                  <rect x={margin + 2} y={ry - 13} width={12} height={12} />
                  <line x1={margin + 22} y1={ry} x2={splitX - 14} y2={ry} />
                  <line x1={splitX + 10} y1={ry} x2={width - margin} y2={ry} />
                </g>
              ))}
            </g>
          );
        })()}

        {tpl === 'weekly-planner' && (() => {
          const innerW = width - margin * 2;
          const headerY = Math.round(22 * UNITS_PER_MM);
          const gap = 10;
          const cellW = (innerW - gap) / 2;
          const cellH = (height - headerY - margin - gap * 3) / 4;
          const labels = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY', 'NOTES & GOALS'];
          return (
            <g fill="none" stroke={lineColour} strokeWidth={1.1} opacity={lineAlpha} fontFamily='"Atkinson Hyperlegible", system-ui, sans-serif' fontSize={11} fontWeight={600}>
              <text x={margin} y={headerY - 6} fill={textColour} stroke="none">WEEKLY PLANNER — WEEK OF:</text>
              {labels.map((label, idx) => {
                const r = Math.floor(idx / 2);
                const c = idx % 2;
                const x = margin + c * (cellW + gap);
                const y = headerY + r * (cellH + gap);
                return (
                  <g key={label}>
                    <rect x={x} y={y} width={cellW} height={cellH} />
                    <text x={x + 8} y={y + 16} fill={textColour} stroke="none">{label}</text>
                  </g>
                );
              })}
            </g>
          );
        })()}

        {tpl === 'daily-planner' && (() => {
          const innerW = width - margin * 2;
          const headerY = Math.round(22 * UNITS_PER_MM);
          const splitX = margin + innerW * 0.56;
          const schedTop = headerY + 26;
          const rowH = (height - margin - schedTop - 6) / 14;
          const rightX = splitX + 4;
          const rightW = width - margin - rightX;
          const prioH = Math.round(70 * UNITS_PER_MM);
          return (
            <g fill="none" stroke={lineColour} strokeWidth={1.1} opacity={lineAlpha} fontFamily='"Atkinson Hyperlegible", system-ui, sans-serif' fontSize={11} fontWeight={600}>
              <text x={margin} y={headerY - 6} fill={textColour} stroke="none">DAILY PLANNER — DATE:</text>
              <rect x={margin} y={headerY} width={splitX - margin - 8} height={Math.max(40, height - headerY - margin)} />
              <text x={margin + 8} y={headerY + 16} fill={textColour} stroke="none">SCHEDULE</text>
              {Array.from({ length: 14 }, (_, h) => {
                const y = schedTop + h * rowH;
                return (
                  <g key={h}>
                    <text x={margin + 8} y={y + 14} fill={textColour} stroke="none">{`${String(8 + h).padStart(2, '0')}:00`}</text>
                    <line x1={margin + 6} y1={y} x2={splitX - 12} y2={y} />
                  </g>
                );
              })}
              <rect x={rightX} y={headerY} width={rightW} height={prioH} />
              <text x={rightX + 8} y={headerY + 16} fill={textColour} stroke="none">TOP PRIORITIES</text>
              <rect x={rightX} y={headerY + prioH + 10} width={rightW} height={Math.max(40, height - margin - (headerY + prioH + 10))} />
              <text x={rightX + 8} y={headerY + prioH + 26} fill={textColour} stroke="none">NOTES &amp; REFLECTION</text>
            </g>
          );
        })()}
      </svg>
    </div>
  );
};
