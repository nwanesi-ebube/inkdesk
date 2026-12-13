import { UNITS_PER_MM } from '../../constants/app';
import type { Page, PageTemplateId, PaperPattern } from '../../types/inkdesk';

export interface PageTemplateDefinition {
  id: PageTemplateId;
  name: string;
  category: 'Paper' | 'Academic' | 'Planning';
  description: string;
  defaultPattern: PaperPattern;
  defaultSpacingMm: number;
}

export const PAGE_TEMPLATES: PageTemplateDefinition[] = [
  {
    id: 'blank',
    name: 'Blank',
    category: 'Paper',
    description: 'Clean unruled canvas for freehand sketching and diagrams',
    defaultPattern: 'blank',
    defaultSpacingMm: 7.1,
  },
  {
    id: 'ruled',
    name: 'Ruled',
    category: 'Paper',
    description: 'Standard 7.1 mm lined notebook paper',
    defaultPattern: 'ruled',
    defaultSpacingMm: 7.1,
  },
  {
    id: 'college-ruled',
    name: 'College ruled',
    category: 'Paper',
    description: '7.1 mm ruled lines with left red margin',
    defaultPattern: 'ruled',
    defaultSpacingMm: 7.1,
  },
  {
    id: 'wide-ruled',
    name: 'Wide ruled',
    category: 'Paper',
    description: '8.7 mm generous line spacing for large handwriting',
    defaultPattern: 'wide-ruled',
    defaultSpacingMm: 8.7,
  },
  {
    id: 'narrow-ruled',
    name: 'Narrow ruled',
    category: 'Paper',
    description: '6.35 mm compact ruling for dense notes',
    defaultPattern: 'narrow-ruled',
    defaultSpacingMm: 6.35,
  },
  {
    id: 'grid',
    name: 'Grid',
    category: 'Paper',
    description: '5 mm square grid for graphs, charts, and layout',
    defaultPattern: 'grid',
    defaultSpacingMm: 5,
  },
  {
    id: 'engineering',
    name: 'Engineering graph',
    category: 'Paper',
    description: '2 mm fine squares with bold 1 cm major divisions',
    defaultPattern: 'engineering',
    defaultSpacingMm: 2,
  },
  {
    id: 'dotted',
    name: 'Dotted',
    category: 'Paper',
    description: '5 mm dot matrix for bullet journaling and sketches',
    defaultPattern: 'dotted',
    defaultSpacingMm: 5,
  },
  {
    id: 'isometric',
    name: 'Isometric',
    category: 'Paper',
    description: '60° triangular grid for 3D geometry and CAD sketches',
    defaultPattern: 'isometric',
    defaultSpacingMm: 8,
  },
  {
    id: 'music-manuscript',
    name: 'Music manuscript',
    category: 'Academic',
    description: 'Crisp 5-line musical staves spaced down the page',
    defaultPattern: 'blank',
    defaultSpacingMm: 7.1,
  },
  {
    id: 'maths-working',
    name: 'Mathematics working',
    category: 'Academic',
    description: '5 mm working grid with a dedicated answer column',
    defaultPattern: 'grid',
    defaultSpacingMm: 5,
  },
  {
    id: 'cornell-notes',
    name: 'Cornell notes',
    category: 'Academic',
    description: 'Header, left cue column, main notes, and summary footer',
    defaultPattern: 'ruled',
    defaultSpacingMm: 7.1,
  },
  {
    id: 'lesson-plan',
    name: 'Lesson plan',
    category: 'Academic',
    description: 'Topic, learning objectives, activities, and assessment blocks',
    defaultPattern: 'blank',
    defaultSpacingMm: 7.1,
  },
  {
    id: 'meeting-notes',
    name: 'Meeting notes',
    category: 'Planning',
    description: 'Date, attendees, agenda, notes, and action items',
    defaultPattern: 'blank',
    defaultSpacingMm: 7.1,
  },
  {
    id: 'todo-list',
    name: 'To-do list',
    category: 'Planning',
    description: 'Checkboxes alongside ruled task rows and priorities',
    defaultPattern: 'blank',
    defaultSpacingMm: 8,
  },
  {
    id: 'weekly-planner',
    name: 'Weekly planner',
    category: 'Planning',
    description: 'Seven structured boxes for Monday through Sunday plus notes',
    defaultPattern: 'blank',
    defaultSpacingMm: 7.1,
  },
  {
    id: 'daily-planner',
    name: 'Daily planner',
    category: 'Planning',
    description: 'Hourly schedule alongside top priorities and notes',
    defaultPattern: 'blank',
    defaultSpacingMm: 7.1,
  },
];

export function getTemplateById(id: string): PageTemplateDefinition {
  return PAGE_TEMPLATES.find((t) => t.id === id) ?? PAGE_TEMPLATES[0];
}

