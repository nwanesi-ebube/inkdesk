import JSZip from 'jszip';
import { SCHEMA_VERSION } from '../../constants/app';
import type {
  Asset,
  LessonWorkspace,
  Notebook,
  Page,
  PageElement,
  PdfAnnotation,
  PdfDocument,
  ReferenceTab,
  Section,
} from '../../types/inkdesk';
import { getStorageAdapter } from '../storage/repository';

export const INKDESK_BACKUP_SCHEMA_VERSION = SCHEMA_VERSION;

export interface InkdeskBackupManifest {
  app: 'Inkdesk';
  schemaVersion: number;
  exportedAt: number;
  notebookTitle: string;
  counts: {
    sections: number;
    pages: number;
    elements: number;
    assets: number;
    pdfDocuments: number;
    pdfAnnotations: number;
    lessons: number;
  };
}

interface SerializedAssetMeta {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: number;
  hash?: string;
  zipPath: string;
}

export interface BackupImportResult {
  notebook: Notebook;
  sections: Section[];
  pages: Page[];
  elements: PageElement[];
  lessons: LessonWorkspace[];
  counts: InkdeskBackupManifest['counts'];
}

function sanitizeZipPathPart(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80) || 'asset';
}

export async function exportNotebookBackupZip(
  notebookId: string,
  onProgress?: (percent: number, label: string) => void,
): Promise<{ blob: Blob; filename: string; manifest: InkdeskBackupManifest }> {
  const adapter = getStorageAdapter();
  onProgress?.(5, 'Collecting notebook data…');

  const allNotebooks = await adapter.getAllNotebooks();
  const notebook = allNotebooks.find((n) => n.id === notebookId);
  if (!notebook) {
    throw new Error('Could not find the selected notebook to back up.');
  }

  const allSections = await adapter.getAllSections();
  const nbSections = allSections.filter((s) => s.notebookId === notebookId && s.deletedAt === null);
  const sectionIds = new Set(nbSections.map((s) => s.id));

  const allPages = await adapter.getAllPages();
  const nbPages = allPages.filter((p) => sectionIds.has(p.sectionId) && p.deletedAt === null);
  const pageIds = new Set(nbPages.map((p) => p.id));

  const allElements = await adapter.getAllElements();
  const nbElements = allElements.filter((el) => pageIds.has(el.pageId));

  const allLessons = await adapter.getLessons();
  const nbLessons = allLessons.filter((l) => l.notebookId === notebookId);

  const assetIds = new Set<string>();
  for (const el of nbElements) {
    if (
      el.type === 'image' ||
      el.type === 'media' ||
      el.type === 'attachment' ||
      el.type === 'printout'
    ) {
      assetIds.add(el.assetId);
    }
  }
  for (const lesson of nbLessons) {
    for (const tab of lesson.referenceTabs ?? []) {
      assetIds.add(tab.assetId);
    }
  }

  const assets = await adapter.getAssetsByIds(Array.from(assetIds));
  const allPdfDocs = await adapter.getPdfDocuments();
  const nbPdfDocs = allPdfDocs.filter((d) => assetIds.has(d.assetId));
  const pdfDocIds = new Set(nbPdfDocs.map((d) => d.id));
  const allPdfAnns = await adapter.getPdfAnnotations();
  const nbPdfAnns = allPdfAnns.filter((a) => pdfDocIds.has(a.pdfDocumentId));

  onProgress?.(25, 'Packing backup archive…');
  const zip = new JSZip();

  const assetsMeta: SerializedAssetMeta[] = [];
  for (let i = 0; i < assets.length; i++) {
    const asset = assets[i];
    const zipPath = `assets/${asset.id}_${sanitizeZipPathPart(asset.name)}`;
    const buf = await asset.data.arrayBuffer();
    zip.file(zipPath, buf);
    assetsMeta.push({
      id: asset.id,
      name: asset.name,
      mimeType: asset.mimeType,
      size: asset.size,
      createdAt: asset.createdAt,
      hash: asset.hash,
      zipPath,
    });
    const pct = 25 + Math.round(((i + 1) / Math.max(1, assets.length)) * 55);
    onProgress?.(pct, `Packing asset ${i + 1} of ${assets.length}…`);
  }

  const manifest: InkdeskBackupManifest = {
    app: 'Inkdesk',
    schemaVersion: INKDESK_BACKUP_SCHEMA_VERSION,
    exportedAt: Date.now(),
    notebookTitle: notebook.title,
    counts: {
      sections: nbSections.length,
      pages: nbPages.length,
      elements: nbElements.length,
      assets: assetsMeta.length,
      pdfDocuments: nbPdfDocs.length,
      pdfAnnotations: nbPdfAnns.length,
      lessons: nbLessons.length,
    },
  };

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('data/notebook.json', JSON.stringify(notebook, null, 2));
  zip.file('data/sections.json', JSON.stringify(nbSections, null, 2));
  zip.file('data/pages.json', JSON.stringify(nbPages, null, 2));
  zip.file('data/elements.json', JSON.stringify(nbElements, null, 2));
  zip.file('data/assetsMeta.json', JSON.stringify(assetsMeta, null, 2));
  zip.file('data/pdfDocuments.json', JSON.stringify(nbPdfDocs, null, 2));
  zip.file('data/pdfAnnotations.json', JSON.stringify(nbPdfAnns, null, 2));
  zip.file('data/lessons.json', JSON.stringify(nbLessons, null, 2));

  onProgress?.(85, 'Compressing .inkdesk backup…');
  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  onProgress?.(100, 'Backup complete');

  const safeTitle = notebook.title.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Inkdesk-Notebook';
  const dateStamp = new Date().toISOString().slice(0, 10);
  return {
    blob,
    filename: `${safeTitle}-${dateStamp}.inkdesk`,
    manifest,
  };
}

