import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  FolderOpen,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { LessonWorkspace, SplitLayoutConfig } from '../../types/inkdesk';

interface LessonWorkspacesModalProps {
  open: boolean;
  lessons: LessonWorkspace[];
  activeLessonId: string | null;
  currentLayout: SplitLayoutConfig;
  currentReferenceCount: number;
  currentBoardPageCount: number;
  defaultLessonName: string;
  isReadOnly: boolean;
  onClose: () => void;
  onSaveNewLesson: (name: string) => Promise<void>;
  onUpdateActiveLesson: () => Promise<void>;
  onOpenLesson: (lesson: LessonWorkspace) => Promise<void>;
  onRenameLesson: (id: string, name: string) => Promise<void>;
  onDeleteLesson: (id: string) => Promise<void>;
}

function describeLayout(layout: SplitLayoutConfig): string {
  if (layout.viewMode === 'board') return 'Board only';
  if (layout.viewMode === 'reference') return 'Reference only';
  return layout.orientation === 'horizontal' ? 'Split side by side' : 'Split top & bottom';
}

export const LessonWorkspacesModal: React.FC<LessonWorkspacesModalProps> = ({
  open,
  lessons,
  activeLessonId,
  currentLayout,
  currentReferenceCount,
  currentBoardPageCount,
  defaultLessonName,
  isReadOnly,
  onClose,
  onSaveNewLesson,
  onUpdateActiveLesson,
  onOpenLesson,
  onRenameLesson,
  onDeleteLesson,
}) => {
  const [nameDraft, setNameDraft] = useState(defaultLessonName);
  const [searchQuery, setSearchQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  React.useEffect(() => {
    if (open) {
      setNameDraft(defaultLessonName);
      setConfirmDeleteId(null);
      setRenamingId(null);
    }
  }, [defaultLessonName, open]);

  const activeLesson = useMemo(
    () => lessons.find((l) => l.id === activeLessonId) ?? null,
    [activeLessonId, lessons],
  );

  const filteredLessons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return lessons;
    return lessons.filter((l) => l.name.toLowerCase().includes(q));
  }, [lessons, searchQuery]);

  if (!open) return null;

  const handleSaveNew = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameDraft.trim();
    if (!trimmed || saving || isReadOnly) return;
    setSaving(true);
    try {
      await onSaveNewLesson(trimmed);
      setNameDraft('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Lesson workspaces"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--ink-border)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-[var(--ink-accent)]" />
            <div>
              <h2 className="text-base font-semibold">Lesson Workspaces</h2>
              <p className="text-xs text-[var(--ink-text-muted)]">
                Save your open reference files, split layout, and board pages together to reopen later.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close lesson workspaces"
            className="rounded-md p-1.5 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)] hover:text-[var(--ink-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Save current lesson */}
        {!isReadOnly && (
          <div className="border-b border-[var(--ink-border)] bg-[var(--ink-surface-muted)]/60 px-5 py-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold">Save current workspace</span>
              <span className="text-xs text-[var(--ink-text-muted)] tabular-nums">
                {currentReferenceCount} reference file{currentReferenceCount === 1 ? '' : 's'} ·{' '}
                {currentBoardPageCount} board page{currentBoardPageCount === 1 ? '' : 's'} ·{' '}
                {describeLayout(currentLayout)}
              </span>
            </div>

            <form onSubmit={(e) => void handleSaveNew(e)} className="flex flex-wrap gap-2">
              <input
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                placeholder="Lesson name (e.g. Physics — Optics Review)"
                aria-label="Lesson name"
                className="min-w-[220px] flex-1 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2 text-sm focus:border-[var(--ink-accent)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!nameDraft.trim() || saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ink-accent)] px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-45 whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                <span>{saving ? 'Saving…' : 'Save lesson'}</span>
              </button>
              {activeLesson && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setSaving(true);
                    void onUpdateActiveLesson().finally(() => setSaving(false));
                  }}
                  title={`Overwrite “${activeLesson.name}” with the current files, layout, and board pages`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ink-accent)]/50 bg-[var(--ink-surface)] px-3 py-2 text-sm font-medium text-[var(--ink-accent)] hover:bg-[var(--ink-accent)]/10 disabled:opacity-45 whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Update “{activeLesson.name}”</span>
                </button>
              )}
            </form>
          </div>
        )}

        {/* Saved Lessons List */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-5 py-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold">
              Saved lessons ({lessons.length})
            </h3>
            {lessons.length >= 3 && (
              <div className="relative w-56">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-text-muted)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter lessons…"
                  aria-label="Filter saved lessons"
                  className="w-full rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] py-1 pr-2.5 pl-8 text-xs focus:border-[var(--ink-accent)] focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
            {filteredLessons.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--ink-border)] p-8 text-center">
                <FolderOpen className="mx-auto mb-2 h-7 w-7 text-[var(--ink-text-muted)]" />
                <p className="text-sm font-medium">
                  {lessons.length === 0
                    ? 'No saved lessons yet'
                    : 'No lessons match your search'}
                </p>
                <p className="mt-1 text-xs text-[var(--ink-text-muted)]">
                  {lessons.length === 0
                    ? 'Open a reference file or arrange your board pages, give the lesson a name above, and click Save lesson.'
                    : 'Try a different lesson title.'}
                </p>
              </div>
            ) : (
              filteredLessons.map((lesson) => {
                const isCurrent = lesson.id === activeLessonId;
                const isRenaming = renamingId === lesson.id;
                const isDeleting = confirmDeleteId === lesson.id;

                return (
                  <div
                    key={lesson.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 transition-colors ${
                      isCurrent
                        ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/5'
                        : 'border-[var(--ink-border)] bg-[var(--ink-surface)] hover:border-[var(--ink-accent)]/50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      {isRenaming ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (renameDraft.trim()) {
                              void onRenameLesson(lesson.id, renameDraft.trim());
                            }
                            setRenamingId(null);
                          }}
                          className="flex items-center gap-1.5"
                        >
                          <input
                            type="text"
                            autoFocus
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            className="w-60 rounded border border-[var(--ink-accent)] bg-[var(--ink-surface)] px-2 py-1 text-sm font-medium focus:outline-none"
                          />
                          <button
                            type="submit"
                            aria-label="Save lesson rename"
                            className="rounded bg-[var(--ink-accent)] p-1 text-white"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingId(null)}
                            aria-label="Cancel rename"
                            className="rounded border border-[var(--ink-border)] p-1"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </form>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold">
                            {lesson.name}
                          </span>
                          {isCurrent && (
                            <span className="text-xs font-medium text-[var(--ink-accent)]">
                              · Current
                            </span>
                          )}
                        </div>
                      )}

                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--ink-text-muted)] tabular-nums">
                        <span>
                          {lesson.referenceTabs.length} reference file
                          {lesson.referenceTabs.length === 1 ? '' : 's'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {lesson.boardPageIds.length} board page
                          {lesson.boardPageIds.length === 1 ? '' : 's'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{describeLayout(lesson.splitLayout)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {new Date(lesson.updatedAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {!isReadOnly && !isRenaming && (
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(lesson.id);
                            setRenameDraft(lesson.name);
                          }}
                          title="Rename lesson"
                          aria-label={`Rename ${lesson.name}`}
                          className="rounded-md border border-[var(--ink-border)] p-1.5 text-[var(--ink-text-muted)] hover:border-[var(--ink-accent)] hover:text-[var(--ink-text)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}

                      {isDeleting ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              void onDeleteLesson(lesson.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded-md bg-[var(--ink-danger)] px-2.5 py-1 text-xs font-semibold text-white"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-md border border-[var(--ink-border)] px-2 py-1 text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          {!isReadOnly && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(lesson.id)}
                              title="Delete saved lesson"
                              aria-label={`Delete ${lesson.name}`}
                              className="rounded-md border border-[var(--ink-border)] p-1.5 text-[var(--ink-text-muted)] hover:border-[var(--ink-danger)] hover:text-[var(--ink-danger)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === lesson.id}
                            onClick={() => {
                              setBusyId(lesson.id);
                              void onOpenLesson(lesson).finally(() => setBusyId(null));
                            }}
                            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--ink-accent)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-45 whitespace-nowrap"
                          >
                            <FolderOpen className="h-3.5 w-3.5" />
                            <span>{busyId === lesson.id ? 'Opening…' : 'Open'}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