export function drawTemplateOverlay(
  ctx: CanvasRenderingContext2D,
  page: Page,
  width: number,
  height: number,
  darkPaper: boolean,
): void {
  const tpl = page.template;
  if (!tpl || tpl === 'blank' || tpl === 'ruled' || tpl === 'wide-ruled' || tpl === 'narrow-ruled' || tpl === 'grid' || tpl === 'engineering' || tpl === 'dotted' || tpl === 'isometric') {
    return;
  }

  const lineColour = page.paper.lineColour || (darkPaper ? '#475569' : '#94A3B8');
  const textColour = darkPaper ? 'rgba(226, 232, 240, 0.72)' : 'rgba(51, 65, 85, 0.78)';
  const lineAlpha = Math.max(0.25, Math.min(1, page.paper.lineOpacity ?? 0.85));
  const margin = Math.round(14 * UNITS_PER_MM);

  ctx.save();
  ctx.strokeStyle = lineColour;
  ctx.fillStyle = textColour;
  ctx.globalAlpha = lineAlpha;
  ctx.lineWidth = 1.1;
  ctx.font = '600 11px "Atkinson Hyperlegible", system-ui, sans-serif';

  if (tpl === 'college-ruled') {
    const leftMargin = Math.round(28 * UNITS_PER_MM);
    ctx.strokeStyle = darkPaper ? '#F87171' : '#E17070';
    ctx.beginPath();
    ctx.moveTo(leftMargin, 0);
    ctx.lineTo(leftMargin, height);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (tpl === 'music-manuscript') {
    const lineGap = Math.round(2.4 * UNITS_PER_MM);
    const staffHeight = lineGap * 4;
    const staffGap = Math.round(13 * UNITS_PER_MM);
    let y = Math.round(24 * UNITS_PER_MM);
    ctx.lineWidth = 0.9;
    while (y + staffHeight < height - margin) {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const ly = y + i * lineGap;
        ctx.moveTo(margin, ly);
        ctx.lineTo(width - margin, ly);
      }
      // Left & right barlines
      ctx.moveTo(margin, y);
      ctx.lineTo(margin, y + staffHeight);
      ctx.moveTo(width - margin, y);
      ctx.lineTo(width - margin, y + staffHeight);
      ctx.stroke();
      y += staffHeight + staffGap;
    }
    ctx.restore();
    return;
  }

  if (tpl === 'maths-working') {
    const headerY = Math.round(24 * UNITS_PER_MM);
    const answerX = Math.max(width * 0.72, width - Math.round(52 * UNITS_PER_MM));
    ctx.strokeStyle = darkPaper ? '#60A5FA' : '#3B82F6';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(margin, headerY);
    ctx.lineTo(width - margin, headerY);
    ctx.moveTo(answerX, headerY);
    ctx.lineTo(answerX, height - margin);
    ctx.stroke();
    ctx.fillText('WORKING', margin + 4, headerY - 8);
    ctx.fillText('ANSWER / CHECK', answerX + 8, headerY - 8);
    ctx.restore();
    return;
  }

  if (tpl === 'cornell-notes') {
    const headerY = Math.round(26 * UNITS_PER_MM);
    const cueX = Math.round(Math.min(width * 0.3, 62 * UNITS_PER_MM));
    const summaryY = height - Math.round(46 * UNITS_PER_MM);

    ctx.strokeStyle = darkPaper ? '#F87171' : '#DC6B6B';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(margin, headerY);
    ctx.lineTo(width - margin, headerY);
    ctx.moveTo(cueX, headerY);
    ctx.lineTo(cueX, summaryY);
    ctx.moveTo(margin, summaryY);
    ctx.lineTo(width - margin, summaryY);
    ctx.stroke();

    ctx.fillText('TOPIC / DATE', margin + 2, headerY - 10);
    ctx.fillText('CUES & QUESTIONS', margin + 2, headerY + 16);
    ctx.fillText('NOTES', cueX + 10, headerY + 16);
    ctx.fillText('SUMMARY', margin + 2, summaryY + 16);
    ctx.restore();
    return;
  }

  if (tpl === 'lesson-plan') {
    const innerW = width - margin * 2;
    const headerH = Math.round(24 * UNITS_PER_MM);
    const box1Y = margin + headerH + 10;
    const rowH = Math.max(80, (height - box1Y - margin - 24) / 3);

    ctx.strokeRect(margin, margin, innerW, headerH);
    ctx.fillText('LESSON TOPIC & SUBJECT / CLASS', margin + 8, margin + 16);

    const halfW = (innerW - 10) / 2;
    ctx.strokeRect(margin, box1Y, halfW, rowH - 10);
    ctx.fillText('LEARNING OBJECTIVES', margin + 8, box1Y + 16);
    ctx.strokeRect(margin + halfW + 10, box1Y, halfW, rowH - 10);
    ctx.fillText('MATERIALS & RESOURCES', margin + halfW + 18, box1Y + 16);

    const box2Y = box1Y + rowH;
    ctx.strokeRect(margin, box2Y, innerW, rowH - 10);
    ctx.fillText('TEACHING & LEARNING ACTIVITIES', margin + 8, box2Y + 16);

    const box3Y = box2Y + rowH;
    ctx.strokeRect(margin, box3Y, innerW, height - margin - box3Y);
    ctx.fillText('CHECK FOR UNDERSTANDING & HOMEWORK', margin + 8, box3Y + 16);
    ctx.restore();
    return;
  }

  if (tpl === 'meeting-notes') {
    const innerW = width - margin * 2;
    const topH = Math.round(28 * UNITS_PER_MM);
    const agendaY = margin + topH + 12;
    const notesY = agendaY + Math.round(38 * UNITS_PER_MM);
    const actionsY = height - Math.round(62 * UNITS_PER_MM);

    ctx.strokeRect(margin, margin, innerW, topH);
    ctx.fillText('MEETING TITLE / DATE / ATTENDEES', margin + 8, margin + 16);

    ctx.strokeRect(margin, agendaY, innerW, Math.round(32 * UNITS_PER_MM));
    ctx.fillText('AGENDA', margin + 8, agendaY + 16);

    ctx.strokeRect(margin, notesY, innerW, Math.max(80, actionsY - notesY - 12));
    ctx.fillText('DISCUSSION NOTES', margin + 8, notesY + 16);

    ctx.strokeRect(margin, actionsY, innerW, height - margin - actionsY);
    ctx.fillText('ACTION ITEMS & OWNERS', margin + 8, actionsY + 16);
    ctx.restore();
    return;
  }

  if (tpl === 'todo-list') {
    const headerY = Math.round(24 * UNITS_PER_MM);
    const step = Math.round(9.2 * UNITS_PER_MM);
    const splitX = Math.max(width * 0.68, width - Math.round(62 * UNITS_PER_MM));

    ctx.fillText('TO-DO LIST', margin, headerY - 8);
    ctx.fillText('TOP PRIORITIES', splitX + 10, headerY - 8);

    ctx.beginPath();
    ctx.moveTo(margin, headerY);
    ctx.lineTo(width - margin, headerY);
    ctx.moveTo(splitX, headerY);
    ctx.lineTo(splitX, height - margin);
    ctx.stroke();

    for (let y = headerY + step; y < height - margin; y += step) {
      // Checkbox
      ctx.strokeRect(margin + 2, y - 13, 12, 12);
      // Task line
      ctx.beginPath();
      ctx.moveTo(margin + 22, y);
      ctx.lineTo(splitX - 14, y);
      // Priority line
      ctx.moveTo(splitX + 10, y);
      ctx.lineTo(width - margin, y);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (tpl === 'weekly-planner') {
    const innerW = width - margin * 2;
    const headerY = Math.round(22 * UNITS_PER_MM);
    ctx.fillText('WEEKLY PLANNER — WEEK OF:', margin, headerY - 6);

    const cols = 2;
    const rows = 4;
    const gap = 10;
    const cellW = (innerW - gap) / cols;
    const cellH = (height - headerY - margin - gap * (rows - 1)) / rows;
    const labels = [
      'MONDAY',
      'TUESDAY',
      'WEDNESDAY',
      'THURSDAY',
      'FRIDAY',
      'SATURDAY',
      'SUNDAY',
      'NOTES & GOALS',
    ];

    for (let idx = 0; idx < 8; idx++) {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const x = margin + c * (cellW + gap);
      const y = headerY + r * (cellH + gap);
      ctx.strokeRect(x, y, cellW, cellH);
      ctx.fillText(labels[idx], x + 8, y + 16);
    }
    ctx.restore();
    return;
  }

  if (tpl === 'daily-planner') {
    const innerW = width - margin * 2;
    const headerY = Math.round(22 * UNITS_PER_MM);
    const splitX = margin + innerW * 0.56;
    ctx.fillText('DAILY PLANNER — DATE:', margin, headerY - 6);

    ctx.strokeRect(margin, headerY, splitX - margin - 8, height - headerY - margin);
    ctx.fillText('SCHEDULE', margin + 8, headerY + 16);

    const hours = 14; // 08:00 to 21:00
    const schedTop = headerY + 26;
    const rowH = (height - margin - schedTop - 6) / hours;
    for (let h = 0; h < hours; h++) {
      const y = schedTop + h * rowH;
      const label = `${String(8 + h).padStart(2, '0')}:00`;
      ctx.fillText(label, margin + 8, y + 14);
      ctx.beginPath();
      ctx.moveTo(margin + 6, y);
      ctx.lineTo(splitX - 12, y);
      ctx.stroke();
    }

    const rightX = splitX + 4;
    const rightW = width - margin - rightX;
    const prioH = Math.round(70 * UNITS_PER_MM);
    ctx.strokeRect(rightX, headerY, rightW, prioH);
    ctx.fillText('TOP PRIORITIES', rightX + 8, headerY + 16);

    ctx.strokeRect(rightX, headerY + prioH + 10, rightW, height - margin - (headerY + prioH + 10));
    ctx.fillText('NOTES & REFLECTION', rightX + 8, headerY + prioH + 26);
    ctx.restore();
  }
}
