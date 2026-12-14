import type { LessonWorkspace, ReferenceTab } from '../../types/inkdesk';
import { db } from '../storage/db';

export async function listLessons(): Promise<LessonWorkspace[]> {
  await db.open();
  const rows = await db.lessons.orderBy('updatedAt').reverse().toArray();
  return rows;
}

export async function saveLessonWorkspace(lesson: LessonWorkspace): Promise<void> {
  await db.open();
  await db.lessons.put(lesson);
}

export async function renameLessonWorkspace(id: string, name: string): Promise<void> {
  await db.open();
  const existing = await db.lessons.get(id);
  if (!existing) return;
  await db.lessons.put({
    ...existing,
    name: name.trim(),
    updatedAt: Date.now(),
  });
}

export async function deleteLessonWorkspace(id: string): Promise<void> {
  await db.open();
  await db.lessons.delete(id);
}

export async function captureReferencePageStates(
  tabs: ReferenceTab[],
): Promise<Record<string, { pageNumber: number; zoom: number; rotation: number }>> {
  await db.open();
  const states: Record<string, { pageNumber: number; zoom: number; rotation: number }> = {};
  for (const tab of tabs) {
    if (tab.kind !== 'pdf') continue;
    const rec = await db.pdfDocuments.where('assetId').equals(tab.assetId).first();
    if (rec) {
      states[tab.assetId] = {
        pageNumber: rec.lastPage ?? 1,
        zoom: rec.viewerZoom ?? 1,
        rotation: rec.viewerRotation ?? 0,
      };
    }
  }
  return states;
}

export async function restoreReferencePageStates(
  states?: Record<string, { pageNumber: number; zoom: number; rotation: number }>,
): Promise<void> {
  if (!states) return;
  await db.open();
  const now = Date.now();
  for (const [assetId, st] of Object.entries(states)) {
    const rec = await db.pdfDocuments.where('assetId').equals(assetId).first();
    if (rec) {
      await db.pdfDocuments.update(rec.id, {
        lastPage: st.pageNumber,
        viewerZoom: st.zoom,
        viewerRotation: st.rotation,
        updatedAt: now,
      });
    }
  }
}
