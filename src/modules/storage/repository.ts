import {
  DAY1_PEN_COLOURS,
  DAY1_PEN_WIDTHS,
  DEFAULT_CUSTOM_PEN,
  DEFAULT_DRAW_TOOLBAR_GROUPS,
  DEFAULT_PEN_SLOTS,
  DEFAULT_WRITING_FEEL,
  ERASER_SIZE_PRESETS,
  HIGHLIGHTER_COLOURS,
  HIGHLIGHTER_WIDTH_PRESETS,
  SCHEMA_VERSION,
  UNITS_PER_MM,
} from '../../constants/app';
import { normalizeWritingFeel } from '../ink/trailPolicy';
import type {
  AppSettings,
  FloatingToolbarConfig,
  Notebook,
  Page,
  PageElement,
  PaperConfig,
  ReferenceVisibleGroups,
  Section,
  SplitLayoutConfig,
  TeachingDefaultsConfig,
  WorkspaceDefaultsConfig,
} from '../../types/inkdesk';
import { createDefaultShortcuts } from '../settings/shortcuts';
import { isValidPaperColour, normalizePaperColour } from '../ink/inkRenderer';
import {
  indexedDbStorageAdapter,
  type NotebookStorageAdapter,
  type SaveElementsResult,
  type SnapshotPatch,
  type WorkspaceSnapshot,
} from './storageAdapter';

export type { SaveElementsResult, WorkspaceSnapshot };

let activeAdapter: NotebookStorageAdapter = indexedDbStorageAdapter;

export function getStorageAdapter(): NotebookStorageAdapter {
  return activeAdapter;
}

export function setStorageAdapter(adapter: NotebookStorageAdapter): void {
  activeAdapter = adapter;
}

export function createDefaultReferenceVisibleGroups(): ReferenceVisibleGroups {
  return {
    fileTabs: true,
    pageBar: true,
    annotationTools: true,
    searchBar: true,
    thumbnails: true,
  };
}

export function createDefaultSplitLayout(): SplitLayoutConfig {
  return {
    viewMode: 'board',
    orientation: 'horizontal',
    swapped: false,
    dividerRatio: 0.48,
    activePane: 'board',
    collapsedPane: 'none',
    referenceToolsCollapsed: false,
    referenceVisibleGroups: createDefaultReferenceVisibleGroups(),
    referencePageLayout: 'continuous',
  };
}

export function createDefaultFloatingToolbar(): FloatingToolbarConfig {
  return {
    visible: false,
    dock: 'bottom',
    x: 24,
    y: 96,
    collapsed: false,
    autoHide: false,
  };
}

export function createDefaultPaper(): PaperConfig {
  return {
    colour: '#FFFFFF',
    pattern: 'ruled',
    spacing: Math.round(7.1 * UNITS_PER_MM * 100) / 100, // 7.1 mm college ruled
    lineColour: '#CBD5E1',
    lineOpacity: 0.85,
  };
}

export function createDefaultWorkspaceDefaults(): WorkspaceDefaultsConfig {
  return {
    pageSize: 'A4',
    orientation: 'portrait',
    paper: createDefaultPaper(),
    defaultZoom: 1,
    splitOrientation: 'horizontal',
    splitDividerRatio: 0.48,
  };
}

export function createDefaultTeachingDefaults(): TeachingDefaultsConfig {
  return {
    autoFitOnEnter: true,
    showFloatingToolbarOnEnter: true,
    defaultBoardPaper: 'keep',
    defaultPointerTool: 'laser',
  };
}

