import type {
  AppSettings,
  Asset,
  LessonWorkspace,
  Notebook,
  Page,
  PageElement,
  PdfAnnotation,
  PdfDocument,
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

export interface SnapshotPatch {
  notebooks?: Notebook[];
  sections?: Section[];
  pages?: Page[];
  elements?: PageElement[];
  deletedElementIds?: string[];
  permanentlyDeletedNotebookIds?: string[];
  permanentlyDeletedSectionIds?: string[];
  permanentlyDeletedPageIds?: string[];
  settings?: AppSettings;
}

/**
 * Storage abstraction isolating all notebook persistence behind one interface
 * so local IndexedDB can later be wrapped or swapped for cloud sync without
 * touching drawing or UI components.
 */
export interface NotebookStorageAdapter {
  readonly kind: 'indexeddb' | 'cloud-sync';
  open(): Promise<void>;
  getAllNotebooks(): Promise<Notebook[]>;
  getAllSections(): Promise<Section[]>;
  getAllPages(): Promise<Page[]>;
  getAllElements(): Promise<PageElement[]>;
  getSettings(): Promise<AppSettings | undefined>;
  saveMeta(key: string, value: number | string): Promise<void>;
  saveSnapshot(snapshot: SnapshotPatch): Promise<void>;
  getAssetsByIds(ids: readonly string[]): Promise<Asset[]>;
  saveAssets(assets: readonly Asset[]): Promise<void>;
  getPdfDocuments(): Promise<PdfDocument[]>;
  savePdfDocuments(docs: readonly PdfDocument[]): Promise<void>;
  getPdfAnnotations(): Promise<PdfAnnotation[]>;
  savePdfAnnotations(annotations: readonly PdfAnnotation[]): Promise<void>;
  getLessons(): Promise<LessonWorkspace[]>;
  saveLessons(lessons: readonly LessonWorkspace[]): Promise<void>;
}

export const indexedDbStorageAdapter: NotebookStorageAdapter = {
  kind: 'indexeddb',

  async open(): Promise<void> {
    await db.open();
  },

  async getAllNotebooks(): Promise<Notebook[]> {
    return db.notebooks.orderBy('order').toArray();
  },

  async getAllSections(): Promise<Section[]> {
    return db.sections.orderBy('order').toArray();
  },

  async getAllPages(): Promise<Page[]> {
    return db.pages.orderBy('order').toArray();
  },

  async getAllElements(): Promise<PageElement[]> {
    return db.elements.orderBy('layerOrder').toArray();
  },

  async getSettings(): Promise<AppSettings | undefined> {
    return db.settings.get('app-settings');
  },

  async saveMeta(key: string, value: number | string): Promise<void> {
    await db.meta.put({ key, value });
  },

  async saveSnapshot(snapshot: SnapshotPatch): Promise<void> {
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

  async getAssetsByIds(ids: readonly string[]): Promise<Asset[]> {
    if (ids.length === 0) return [];
    const results = await db.assets.bulkGet([...ids]);
    return results.filter((a): a is Asset => Boolean(a));
  },

  async saveAssets(assets: readonly Asset[]): Promise<void> {
    if (assets.length === 0) return;
    await db.assets.bulkPut([...assets]);
  },

  async getPdfDocuments(): Promise<PdfDocument[]> {
    return db.pdfDocuments.toArray();
  },

  async savePdfDocuments(docs: readonly PdfDocument[]): Promise<void> {
    if (docs.length === 0) return;
    await db.pdfDocuments.bulkPut([...docs]);
  },

  async getPdfAnnotations(): Promise<PdfAnnotation[]> {
    return db.pdfAnnotations.toArray();
  },

  async savePdfAnnotations(annotations: readonly PdfAnnotation[]): Promise<void> {
    if (annotations.length === 0) return;
    await db.pdfAnnotations.bulkPut([...annotations]);
  },

  async getLessons(): Promise<LessonWorkspace[]> {
    return db.lessons.toArray();
  },

  async saveLessons(lessons: readonly LessonWorkspace[]): Promise<void> {
    if (lessons.length === 0) return;
    await db.lessons.bulkPut([...lessons]);
  },
};
