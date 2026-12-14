import Dexie, { type Table } from 'dexie';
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
import { SCHEMA_VERSION } from '../../constants/app';

export interface SchemaMetaRecord {
  key: string;
  value: number | string;
}

export class InkdeskDatabase extends Dexie {
  notebooks!: Table<Notebook, string>;
  sections!: Table<Section, string>;
  pages!: Table<Page, string>;
  elements!: Table<PageElement, string>;
  assets!: Table<Asset, string>;
  pdfDocuments!: Table<PdfDocument, string>;
  pdfAnnotations!: Table<PdfAnnotation, string>;
  lessons!: Table<LessonWorkspace, string>;
  settings!: Table<AppSettings, string>;
  meta!: Table<SchemaMetaRecord, string>;

  constructor() {
    super('InkdeskDB');

    this.version(1).stores({
      notebooks: 'id, order, deletedAt, updatedAt',
      sections: 'id, notebookId, order, deletedAt, updatedAt',
      pages: 'id, sectionId, order, favourite, deletedAt, updatedAt',
      elements: 'id, pageId, type, layerOrder, groupId',
      assets: 'id, mimeType, createdAt',
      pdfDocuments: 'id, assetId, createdAt',
      pdfAnnotations: 'id, pdfDocumentId, pageNumber',
      settings: 'id',
      meta: 'key',
    });

    this.version(SCHEMA_VERSION).stores({
      notebooks: 'id, order, deletedAt, updatedAt',
      sections: 'id, notebookId, order, deletedAt, updatedAt',
      pages: 'id, sectionId, order, favourite, deletedAt, updatedAt',
      elements: 'id, pageId, type, layerOrder, groupId',
      assets: 'id, mimeType, createdAt',
      pdfDocuments: 'id, assetId, createdAt',
      pdfAnnotations: 'id, pdfDocumentId, pageNumber',
      lessons: 'id, name, updatedAt, createdAt',
      settings: 'id',
      meta: 'key',
    });
  }
}

export const db = new InkdeskDatabase();