export function createDefaultSettings(): AppSettings {
  return {
    id: 'app-settings',
    schemaVersion: SCHEMA_VERSION,
    theme: 'light',
    customAccent: '#2253C8',
    displayName: '',
    interfaceFontSizePx: 14,
    toolbarStyle: 'compact',
    defaultPenColour: DAY1_PEN_COLOURS[0].value,
    defaultPenWidth: DAY1_PEN_WIDTHS[1].units,
    activeTool: 'pen',
    activePenStyle: 'ballpoint',
    penOpacity: 1,
    penPressureSensitivity: 0.75,
    penSmoothing: 0.55,
    highlighterColour: HIGHLIGHTER_COLOURS[0].value,
    highlighterWidth: HIGHLIGHTER_WIDTH_PRESETS[1].units,
    highlighterOpacity: 0.38,
    eraserMode: 'partial',
    eraserSize: ERASER_SIZE_PRESETS[0].units,
    eraserTarget: 'all',
    selectionMode: 'lasso',
    activeShapeKind: 'rectangle',
    shapeStrokeColour: '#17233F',
    shapeFillColour: 'transparent',
    shapeStrokeWidth: 2.5,
    shapeOpacity: 1,
    snapToGrid: false,
    alignmentGuides: true,
    shapeRecognition: true,
    fingerAction: 'draw',
    penOnlyMode: false,
    penIconStyle: 'gallery',
    pressureFeel: 'medium',
    performanceMode: false,
    writingFeel: { ...DEFAULT_WRITING_FEEL },
    referenceWritingFeel: { ...DEFAULT_WRITING_FEEL },
    writeFeelApplyTo: 'board',
    calligraphyNibAngleDeg: 45,
    customPen: { ...DEFAULT_CUSTOM_PEN },
    penSlots: DEFAULT_PEN_SLOTS.map((slot) => ({
      ...slot,
      custom: slot.custom ? { ...slot.custom } : undefined,
    })),
    activePenSlotId: 'slot-ballpoint',
    favouritePens: [
      {
        id: 'fav-ballpoint-navy',
        label: 'Ballpoint Navy',
        tool: 'ballpoint',
        colour: '#17233F',
        width: 3.4,
        opacity: 1,
        pressureSensitivity: 0.6,
        smoothing: 0.5,
      },
      {
        id: 'fav-fountain-blue',
        label: 'Fountain Blue',
        tool: 'fountain',
        colour: '#2253C8',
        width: 4.2,
        opacity: 1,
        pressureSensitivity: 0.85,
        smoothing: 0.65,
      },
      {
        id: 'fav-marking-red',
        label: 'Grading Red',
        tool: 'fineliner',
        colour: '#C22F2F',
        width: 2.6,
        opacity: 1,
        pressureSensitivity: 0.2,
        smoothing: 0.45,
      },
    ],
    sidebarOpen: true,
    tabStripVisible: true,
    ribbonVisible: true,
    ribbonCollapseMode: 'expanded',
    ribbonAutoCollapse: false,
    drawToolbarGroups: { ...DEFAULT_DRAW_TOOLBAR_GROUPS },
    recentPenColours: ['#17233F', '#2253C8', '#C22F2F'],
    pointerColour: '#EF4444',
    pointerSize: 1,
    drawingBarVisible: true,
    propertiesBarVisible: true,
    thumbnailsVisible: false,
    statusBarVisible: true,
    interfaceDensity: 'comfortable',
    pageSortBy: 'custom',
    recentPageIds: [],
    referenceTabs: [],
    activeReferenceTabId: null,
    referenceViewerOpen: false,
    splitLayout: createDefaultSplitLayout(),
    activeLessonId: null,
    floatingToolbar: createDefaultFloatingToolbar(),
    workspaceDefaults: createDefaultWorkspaceDefaults(),
    teachingDefaults: createDefaultTeachingDefaults(),
    shortcuts: createDefaultShortcuts(),
    lastBackupAt: null,
    backupReminderDismissedAt: null,
    activeNotebookId: null,
    activeSectionId: null,
    activePageId: null,
  };
}

export function createNewNotebook(title: string, order: number): Notebook {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    title,
    order,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
}

export function createNewSection(notebookId: string, title: string, order: number): Section {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    notebookId,
    title,
    order,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
}

export function createNewPage(
  sectionId: string,
  title: string,
  order: number,
  paper?: PaperConfig,
): Page {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    sectionId,
    title,
    description: '',
    order,
    favourite: false,
    size: 'A4',
    orientation: 'portrait',
    paper: paper ? { ...paper } : createDefaultPaper(),
    template: 'blank',
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
}

export async function requestPersistentStorage(): Promise<'granted' | 'denied' | 'unsupported'> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
      return 'unsupported';
    }
    const already = await navigator.storage.persisted();
    if (already) return 'granted';
    const granted = await navigator.storage.persist();
    return granted ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

export function formatStorageError(err: unknown): string {
  if (err instanceof Error) {
    if (err.name === 'QuotaExceededError') {
      return 'Browser storage is full. Free up disk space or delete unused items from the Recycle bin.';
    }
    return `Could not save to browser storage (${err.message}). Keep this tab open until storage is available.`;
  }
  return 'Could not save to browser storage. Keep this tab open and check your browser privacy settings.';
}

const yieldTick = () => new Promise<void>((resolve) => window.setTimeout(resolve, 0));