async function readJsonFromZip<T>(zip: JSZip, path: string, required = true): Promise<T | null> {
  const entry = zip.file(path);
  if (!entry) {
    if (required) {
      throw new Error(`This .inkdesk backup is incomplete (missing ${path}).`);
    }
    return null;
  }
  const text = await entry.async('string');
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`This .inkdesk backup contains corrupted data in ${path}.`);
  }
}

export async function importNotebookBackupZip(
  file: File,
  onProgress?: (percent: number, label: string) => void,
): Promise<BackupImportResult> {
  if (file.size <= 0) {
    throw new Error(`“${file.name}” is empty (0 bytes) and cannot be imported.`);
  }

  onProgress?.(10, `Opening ${file.name}…`);
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new Error(
      `Could not open “${file.name}”. Make sure it is a valid .inkdesk backup archive and is not damaged.`,
    );
  }

  onProgress?.(25, 'Validating backup structure…');
  const manifest = await readJsonFromZip<InkdeskBackupManifest>(zip, 'manifest.json', true);
  if (!manifest || manifest.app !== 'Inkdesk' || typeof manifest.schemaVersion !== 'number') {
    throw new Error(`“${file.name}” is not a valid Inkdesk notebook backup file.`);
  }
  if (manifest.schemaVersion > INKDESK_BACKUP_SCHEMA_VERSION) {
    throw new Error(
      `“${file.name}” was created with a newer version of Inkdesk (schema v${manifest.schemaVersion}). Update Inkdesk before importing it.`,
    );
  }

  const srcNotebook = await readJsonFromZip<Notebook>(zip, 'data/notebook.json', true);
  const srcSections = await readJsonFromZip<Section[]>(zip, 'data/sections.json', true);
  const srcPages = await readJsonFromZip<Page[]>(zip, 'data/pages.json', true);
  const srcElements = await readJsonFromZip<PageElement[]>(zip, 'data/elements.json', true);
  const srcAssetsMeta =
    (await readJsonFromZip<SerializedAssetMeta[]>(zip, 'data/assetsMeta.json', false)) ?? [];
  const srcPdfDocs =
    (await readJsonFromZip<PdfDocument[]>(zip, 'data/pdfDocuments.json', false)) ?? [];
  const srcPdfAnns =
    (await readJsonFromZip<PdfAnnotation[]>(zip, 'data/pdfAnnotations.json', false)) ?? [];
  const srcLessons =
    (await readJsonFromZip<LessonWorkspace[]>(zip, 'data/lessons.json', false)) ?? [];

  if (
    !srcNotebook ||
    typeof srcNotebook.id !== 'string' ||
    typeof srcNotebook.title !== 'string' ||
    !Array.isArray(srcSections) ||
    !Array.isArray(srcPages) ||
    !Array.isArray(srcElements)
  ) {
    throw new Error(`“${file.name}” is missing required notebook structure.`);
  }

  const adapter = getStorageAdapter();
  const existingNotebooks = await adapter.getAllNotebooks();
  const activeTitles = new Set(
    existingNotebooks.filter((n) => n.deletedAt === null).map((n) => n.title.toLowerCase()),
  );
  const maxNbOrder = existingNotebooks
    .filter((n) => n.deletedAt === null)
    .reduce((m, n) => Math.max(m, n.order), -1);

  const now = Date.now();

  // Generate fresh UUIDs for EVERYTHING so importing always adds a copy and never overwrites existing data
  const newNotebookId = crypto.randomUUID();
  const sectionIdMap = new Map<string, string>();
  const pageIdMap = new Map<string, string>();
  const elementIdMap = new Map<string, string>();
  const groupIdMap = new Map<string, string>();
  const assetIdMap = new Map<string, string>();
  const pdfDocIdMap = new Map<string, string>();

  srcSections.forEach((s) => sectionIdMap.set(s.id, crypto.randomUUID()));
  srcPages.forEach((p) => pageIdMap.set(p.id, crypto.randomUUID()));
  srcElements.forEach((el) => {
    elementIdMap.set(el.id, crypto.randomUUID());
    if (el.groupId && !groupIdMap.has(el.groupId)) {
      groupIdMap.set(el.groupId, crypto.randomUUID());
    }
  });
  srcAssetsMeta.forEach((a) => assetIdMap.set(a.id, crypto.randomUUID()));
  srcPdfDocs.forEach((d) => pdfDocIdMap.set(d.id, crypto.randomUUID()));

  // Read & reconstruct binary asset Blobs
  const importedAssets: Asset[] = [];
  for (let i = 0; i < srcAssetsMeta.length; i++) {
    const meta = srcAssetsMeta[i];
    const assetEntry = zip.file(meta.zipPath);
    if (!assetEntry) {
      throw new Error(`Backup asset “${meta.name}” is missing from the archive.`);
    }
    const buf = await assetEntry.async('arraybuffer');
    const newId = assetIdMap.get(meta.id) ?? crypto.randomUUID();
    assetIdMap.set(meta.id, newId);
    importedAssets.push({
      id: newId,
      name: meta.name,
      mimeType: meta.mimeType || 'application/octet-stream',
      size: buf.byteLength,
      data: new Blob([buf], { type: meta.mimeType || 'application/octet-stream' }),
      createdAt: meta.createdAt || now,
      hash: meta.hash,
    });
    const pct = 35 + Math.round(((i + 1) / Math.max(1, srcAssetsMeta.length)) * 45);
    onProgress?.(pct, `Restoring asset ${meta.name}…`);
  }

  let importedTitle = srcNotebook.title;
  if (activeTitles.has(importedTitle.toLowerCase())) {
    importedTitle = `${srcNotebook.title} (Imported)`;
  }

  const importedNotebook: Notebook = {
    ...srcNotebook,
    id: newNotebookId,
    title: importedTitle,
    order: maxNbOrder + 1,
    deletedAt: null,
    updatedAt: now,
  };

  const importedSections: Section[] = srcSections.map((s, idx) => ({
    ...s,
    id: sectionIdMap.get(s.id) ?? crypto.randomUUID(),
    notebookId: newNotebookId,
    order: typeof s.order === 'number' ? s.order : idx,
    deletedAt: null,
    updatedAt: now,
  }));

  const importedPages: Page[] = srcPages.map((p, idx) => ({
    ...p,
    id: pageIdMap.get(p.id) ?? crypto.randomUUID(),
    sectionId: sectionIdMap.get(p.sectionId) ?? importedSections[0]?.id ?? newNotebookId,
    order: typeof p.order === 'number' ? p.order : idx,
    deletedAt: null,
    updatedAt: now,
  }));

  const importedElements: PageElement[] = srcElements.map((raw) => {
    const el = structuredClone(raw);
    const nextId = elementIdMap.get(el.id) ?? crypto.randomUUID();
    const nextPageId = pageIdMap.get(el.pageId) ?? el.pageId;
    const nextGroupId = el.groupId ? (groupIdMap.get(el.groupId) ?? null) : null;

    if (el.type === 'shape' && el.shapeKind === 'connector' && el.data) {
      if (el.data.startAnchor) {
        el.data.startAnchor = {
          ...el.data.startAnchor,
          elementId: elementIdMap.get(el.data.startAnchor.elementId) ?? el.data.startAnchor.elementId,
        };
      }
      if (el.data.endAnchor) {
        el.data.endAnchor = {
          ...el.data.endAnchor,
          elementId: elementIdMap.get(el.data.endAnchor.elementId) ?? el.data.endAnchor.elementId,
        };
      }
    }

    if (
      el.type === 'image' ||
      el.type === 'media' ||
      el.type === 'attachment' ||
      el.type === 'printout'
    ) {
      el.assetId = assetIdMap.get(el.assetId) ?? el.assetId;
    }

    return {
      ...el,
      id: nextId,
      pageId: nextPageId,
      groupId: nextGroupId,
    };
  });

  const importedPdfDocs: PdfDocument[] = srcPdfDocs.map((d) => ({
    ...d,
    id: pdfDocIdMap.get(d.id) ?? crypto.randomUUID(),
    assetId: assetIdMap.get(d.assetId) ?? d.assetId,
    updatedAt: now,
  }));

  const importedPdfAnns: PdfAnnotation[] = srcPdfAnns.map((a) => ({
    ...a,
    id: crypto.randomUUID(),
    pdfDocumentId: pdfDocIdMap.get(a.pdfDocumentId) ?? a.pdfDocumentId,
    updatedAt: now,
  }));

  const importedLessons: LessonWorkspace[] = srcLessons.map((l) => {
    const remappedTabs: ReferenceTab[] = (l.referenceTabs ?? []).map((t) => {
      const mappedAssetId = assetIdMap.get(t.assetId) ?? t.assetId;
      return {
        ...t,
        id: mappedAssetId,
        assetId: mappedAssetId,
      };
    });
    const remappedBoardIds = (l.boardPageIds ?? []).map((id) => pageIdMap.get(id) ?? id);
    return {
      ...l,
      id: crypto.randomUUID(),
      notebookId: newNotebookId,
      sectionId: sectionIdMap.get(l.sectionId) ?? importedSections[0]?.id ?? l.sectionId,
      activePageId: l.activePageId ? (pageIdMap.get(l.activePageId) ?? null) : null,
      boardPageIds: remappedBoardIds,
      referenceTabs: remappedTabs,
      activeReferenceTabId: l.activeReferenceTabId
        ? (assetIdMap.get(l.activeReferenceTabId) ?? l.activeReferenceTabId)
        : null,
      snapshot: l.snapshot
        ? {
            pages: l.snapshot.pages.map((sp) => ({
              ...sp,
              id: pageIdMap.get(sp.id) ?? sp.id,
              sectionId: sectionIdMap.get(sp.sectionId) ?? sp.sectionId,
            })),
            elements: l.snapshot.elements.map((se) => ({
              ...se,
              id: elementIdMap.get(se.id) ?? se.id,
              pageId: pageIdMap.get(se.pageId) ?? se.pageId,
            })),
          }
        : undefined,
      updatedAt: now,
    };
  });

  onProgress?.(88, 'Saving imported copy to storage…');
  await adapter.saveAssets(importedAssets);
  await adapter.savePdfDocuments(importedPdfDocs);
  await adapter.savePdfAnnotations(importedPdfAnns);
  await adapter.saveLessons(importedLessons);
  await adapter.saveSnapshot({
    notebooks: [importedNotebook],
    sections: importedSections,
    pages: importedPages,
    elements: importedElements,
  });

  onProgress?.(100, 'Import complete');

  return {
    notebook: importedNotebook,
    sections: importedSections,
    pages: importedPages,
    elements: importedElements,
    lessons: importedLessons,
    counts: {
      sections: importedSections.length,
      pages: importedPages.length,
      elements: importedElements.length,
      assets: importedAssets.length,
      pdfDocuments: importedPdfDocs.length,
      pdfAnnotations: importedPdfAnns.length,
      lessons: importedLessons.length,
    },
  };
}
