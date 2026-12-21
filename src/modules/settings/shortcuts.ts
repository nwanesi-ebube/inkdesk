import type {
  KeyboardShortcutsMap,
  ShortcutActionId,
} from '../../types/inkdesk';

export interface ShortcutDefinition {
  id: ShortcutActionId;
  label: string;
  category: 'Editing' | 'Tools' | 'Navigation & Workspace' | 'Files & Settings';
  defaultCombo: string;
  description: string;
}

export const SHORTCUT_DEFINITIONS: readonly ShortcutDefinition[] = [
  {
    id: 'undo',
    label: 'Undo',
    category: 'Editing',
    defaultCombo: 'Ctrl+Z',
    description: 'Undo the last ink, text, or PDF annotation action in the active panel.',
  },
  {
    id: 'redo',
    label: 'Redo',
    category: 'Editing',
    defaultCombo: 'Ctrl+Y',
    description: 'Redo the previously undone action.',
  },
  {
    id: 'copy',
    label: 'Copy selection',
    category: 'Editing',
    defaultCombo: 'Ctrl+C',
    description: 'Copy selected ink, shapes, or objects.',
  },
  {
    id: 'cut',
    label: 'Cut selection',
    category: 'Editing',
    defaultCombo: 'Ctrl+X',
    description: 'Cut selected items to the canvas clipboard.',
  },
  {
    id: 'paste',
    label: 'Paste selection',
    category: 'Editing',
    defaultCombo: 'Ctrl+V',
    description: 'Paste copied items onto the current page.',
  },
  {
    id: 'duplicate',
    label: 'Duplicate selection',
    category: 'Editing',
    defaultCombo: 'Ctrl+D',
    description: 'Clone the selected items slightly offset.',
  },
  {
    id: 'group',
    label: 'Group selection',
    category: 'Editing',
    defaultCombo: 'Ctrl+G',
    description: 'Group 2 or more selected items together.',
  },
  {
    id: 'ungroup',
    label: 'Ungroup selection',
    category: 'Editing',
    defaultCombo: 'Ctrl+Shift+G',
    description: 'Separate a grouped selection.',
  },
  {
    id: 'deleteSelection',
    label: 'Delete selection',
    category: 'Editing',
    defaultCombo: 'Delete',
    description: 'Remove currently selected items.',
  },
  {
    id: 'toolPen',
    label: 'Pen tool',
    category: 'Tools',
    defaultCombo: 'P',
    description: 'Switch to the writing pen (ignored while typing in text).',
  },
  {
    id: 'toolHighlighter',
    label: 'Highlighter tool',
    category: 'Tools',
    defaultCombo: 'H',
    description: 'Switch to the highlighter (ignored while typing in text).',
  },
  {
    id: 'toolEraser',
    label: 'Eraser tool',
    category: 'Tools',
    defaultCombo: 'E',
    description: 'Switch to the eraser (ignored while typing in text).',
  },
  {
    id: 'toolSelect',
    label: 'Select / Lasso tool',
    category: 'Tools',
    defaultCombo: 'V',
    description: 'Switch to selection/lasso mode (ignored while typing in text).',
  },
  {
    id: 'toolText',
    label: 'Text tool',
    category: 'Tools',
    defaultCombo: 'T',
    description: 'Switch to rich text placement mode (ignored while typing in text).',
  },
  {
    id: 'toolShape',
    label: 'Shapes tool',
    category: 'Tools',
    defaultCombo: 'S',
    description: 'Switch to drawing shapes (ignored while typing in text).',
  },
  {
    id: 'toolLaser',
    label: 'Laser pointer',
    category: 'Tools',
    defaultCombo: 'L',
    description: 'Switch to transient laser pointer (ignored while typing in text).',
  },
  {
    id: 'toggleFloatingToolbar',
    label: 'Show / hide floating toolbar',
    category: 'Navigation & Workspace',
    defaultCombo: 'F',
    description: 'Toggle the dockable floating toolbar (ignored while typing in text).',
  },
  {
    id: 'toggleSidebar',
    label: 'Show / hide sidebar',
    category: 'Navigation & Workspace',
    defaultCombo: 'Ctrl+B',
    description: 'Expand or collapse the notebooks and pages sidebar.',
  },
  {
    id: 'teachingMode',
    label: 'Teaching mode / Full screen',
    category: 'Navigation & Workspace',
    defaultCombo: 'Ctrl+Shift+F',
    description: 'Enter or exit Teaching Mode and Full Screen presentation.',
  },
  {
    id: 'toggleReferenceTools',
    label: 'Hide / show reference tools',
    category: 'Navigation & Workspace',
    defaultCombo: 'Alt+R',
    description: 'Collapse or show Reference panel toolbars without changing zoom.',
  },
  {
    id: 'toggleToolsBar',
    label: 'Cycle tools bar (Expanded / Compact / Hidden)',
    category: 'Navigation & Workspace',
    defaultCombo: 'Ctrl+\\',
    description: 'Cycle the tools ribbon between Expanded, Compact icons, and Hidden.',
  },
  {
    id: 'newPage',
    label: 'Add new page',
    category: 'Files & Settings',
    defaultCombo: 'Ctrl+Alt+N',
    description: 'Create a new page immediately after the current page.',
  },
  {
    id: 'exportModal',
    label: 'Export & Backup',
    category: 'Files & Settings',
    defaultCombo: 'Ctrl+E',
    description: 'Open Export, Print, and .inkdesk Backup tools.',
  },
  {
    id: 'printPage',
    label: 'Print current page',
    category: 'Files & Settings',
    defaultCombo: 'Ctrl+P',
    description: 'Open Inkdesk print dialog for clean paper/ink output.',
  },
  {
    id: 'openSettings',
    label: 'Open Settings',
    category: 'Files & Settings',
    defaultCombo: 'Ctrl+,',
    description: 'Open Appearance, Writing, Workspace, and Shortcuts settings.',
  },
];