export const storageRepository = {
  async loadWorkspace(
    onProgress?: (percent: number, stage: string) => void,
  ): Promise<WorkspaceSnapshot> {
    onProgress?.(8, 'Opening browser storage…');
    await activeAdapter.open();
    await activeAdapter.saveMeta('schemaVersion', SCHEMA_VERSION);

    onProgress?.(24, 'Loading notebooks & sections…');
    let notebooks = await activeAdapter.getAllNotebooks();
    let sections = await activeAdapter.getAllSections();
    await yieldTick();

    onProgress?.(48, 'Loading pages…');
    let pages = await activeAdapter.getAllPages();
    await yieldTick();

    onProgress?.(74, 'Loading ink strokes, text & media…');
    const elements = await activeAdapter.getAllElements();
    await yieldTick();

    onProgress?.(90, 'Restoring workspace preferences…');
    const storedSettings = await activeAdapter.getSettings();
    const defaults = createDefaultSettings();
    const resolvedSplitLayout: SplitLayoutConfig = {
      ...createDefaultSplitLayout(),
      ...(storedSettings?.splitLayout ?? {}),
      ...(storedSettings?.splitLayout === undefined && storedSettings?.referenceViewerOpen
        ? { viewMode: 'reference', activePane: 'reference' }
        : {}),
    };
    let settings: AppSettings = {
      ...defaults,
      ...(storedSettings ?? {}),
      schemaVersion: SCHEMA_VERSION,
      splitLayout: resolvedSplitLayout,
      floatingToolbar: {
        ...createDefaultFloatingToolbar(),
        ...(storedSettings?.floatingToolbar ?? {}),
      },
      workspaceDefaults: {
        ...createDefaultWorkspaceDefaults(),
        ...(storedSettings?.workspaceDefaults ?? {}),
        paper: {
          ...createDefaultPaper(),
          ...(storedSettings?.workspaceDefaults?.paper ?? {}),
        },
      },
      teachingDefaults: {
        ...createDefaultTeachingDefaults(),
        ...(storedSettings?.teachingDefaults ?? {}),
      },
      shortcuts: {
        ...createDefaultShortcuts(),
        ...(storedSettings?.shortcuts ?? {}),
      },
      writingFeel: normalizeWritingFeel(storedSettings?.writingFeel),
      referenceWritingFeel: normalizeWritingFeel(storedSettings?.referenceWritingFeel),
      writeFeelApplyTo:
        storedSettings?.writeFeelApplyTo === 'reference' ||
        storedSettings?.writeFeelApplyTo === 'both' ||
        storedSettings?.writeFeelApplyTo === 'board'
          ? storedSettings.writeFeelApplyTo
          : 'board',
      ribbonCollapseMode:
        storedSettings?.ribbonCollapseMode ??
        (storedSettings?.ribbonVisible === false ? 'hidden' : 'expanded'),
      ribbonAutoCollapse: storedSettings?.ribbonAutoCollapse ?? false,
      drawToolbarGroups: {
        ...DEFAULT_DRAW_TOOLBAR_GROUPS,
        ...(storedSettings?.drawToolbarGroups ?? {}),
      },
      recentPenColours: storedSettings?.recentPenColours ?? ['#17233F', '#2253C8', '#C22F2F'],
      pointerColour: storedSettings?.pointerColour ?? '#EF4444',
      pointerSize: storedSettings?.pointerSize ?? 1,
    };

    // Repair any old or corrupt pages whose paper colour is missing, invalid, or transparent.
    const repairedPages: Page[] = [];
    pages = pages.map((page) => {
      const currentColour = page.paper?.colour;
      if (!isValidPaperColour(currentColour)) {
        const repaired: Page = {
          ...page,
          paper: {
            ...createDefaultPaper(),
            ...(page.paper ?? {}),
            colour: normalizePaperColour(currentColour),
          },
          updatedAt: Date.now(),
        };
        repairedPages.push(repaired);
        return repaired;
      }
      return page;
    });

    const activeNotebooks = notebooks.filter((n) => n.deletedAt === null);
    if (activeNotebooks.length === 0) {
      const nb = createNewNotebook('My Notebook', 0);
      const sec = createNewSection(nb.id, 'General Notes', 0);
      const p1 = createNewPage(sec.id, 'Page 1', 0, settings.workspaceDefaults?.paper);
      p1.size = settings.workspaceDefaults?.pageSize ?? 'A4';
      p1.orientation = settings.workspaceDefaults?.orientation ?? 'portrait';
      settings = {
        ...settings,
        activeNotebookId: nb.id,
        activeSectionId: sec.id,
        activePageId: p1.id,
      };
      await activeAdapter.saveSnapshot({
        notebooks: [nb],
        sections: [sec],
        pages: [...repairedPages, p1],
        settings,
      });
      notebooks = [...notebooks, nb];
      sections = [...sections, sec];
      pages = [...pages, p1];
    } else {
      await activeAdapter.saveSnapshot({
        ...(repairedPages.length > 0 ? { pages: repairedPages } : {}),
        settings,
      });
    }

    return {
      notebooks,
      sections,
      pages,
      elements,
      settings,
    };
  },

  async saveSnapshot(snapshot: SnapshotPatch): Promise<void> {
    await activeAdapter.saveSnapshot(snapshot);
  },

  async saveElementsRelaxed(
    elements: PageElement[],
    deletedElementIds?: string[],
  ): Promise<SaveElementsResult> {
    return activeAdapter.saveElementsRelaxed(elements, deletedElementIds);
  },
};
