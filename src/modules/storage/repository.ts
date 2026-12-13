import {
  DAY1_PEN_COLOURS,
  DAY1_PEN_WIDTHS,
  ERASER_SIZE_PRESETS,
  HIGHLIGHTER_COLOURS,
  HIGHLIGHTER_WIDTH_PRESETS,
  SCHEMA_VERSION,
  UNITS_PER_MM,
} from '../../constants/app';
import type {
  AppSettings,
  Notebook,
  Page,
  PageElement,
  PaperConfig,
  Section,
} from '../../types/inkdesk';
import { db } from './db';

export interface WorkspaceSnapshot {
  notebooks: Notebook[];
  sections: Section[];
  pages: Page[];
  elements: PageElement[];
  settings: AppSettings;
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

export function createDefaultSettings(): AppSettings {
  return {
    id: 'app-settings',
    schemaVersion: SCHEMA_VERSION,
    theme: 'light',
    customAccent: '#2253C8',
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
    drawingBarVisible: true,
    propertiesBarVisible: true,
    thumbnailsVisible: false,
    statusBarVisible: true,
    interfaceDensity: 'comfortable',
    pageSortBy: 'custom',
    recentPageIds: [],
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

export const storageRepository = {
  async loadWorkspace(): Promise<WorkspaceSnapshot> {
    await db.open();
    await db.meta.put({ key: 'schemaVersion', value: SCHEMA_VERSION });

    let notebooks = await db.notebooks.orderBy('order').toArray();
    let sections = await db.sections.orderBy('order').toArray();
    let pages = await db.pages.orderBy('order').toArray();
    const elements = await db.elements.orderBy('layerOrder').toArray();
    const storedSettings = await db.settings.get('app-settings');
    let settings: AppSettings = {
      ...createDefaultSettings(),
      ...(storedSettings ?? {}),
    };

    const activeNotebooks = notebooks.filter((n) => n.deletedAt === null);
    if (activeNotebooks.length === 0) {
      const nb = createNewNotebook('My Notebook', 0);
      const sec = createNewSection(nb.id, 'General Notes', 0);
      const p1 = createNewPage(sec.id, 'Page 1', 0);
      await db.transaction('rw', db.notebooks, db.sections, db.pages, db.settings, async () => {
        await db.notebooks.put(nb);
        await db.sections.put(sec);
        await db.pages.put(p1);
        settings = {
          ...settings!,
          activeNotebookId: nb.id,
          activeSectionId: sec.id,
          activePageId: p1.id,
        };
        await db.settings.put(settings);
      });
      notebooks = [...notebooks, nb];
      sections = [...sections, sec];
      pages = [...pages, p1];
    } else {
      await db.settings.put(settings);
    }

    return {
      notebooks,
      sections,
      pages,
      elements,
      settings,
    };
  },

  async saveSnapshot(snapshot: {
    notebooks?: Notebook[];
    sections?: Section[];
    pages?: Page[];
    elements?: PageElement[];
    deletedElementIds?: string[];
    permanentlyDeletedNotebookIds?: string[];
    permanentlyDeletedSectionIds?: string[];
    permanentlyDeletedPageIds?: string[];
    settings?: AppSettings;
  }): Promise<void> {
    await db.transaction(
      'rw',
      [db.notebooks, db.sections, db.pages, db.elements, db.settings],
      async () => {
        if (snapshot.notebooks && snapshot.notebooks.length > 0) {
          await db.notebooks.bulkPut(snapshot.notebooks);
        }
        if (snapshot.sections && snapshot.sections.length > 0) {
          await db.sections.bulkPut(snapshot.sections);
        }
        if (snapshot.pages && snapshot.pages.length > 0) {
          await db.pages.bulkPut(snapshot.pages);
        }
        if (snapshot.elements && snapshot.elements.length > 0) {
          await db.elements.bulkPut(snapshot.elements);
        }
        if (snapshot.deletedElementIds && snapshot.deletedElementIds.length > 0) {
          await db.elements.bulkDelete(snapshot.deletedElementIds);
        }
        if (
          snapshot.permanentlyDeletedPageIds &&
          snapshot.permanentlyDeletedPageIds.length > 0
        ) {
          await db.pages.bulkDelete(snapshot.permanentlyDeletedPageIds);
        }
        if (
          snapshot.permanentlyDeletedSectionIds &&
          snapshot.permanentlyDeletedSectionIds.length > 0
        ) {
          await db.sections.bulkDelete(snapshot.permanentlyDeletedSectionIds);
        }
        if (
          snapshot.permanentlyDeletedNotebookIds &&
          snapshot.permanentlyDeletedNotebookIds.length > 0
        ) {
          await db.notebooks.bulkDelete(snapshot.permanentlyDeletedNotebookIds);
        }
        if (snapshot.settings) {
          await db.settings.put(snapshot.settings);
        }
      },
    );
  },
};
