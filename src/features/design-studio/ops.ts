/**
 * Pure operations on a design document. Every function returns a new value and leaves its input
 * untouched, so the editor's undo history is just a list of documents.
 */
import { newId, type Binding, type DesignDoc, type DesignElement, type DesignPage, type GroupElement, type TextElement } from "./model";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Rotates a point around the origin, clockwise in screen coordinates. */
export function rotatePoint(x: number, y: number, deg: number): { x: number; y: number } {
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  return { x: x * c - y * s, y: x * s + y * c };
}

/** Axis-aligned bounds of an element, allowing for its rotation around the top-left corner. */
export function boundsOf(el: Pick<DesignElement, "x" | "y" | "width" | "height" | "rotation">): Box {
  if (!el.rotation) return { x: el.x, y: el.y, width: el.width, height: el.height };
  const pts = [
    { x: 0, y: 0 },
    rotatePoint(el.width, 0, el.rotation),
    rotatePoint(el.width, el.height, el.rotation),
    rotatePoint(0, el.height, el.rotation),
  ];
  const xs = pts.map((p) => p.x + el.x);
  const ys = pts.map((p) => p.y + el.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

export function unionBounds(boxes: Box[]): Box {
  if (boxes.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, width: Math.max(...boxes.map((b) => b.x + b.width)) - x, height: Math.max(...boxes.map((b) => b.y + b.height)) - y };
}

const round = (n: number) => Math.round(n * 100) / 100;

/* ---------- elements on a page ---------- */

export function getElements(page: DesignPage, ids: readonly string[]): DesignElement[] {
  const set = new Set(ids);
  return page.elements.filter((e) => set.has(e.id));
}

export function updateElements(page: DesignPage, ids: readonly string[], patch: (el: DesignElement) => DesignElement): DesignPage {
  const set = new Set(ids);
  let changed = false;
  const elements = page.elements.map((e) => {
    if (!set.has(e.id)) return e;
    const next = patch(e);
    if (next !== e) changed = true;
    return next;
  });
  return changed ? { ...page, elements } : page;
}

export function addElements(page: DesignPage, els: DesignElement[]): DesignPage {
  return els.length ? { ...page, elements: [...page.elements, ...els] } : page;
}

export function removeElements(page: DesignPage, ids: readonly string[]): DesignPage {
  const set = new Set(ids);
  const elements = page.elements.filter((e) => !set.has(e.id));
  return elements.length === page.elements.length ? page : { ...page, elements };
}

/** Deep copy with fresh ids (children too). */
export function cloneElement(el: DesignElement, dx = 0, dy = 0): DesignElement {
  const base = { ...el, id: newId("el"), x: el.x + dx, y: el.y + dy };
  if (base.type === "group") return { ...base, children: base.children.map((c) => cloneElement(c)) };
  return base;
}

export function duplicateElements(page: DesignPage, ids: readonly string[], offset = 16): { page: DesignPage; newIds: string[] } {
  const copies = getElements(page, ids).map((e) => ({ ...cloneElement(e, offset, offset), locked: false }) as DesignElement);
  return { page: addElements(page, copies), newIds: copies.map((c) => c.id) };
}

export type OrderMove = "front" | "back" | "forward" | "backward";

/** Changes stacking order. The last element in the list is drawn on top. */
export function reorderElements(page: DesignPage, ids: readonly string[], move: OrderMove): DesignPage {
  const set = new Set(ids);
  const els = page.elements;
  if (!els.some((e) => set.has(e.id))) return page;
  let next: DesignElement[];
  if (move === "front") next = [...els.filter((e) => !set.has(e.id)), ...els.filter((e) => set.has(e.id))];
  else if (move === "back") next = [...els.filter((e) => set.has(e.id)), ...els.filter((e) => !set.has(e.id))];
  else {
    next = [...els];
    if (move === "forward") {
      for (let i = next.length - 2; i >= 0; i--) {
        const a = next[i];
        const b = next[i + 1];
        if (a && b && set.has(a.id) && !set.has(b.id)) [next[i], next[i + 1]] = [b, a];
      }
    } else {
      for (let i = 1; i < next.length; i++) {
        const a = next[i];
        const b = next[i - 1];
        if (a && b && set.has(a.id) && !set.has(b.id)) [next[i], next[i - 1]] = [b, a];
      }
    }
  }
  return next.every((e, i) => e === els[i]) ? page : { ...page, elements: next };
}

/** Scales an element's size (not its position). Text scales its font with the vertical factor. */
export function scaleElement(el: DesignElement, sx: number, sy: number): DesignElement {
  const width = round(Math.max(1, el.width * sx));
  const height = round(Math.max(1, el.height * sy));
  switch (el.type) {
    case "text":
      return { ...el, width, height, fontSize: round(Math.max(4, el.fontSize * sy)), padding: round(el.padding * sy) };
    case "group":
      return { ...el, width, height, children: el.children.map((c) => ({ ...scaleElement(c, sx, sy), x: round(c.x * sx), y: round(c.y * sy) })) };
    case "icon": {
      const side = Math.max(width, height);
      return { ...el, width: side, height: side };
    }
    default:
      return { ...el, width, height };
  }
}

export function groupElements(page: DesignPage, ids: readonly string[]): { page: DesignPage; groupId: string | null } {
  const set = new Set(ids);
  const members = page.elements.filter((e) => set.has(e.id));
  if (members.length < 2) return { page, groupId: null };
  const box = unionBounds(members.map(boundsOf));
  const group: GroupElement = {
    id: newId("el"),
    type: "group",
    name: "Group",
    x: round(box.x),
    y: round(box.y),
    width: round(box.width),
    height: round(box.height),
    rotation: 0,
    opacity: 1,
    children: members.map((m) => ({ ...m, x: round(m.x - box.x), y: round(m.y - box.y), locked: false })),
  };
  // The group takes the place of its top-most member.
  let lastIndex = -1;
  page.elements.forEach((e, i) => {
    if (set.has(e.id)) lastIndex = i;
  });
  const elements: DesignElement[] = [];
  page.elements.forEach((e, i) => {
    if (i === lastIndex) elements.push(group);
    else if (!set.has(e.id)) elements.push(e);
  });
  return { page: { ...page, elements }, groupId: group.id };
}

export function ungroupElements(page: DesignPage, ids: readonly string[]): { page: DesignPage; childIds: string[] } {
  const set = new Set(ids);
  const childIds: string[] = [];
  const elements: DesignElement[] = [];
  for (const e of page.elements) {
    if (!set.has(e.id) || e.type !== "group") {
      elements.push(e);
      continue;
    }
    for (const c of e.children) {
      const p = rotatePoint(c.x, c.y, e.rotation);
      const child = { ...c, x: round(e.x + p.x), y: round(e.y + p.y), rotation: round(c.rotation + e.rotation), opacity: round(c.opacity * e.opacity) } as DesignElement;
      childIds.push(child.id);
      elements.push(child);
    }
  }
  return childIds.length ? { page: { ...page, elements }, childIds } : { page, childIds };
}

export type AlignMode = "left" | "center" | "right" | "top" | "middle" | "bottom";

/** One element aligns to the page; several align to the box around the selection. */
export function alignElements(page: DesignPage, ids: readonly string[], mode: AlignMode): DesignPage {
  const members = getElements(page, ids).filter((e) => !e.locked);
  if (members.length === 0) return page;
  const frame: Box = members.length === 1 ? { x: 0, y: 0, width: page.width, height: page.height } : unionBounds(members.map(boundsOf));
  return updateElements(
    page,
    members.map((m) => m.id),
    (el) => {
      const b = boundsOf(el);
      let dx = 0;
      let dy = 0;
      if (mode === "left") dx = frame.x - b.x;
      else if (mode === "center") dx = frame.x + frame.width / 2 - (b.x + b.width / 2);
      else if (mode === "right") dx = frame.x + frame.width - (b.x + b.width);
      else if (mode === "top") dy = frame.y - b.y;
      else if (mode === "middle") dy = frame.y + frame.height / 2 - (b.y + b.height / 2);
      else dy = frame.y + frame.height - (b.y + b.height);
      return dx === 0 && dy === 0 ? el : { ...el, x: round(el.x + dx), y: round(el.y + dy) };
    },
  );
}

export function moveElements(page: DesignPage, ids: readonly string[], dx: number, dy: number): DesignPage {
  if (dx === 0 && dy === 0) return page;
  return updateElements(page, ids, (el) => (el.locked ? el : { ...el, x: round(el.x + dx), y: round(el.y + dy) }));
}

/* ---------- pages in a document ---------- */

export function updatePage(doc: DesignDoc, pageId: string, fn: (p: DesignPage) => DesignPage): DesignDoc {
  let changed = false;
  const pages = doc.pages.map((p) => {
    if (p.id !== pageId) return p;
    const next = fn(p);
    if (next !== p) changed = true;
    return next;
  });
  return changed ? { ...doc, pages } : doc;
}

export function insertPage(doc: DesignDoc, page: DesignPage, afterId?: string): DesignDoc {
  const i = afterId ? doc.pages.findIndex((p) => p.id === afterId) : -1;
  const pages = [...doc.pages];
  pages.splice(i < 0 ? pages.length : i + 1, 0, page);
  return { ...doc, pages };
}

export function duplicatePage(doc: DesignDoc, pageId: string): { doc: DesignDoc; newId: string | null } {
  const src = doc.pages.find((p) => p.id === pageId);
  if (!src) return { doc, newId: null };
  const copy: DesignPage = { ...src, id: newId("pg"), name: `${src.name} copy`, elements: src.elements.map((e) => cloneElement(e)) };
  return { doc: insertPage(doc, copy, pageId), newId: copy.id };
}

/** A document always keeps at least one page. */
export function removePage(doc: DesignDoc, pageId: string): DesignDoc {
  if (doc.pages.length <= 1) return doc;
  const pages = doc.pages.filter((p) => p.id !== pageId);
  return pages.length === doc.pages.length ? doc : { ...doc, pages };
}

export function movePage(doc: DesignDoc, pageId: string, dir: -1 | 1): DesignDoc {
  const i = doc.pages.findIndex((p) => p.id === pageId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= doc.pages.length) return doc;
  const pages = [...doc.pages];
  const a = pages[i];
  const b = pages[j];
  if (!a || !b) return doc;
  pages[i] = b;
  pages[j] = a;
  return { ...doc, pages };
}

/* ---------- bound text ---------- */

/** Every element on the page, including the ones inside groups. */
export function flattenElements(els: readonly DesignElement[]): DesignElement[] {
  return els.flatMap((e) => (e.type === "group" ? [e, ...flattenElements(e.children)] : [e]));
}

export function boundTexts(doc: DesignDoc, binding: Binding): TextElement[] {
  return doc.pages.flatMap((p) => flattenElements(p.elements)).filter((e): e is TextElement => e.type === "text" && e.binding === binding);
}

function mapElements(els: DesignElement[], fn: (el: DesignElement) => DesignElement): DesignElement[] {
  let changed = false;
  const out = els.map((e) => {
    let next = fn(e);
    if (next.type === "group") {
      const kids = mapElements(next.children, fn);
      if (kids !== next.children) next = { ...next, children: kids };
    }
    if (next !== e) changed = true;
    return next;
  });
  return changed ? out : els;
}

/** Fills every bound text element from the given values. A missing value leaves the element as it is. */
export function applyBindings(doc: DesignDoc, values: Partial<Record<Binding, string | null>>): DesignDoc {
  let changed = false;
  const pages = doc.pages.map((p) => {
    const elements = mapElements(p.elements, (e) => {
      if (e.type !== "text" || !e.binding) return e;
      const v = values[e.binding];
      return typeof v === "string" && v.length > 0 && v !== e.text ? { ...e, text: v } : e;
    });
    if (elements === p.elements) return p;
    changed = true;
    return { ...p, elements };
  });
  return changed ? { ...doc, pages } : doc;
}

/** Ids of uploaded images a document uses, so storage can keep them. */
export function usedAssetIds(doc: DesignDoc): string[] {
  const ids = new Set<string>();
  for (const e of doc.pages.flatMap((p) => flattenElements(p.elements))) if (e.type === "image") ids.add(e.assetId);
  return [...ids];
}