export function createDefaultShortcuts(): KeyboardShortcutsMap {
  const map = {} as KeyboardShortcutsMap;
  for (const def of SHORTCUT_DEFINITIONS) {
    map[def.id] = def.defaultCombo;
  }
  return map;
}

export function resolveShortcuts(
  overrides?: Partial<KeyboardShortcutsMap>,
): KeyboardShortcutsMap {
  const defaults = createDefaultShortcuts();
  if (!overrides) return defaults;
  const result: KeyboardShortcutsMap = { ...defaults };
  for (const def of SHORTCUT_DEFINITIONS) {
    const val = overrides[def.id];
    if (typeof val === 'string' && val.trim().length > 0) {
      result[def.id] = normalizeShortcutCombo(val);
    }
  }
  return result;
}

function canonicalKeyName(key: string): string {
  if (!key) return '';
  if (key === ' ') return 'Space';
  if (key === 'Del') return 'Delete';
  if (key === 'Esc') return 'Escape';
  if (key === 'ArrowUp') return 'ArrowUp';
  if (key === 'ArrowDown') return 'ArrowDown';
  if (key === 'ArrowLeft') return 'ArrowLeft';
  if (key === 'ArrowRight') return 'ArrowRight';
  if (key === 'PageUp' || key === 'PageDown' || key === 'Delete' || key === 'Backspace' || key === 'Escape') {
    return key;
  }
  if (/^F\d{1,2}$/i.test(key)) return key.toUpperCase();
  if (key.length === 1) return key.toUpperCase();
  return key.charAt(0).toUpperCase() + key.slice(1);
}

export function normalizeShortcutCombo(raw: string): string {
  const parts = raw
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return '';

  let ctrl = false;
  let alt = false;
  let shift = false;
  let keyPart = '';

  for (const part of parts) {
    const lower = part.toLowerCase();
    if (lower === 'ctrl' || lower === 'control' || lower === 'cmd' || lower === 'meta') {
      ctrl = true;
    } else if (lower === 'alt' || lower === 'option') {
      alt = true;
    } else if (lower === 'shift') {
      shift = true;
    } else {
      keyPart = canonicalKeyName(part);
    }
  }

  if (!keyPart) return '';
  const ordered: string[] = [];
  if (ctrl) ordered.push('Ctrl');
  if (alt) ordered.push('Alt');
  if (shift) ordered.push('Shift');
  ordered.push(keyPart);
  return ordered.join('+');
}

const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta', 'OS']);

export function eventToShortcutCombo(e: KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(e.key)) return null;
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  const key = canonicalKeyName(e.key);
  if (!key) return null;
  parts.push(key);
  return parts.join('+');
}

const FORBIDDEN_SHORTCUTS: Record<string, string> = {
  'Ctrl+N': 'Ctrl+N is reserved by the browser to open a new window (use Ctrl+Alt+N for a new page instead).',
  'Ctrl+T': 'Ctrl+T is reserved by the browser to open a new tab.',
  'Ctrl+W': 'Ctrl+W is reserved by the browser to close the current tab.',
  'Ctrl+Shift+Delete': 'Ctrl+Shift+Delete is reserved by the browser to clear browsing data.',
  'Ctrl+Shift+Backspace': 'Ctrl+Shift+Backspace is reserved by the browser.',
};

export function validateShortcutAssignment(combo: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = normalizeShortcutCombo(combo);
  if (!normalized) {
    return { valid: false, normalized: '', error: 'Press a valid key combination.' };
  }
  const forbidden = FORBIDDEN_SHORTCUTS[normalized];
  if (forbidden) {
    return { valid: false, normalized, error: forbidden };
  }
  if (normalized === 'Escape' || normalized === 'PageUp' || normalized === 'PageDown' || normalized === 'Space') {
    return {
      valid: false,
      normalized,
      error: `${normalized} is reserved for presentation navigation, cancelling actions, or panning.`,
    };
  }
  return { valid: true, normalized };
}

export function isSingleKeyShortcut(combo: string): boolean {
  const norm = normalizeShortcutCombo(combo);
  return Boolean(norm) && !norm.includes('Ctrl+') && !norm.includes('Alt+');
}

export function findShortcutClashes(
  map: KeyboardShortcutsMap,
): Record<string, ShortcutActionId[]> {
  const byCombo = new Map<string, ShortcutActionId[]>();
  for (const def of SHORTCUT_DEFINITIONS) {
    const combo = normalizeShortcutCombo(map[def.id] || def.defaultCombo);
    if (!combo) continue;
    const list = byCombo.get(combo) ?? [];
    list.push(def.id);
    byCombo.set(combo, list);
  }
  const clashes: Record<string, ShortcutActionId[]> = {};
  byCombo.forEach((ids, combo) => {
    if (ids.length > 1) {
      clashes[combo] = ids;
    }
  });
  return clashes;
}

export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'MATH-FIELD') {
    return true;
  }
  if (el.isContentEditable) return true;
  if (typeof el.closest === 'function' && el.closest('[contenteditable="true"], math-field')) {
    return true;
  }
  return false;
}

export function matchesShortcutEvent(e: KeyboardEvent, assignedCombo: string): boolean {
  const target = normalizeShortcutCombo(assignedCombo);
  if (!target) return false;
  const pressed = eventToShortcutCombo(e);
  if (!pressed) return false;
  return pressed === target;
}
