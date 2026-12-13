import type { PageElement } from '../../types/inkdesk';

export interface ElementMutationResult {
  elements: PageElement[];
  upserted: PageElement[];
  removedIds: string[];
}

export interface PageCommand {
  readonly id: string;
  readonly pageId: string;
  readonly label: string;
  redo(currentPageElements: PageElement[]): ElementMutationResult;
  undo(currentPageElements: PageElement[]): ElementMutationResult;
}

export class AddElementsCommand implements PageCommand {
  readonly id = crypto.randomUUID();
  readonly pageId: string;
  readonly label: string;
  private readonly added: PageElement[];

  constructor(pageId: string, added: PageElement[], label = 'Draw stroke') {
    this.pageId = pageId;
    this.added = added;
    this.label = label;
  }

  redo(currentPageElements: PageElement[]): ElementMutationResult {
    const addedIds = new Set(this.added.map((e) => e.id));
    const filtered = currentPageElements.filter((e) => !addedIds.has(e.id));
    return {
      elements: [...filtered, ...this.added].sort((a, b) => a.layerOrder - b.layerOrder),
      upserted: this.added,
      removedIds: [],
    };
  }

  undo(currentPageElements: PageElement[]): ElementMutationResult {
    const removedSet = new Set(this.added.map((e) => e.id));
    return {
      elements: currentPageElements.filter((e) => !removedSet.has(e.id)),
      upserted: [],
      removedIds: this.added.map((e) => e.id),
    };
  }
}

export class ReplaceElementsCommand implements PageCommand {
  readonly id = crypto.randomUUID();
  readonly pageId: string;
  readonly label: string;
  private readonly removed: PageElement[];
  private readonly added: PageElement[];

  constructor(
    pageId: string,
    removed: PageElement[],
    added: PageElement[],
    label = 'Erase ink',
  ) {
    this.pageId = pageId;
    this.removed = removed;
    this.added = added;
    this.label = label;
  }

  redo(currentPageElements: PageElement[]): ElementMutationResult {
    const removedIds = new Set(this.removed.map((e) => e.id));
    const addedIds = new Set(this.added.map((e) => e.id));
    const kept = currentPageElements.filter(
      (e) => !removedIds.has(e.id) && !addedIds.has(e.id),
    );
    return {
      elements: [...kept, ...this.added].sort((a, b) => a.layerOrder - b.layerOrder),
      upserted: this.added,
      removedIds: this.removed.map((e) => e.id),
    };
  }

  undo(currentPageElements: PageElement[]): ElementMutationResult {
    const addedIds = new Set(this.added.map((e) => e.id));
    const restoredIds = new Set(this.removed.map((e) => e.id));
    const kept = currentPageElements.filter(
      (e) => !addedIds.has(e.id) && !restoredIds.has(e.id),
    );
    return {
      elements: [...kept, ...this.removed].sort((a, b) => a.layerOrder - b.layerOrder),
      upserted: this.removed,
      removedIds: this.added.map((e) => e.id),
    };
  }
}

export class ClearElementsCommand implements PageCommand {
  readonly id = crypto.randomUUID();
  readonly pageId: string;
  readonly label: string;
  private readonly removed: PageElement[];

  constructor(pageId: string, removed: PageElement[], label = 'Clear page') {
    this.pageId = pageId;
    this.removed = removed;
    this.label = label;
  }

  redo(currentPageElements: PageElement[]): ElementMutationResult {
    const removedSet = new Set(this.removed.map((e) => e.id));
    return {
      elements: currentPageElements.filter((e) => !removedSet.has(e.id)),
      upserted: [],
      removedIds: this.removed.map((e) => e.id),
    };
  }

  undo(currentPageElements: PageElement[]): ElementMutationResult {
    const restoredIds = new Set(this.removed.map((e) => e.id));
    const filtered = currentPageElements.filter((e) => !restoredIds.has(e.id));
    return {
      elements: [...filtered, ...this.removed].sort((a, b) => a.layerOrder - b.layerOrder),
      upserted: this.removed,
      removedIds: [],
    };
  }
}

interface PageHistoryStack {
  undoStack: PageCommand[];
  redoStack: PageCommand[];
}

const MAX_HISTORY_PER_PAGE = 250;

export class PerPageUndoManager {
  private stacks = new Map<string, PageHistoryStack>();

  private getStack(pageId: string): PageHistoryStack {
    let stack = this.stacks.get(pageId);
    if (!stack) {
      stack = { undoStack: [], redoStack: [] };
      this.stacks.set(pageId, stack);
    }
    return stack;
  }

  execute(
    command: PageCommand,
    currentPageElements: PageElement[],
  ): ElementMutationResult {
    const result = command.redo(currentPageElements);
    const stack = this.getStack(command.pageId);
    stack.undoStack.push(command);
    if (stack.undoStack.length > MAX_HISTORY_PER_PAGE) {
      stack.undoStack.shift();
    }
    stack.redoStack = [];
    return result;
  }

  undo(
    pageId: string,
    currentPageElements: PageElement[],
  ): ElementMutationResult | null {
    const stack = this.getStack(pageId);
    const cmd = stack.undoStack.pop();
    if (!cmd) return null;
    const result = cmd.undo(currentPageElements);
    stack.redoStack.push(cmd);
    return result;
  }

  redo(
    pageId: string,
    currentPageElements: PageElement[],
  ): ElementMutationResult | null {
    const stack = this.getStack(pageId);
    const cmd = stack.redoStack.pop();
    if (!cmd) return null;
    const result = cmd.redo(currentPageElements);
    stack.undoStack.push(cmd);
    return result;
  }

  canUndo(pageId: string): boolean {
    return (this.stacks.get(pageId)?.undoStack.length ?? 0) > 0;
  }

  canRedo(pageId: string): boolean {
    return (this.stacks.get(pageId)?.redoStack.length ?? 0) > 0;
  }

  getUndoLabel(pageId: string): string | null {
    const stack = this.stacks.get(pageId)?.undoStack;
    if (!stack || stack.length === 0) return null;
    return stack[stack.length - 1].label;
  }

  getRedoLabel(pageId: string): string | null {
    const stack = this.stacks.get(pageId)?.redoStack;
    if (!stack || stack.length === 0) return null;
    return stack[stack.length - 1].label;
  }

  cloneHistory(_fromPageId: string, toPageId: string): void {
    this.stacks.delete(toPageId);
  }
}
