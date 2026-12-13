"use client";

import { create } from "zustand";
import { canRedo, canUndo, commit, initHistory, redo, replacePresent, undo, type History } from "./history";
import { emptyPage, newId, type DesignDoc, type DesignElement, type DesignPage, type DesignProject, type MessageLink } from "./model";
import {
  addElements,
  alignElements,
  boundsOf,
  cloneElement,
  duplicateElements,
  duplicatePage,
  getElements,
  groupElements,
  insertPage,
  moveElements,
  movePage,
  removeElements,
  removePage,
  reorderElements,
  ungroupElements,
  unionBounds,
  updateElements,
  updatePage,
  type AlignMode,
  type OrderMove,
} from "./ops";
import type { SavedElement, StoredAsset } from "./storage";

export type SaveState = "saved" | "dirty" | "saving" | "error";
export type Tool = "select" | "hand";

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;

interface EditorState {
  /** Project fields outside undo/redo: id, name, link. */
  meta: Omit<DesignProject, "doc"> | null;
  history: History<DesignDoc>;
  pageId: string;
  selection: string[];
  editingId: string | null;
  tool: Tool;
  zoom: number;
  pan: { x: number; y: number };
  /** True until the person zooms or pans: the page keeps fitting the window. */
  autoFit: boolean;
  /** Bumped to ask the canvas to fit the page again. */
  fitNonce: number;
  /** Bumped on every change that should be saved. */
  revision: number;
  saveState: SaveState;
  savedAt: string | null;
  saveError: string | null;
  assets: Record<string, StoredAsset>;
  saved: SavedElement[];
  clipboard: DesignElement[];
  lastCoalesce: { key: string; at: number } | null;

  load: (project: DesignProject) => void;
  setName: (name: string) => void;
  setLink: (link: MessageLink | null) => void;
  /** Changes the document. With `coalesce`, quick repeats (a slider drag) share one undo step. */
  change: (fn: (doc: DesignDoc) => DesignDoc, opts?: { history?: boolean; coalesce?: string }) => void;
  changePage: (fn: (page: DesignPage) => DesignPage, opts?: { history?: boolean; coalesce?: string }) => void;
  undo: () => void;
  redo: () => void;

  setPage: (id: string) => void;
  addPage: () => void;
  duplicateCurrentPage: () => void;
  deleteCurrentPage: () => void;
  moveCurrentPage: (dir: -1 | 1) => void;
  replaceCurrentPage: (page: DesignPage) => void;
  appendPage: (page: DesignPage) => void;

  select: (ids: string[]) => void;
  toggleSelect: (id: string) => void;
  selectAll: () => void;
  setEditing: (id: string | null) => void;
  insert: (els: DesignElement[], opts?: { center?: boolean }) => void;
  patchSelected: (patch: (el: DesignElement) => DesignElement, coalesce?: string) => void;
  patchElement: (id: string, patch: (el: DesignElement) => DesignElement, opts?: { history?: boolean; coalesce?: string }) => void;
  deleteSelected: () => void;
  duplicateSelected: () => void;
  reorderSelected: (move: OrderMove) => void;
  groupSelected: () => void;
  ungroupSelected: () => void;
  alignSelected: (mode: AlignMode) => void;
  nudgeSelected: (dx: number, dy: number) => void;
  copySelected: () => void;
  cutSelected: () => void;
  paste: () => void;

  setTool: (tool: Tool) => void;
  setView: (view: { zoom?: number; pan?: { x: number; y: number } }, manual?: boolean) => void;
  requestFit: () => void;

  setSave: (state: SaveState, error?: string | null) => void;
  setAssets: (assets: StoredAsset[]) => void;
  addAsset: (asset: StoredAsset) => void;
  removeAsset: (id: string) => void;
  setSaved: (saved: SavedElement[]) => void;
}

const EMPTY_DOC: DesignDoc = { pages: [emptyPage(816, 1056)] };

export const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

export const useEditorStore = create<EditorState>((set, get) => ({
  meta: null,
  history: initHistory(EMPTY_DOC),
  pageId: EMPTY_DOC.pages[0]?.id ?? "",
  selection: [],
  editingId: null,
  tool: "select",
  zoom: 1,
  pan: { x: 0, y: 0 },
  autoFit: true,
  fitNonce: 0,
  revision: 0,
  saveState: "saved",
  savedAt: null,
  saveError: null,
  assets: {},
  saved: [],
  clipboard: [],
  lastCoalesce: null,

  load: (project) => {
    const { doc, ...meta } = project;
    set((s) => ({
      meta,
      history: initHistory(doc),
      pageId: doc.pages[0]?.id ?? "",
      selection: [],
      editingId: null,
      autoFit: true,
      fitNonce: s.fitNonce + 1,
      saveState: "saved",
      savedAt: project.updatedAt,
      saveError: null,
      lastCoalesce: null,
    }));
  },
  setName: (name) => set((s) => (s.meta ? { meta: { ...s.meta, name }, revision: s.revision + 1, saveState: "dirty" } : s)),
  setLink: (link) => set((s) => (s.meta ? { meta: { ...s.meta, link }, revision: s.revision + 1, saveState: "dirty" } : s)),

  change: (fn, opts) =>
    set((s) => {
      const next = fn(s.history.present);
      if (next === s.history.present) return s;
      const now = Date.now();
      const useHistory = opts?.history !== false;
      const merge = useHistory && opts?.coalesce !== undefined && s.lastCoalesce?.key === opts.coalesce && now - s.lastCoalesce.at < 900;
      const history = !useHistory || merge ? replacePresent(s.history, next) : commit(s.history, next);
      const pageId = next.pages.some((p) => p.id === s.pageId) ? s.pageId : (next.pages[0]?.id ?? "");
      return {
        history,
        pageId,
        revision: s.revision + 1,
        saveState: "dirty",
        lastCoalesce: useHistory ? (opts?.coalesce !== undefined ? { key: opts.coalesce, at: now } : null) : s.lastCoalesce,
      };
    }),
  changePage: (fn, opts) => {
    const id = get().pageId;
    get().change((doc) => updatePage(doc, id, fn), opts);
  },
  undo: () =>
    set((s) => {
      if (!canUndo(s.history)) return s;
      const history = undo(s.history);
      const pageId = history.present.pages.some((p) => p.id === s.pageId) ? s.pageId : (history.present.pages[0]?.id ?? "");
      return { history, pageId, selection: [], editingId: null, revision: s.revision + 1, saveState: "dirty", lastCoalesce: null };
    }),
  redo: () =>
    set((s) => {
      if (!canRedo(s.history)) return s;
      const history = redo(s.history);
      const pageId = history.present.pages.some((p) => p.id === s.pageId) ? s.pageId : (history.present.pages[0]?.id ?? "");
      return { history, pageId, selection: [], editingId: null, revision: s.revision + 1, saveState: "dirty", lastCoalesce: null };
    }),

  setPage: (id) => set((s) => (s.pageId === id ? s : { pageId: id, selection: [], editingId: null, fitNonce: s.autoFit ? s.fitNonce + 1 : s.fitNonce })),
  addPage: () => {
    const cur = currentPage(get());
    const page = emptyPage(cur?.width ?? 816, cur?.height ?? 1056, cur?.background ?? "obsidian", `Page ${get().history.present.pages.length + 1}`);
    get().change((doc) => insertPage(doc, page, cur?.id));
    get().setPage(page.id);
  },
  duplicateCurrentPage: () => {
    let created: string | null = null;
    const id = get().pageId;
    get().change((doc) => {
      const r = duplicatePage(doc, id);
      created = r.newId;
      return r.doc;
    });
    if (created) get().setPage(created);
  },
  deleteCurrentPage: () => {
    const { pageId, history } = get();
    const i = history.present.pages.findIndex((p) => p.id === pageId);
    get().change((doc) => removePage(doc, pageId));
    const pages = get().history.present.pages;
    const next = pages[Math.min(Math.max(i, 0), pages.length - 1)];
    if (next) get().setPage(next.id);
  },
  moveCurrentPage: (dir) => {
    const id = get().pageId;
    get().change((doc) => movePage(doc, id, dir));
  },
  replaceCurrentPage: (page) => {
    const id = get().pageId;
    get().change((doc) => updatePage(doc, id, (p) => ({ ...page, id: p.id })));
    set((s) => ({ selection: [], editingId: null, fitNonce: s.fitNonce + 1, autoFit: true }));
  },
  appendPage: (page) => {
    get().change((doc) => insertPage(doc, page, get().pageId));
    get().setPage(page.id);
    set((s) => ({ fitNonce: s.fitNonce + 1, autoFit: true }));
  },

  select: (ids) => set((s) => (sameIds(s.selection, ids) ? s : { selection: ids, editingId: null })),
  toggleSelect: (id) => set((s) => ({ selection: s.selection.includes(id) ? s.selection.filter((x) => x !== id) : [...s.selection, id], editingId: null })),
  selectAll: () => set((s) => ({ selection: (currentPage(s)?.elements ?? []).filter((e) => !e.hidden && !e.locked).map((e) => e.id) })),
  setEditing: (id) => set({ editingId: id }),

  insert: (els, opts) => {
    const page = currentPage(get());
    if (!page || els.length === 0) return;
    let placed = els;
    if (opts?.center !== false) {
      const box = unionBounds(els.map(boundsOf));
      const dx = Math.round((page.width - box.width) / 2 - box.x);
      const dy = Math.round((page.height - box.height) / 2 - box.y);
      placed = els.map((e) => ({ ...e, x: e.x + dx, y: e.y + dy }));
    }
    get().changePage((p) => addElements(p, placed));
    set({ selection: placed.map((e) => e.id), editingId: null });
  },
  patchSelected: (patch, coalesce) => {
    const ids = get().selection;
    get().changePage((p) => updateElements(p, ids, patch), coalesce ? { coalesce: `${coalesce}:${ids.join(",")}` } : undefined);
  },
  patchElement: (id, patch, opts) => get().changePage((p) => updateElements(p, [id], patch), opts),
  deleteSelected: () => {
    const page = currentPage(get());
    if (!page) return;
    const ids = getElements(page, get().selection)
      .filter((e) => !e.locked)
      .map((e) => e.id);
    if (ids.length === 0) return;
    get().changePage((p) => removeElements(p, ids));
    set((s) => ({ selection: s.selection.filter((id) => !ids.includes(id)), editingId: null }));
  },
  duplicateSelected: () => {
    let ids: string[] = [];
    const sel = get().selection;
    get().changePage((p) => {
      const r = duplicateElements(p, sel);
      ids = r.newIds;
      return r.page;
    });
    if (ids.length) set({ selection: ids });
  },
  reorderSelected: (move) => {
    const sel = get().selection;
    get().changePage((p) => reorderElements(p, sel, move));
  },
  groupSelected: () => {
    let id: string | null = null;
    const sel = get().selection;
    get().changePage((p) => {
      const r = groupElements(p, sel);
      id = r.groupId;
      return r.page;
    });
    if (id) set({ selection: [id] });
  },
  ungroupSelected: () => {
    let ids: string[] = [];
    const sel = get().selection;
    get().changePage((p) => {
      const r = ungroupElements(p, sel);
      ids = r.childIds;
      return r.page;
    });
    if (ids.length) set({ selection: ids });
  },
  alignSelected: (mode) => {
    const sel = get().selection;
    get().changePage((p) => alignElements(p, sel, mode));
  },
  nudgeSelected: (dx, dy) => {
    const sel = get().selection;
    get().changePage((p) => moveElements(p, sel, dx, dy), { coalesce: `nudge:${sel.join(",")}` });
  },
  copySelected: () => {
    const page = currentPage(get());
    if (!page) return;
    const els = getElements(page, get().selection);
    if (els.length) set({ clipboard: els });
  },
  cutSelected: () => {
    get().copySelected();
    get().deleteSelected();
  },
  paste: () => {
    const clip = get().clipboard;
    if (clip.length === 0) return;
    const copies = clip.map((e) => ({ ...cloneElement(e, 24, 24), locked: false }) as DesignElement);
    get().insert(copies, { center: false });
    // The next paste lands a step further along.
    set({ clipboard: copies });
  },

  setTool: (tool) => set({ tool }),
  setView: (view, manual = true) =>
    set((s) => ({
      zoom: view.zoom !== undefined ? clampZoom(view.zoom) : s.zoom,
      pan: view.pan ?? s.pan,
      autoFit: manual ? false : s.autoFit,
    })),
  requestFit: () => set((s) => ({ autoFit: true, fitNonce: s.fitNonce + 1 })),

  setSave: (saveState, error = null) =>
    set((s) => ({ saveState, saveError: error, savedAt: saveState === "saved" ? new Date().toISOString() : s.savedAt })),
  setAssets: (assets) => set({ assets: Object.fromEntries(assets.map((a) => [a.id, a])) }),
  addAsset: (asset) => set((s) => ({ assets: { ...s.assets, [asset.id]: asset } })),
  removeAsset: (id) =>
    set((s) => {
      const { [id]: _gone, ...rest } = s.assets;
      void _gone;
      return { assets: rest };
    }),
  setSaved: (saved) => set({ saved }),
}));

function sameIds(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

export function currentPage(s: Pick<EditorState, "history" | "pageId">): DesignPage | null {
  return s.history.present.pages.find((p) => p.id === s.pageId) ?? s.history.present.pages[0] ?? null;
}

/** The project as it should be saved right now. */
export function snapshotProject(s: Pick<EditorState, "meta" | "history">): DesignProject | null {
  return s.meta ? { ...s.meta, doc: s.history.present, updatedAt: new Date().toISOString() } : null;
}

export function newProject(name: string, pages: DesignPage[], templateId: string | null, link: MessageLink | null): DesignProject {
  const now = new Date().toISOString();
  return { id: newId("design"), name, createdAt: now, updatedAt: now, templateId, doc: { pages }, link };
}

export const useCurrentPage = (): DesignPage | null => useEditorStore((s) => currentPage(s));

export function useSelectedElements(): DesignElement[] {
  const page = useCurrentPage();
  const selection = useEditorStore((s) => s.selection);
  if (!page) return [];
  const set = new Set(selection);
  return page.elements.filter((e) => set.has(e.id));
}
