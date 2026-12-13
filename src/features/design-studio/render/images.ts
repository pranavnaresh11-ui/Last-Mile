"use client";

import { useEffect, useState } from "react";

/** Decoded images by source, shared by the editor, the thumbnails and the exporter. */
const cache = new Map<string, HTMLImageElement>();
const pending = new Map<string, Promise<HTMLImageElement>>();

export function loadImage(src: string): Promise<HTMLImageElement> {
  const hit = cache.get(src);
  if (hit) return Promise.resolve(hit);
  const waiting = pending.get(src);
  if (waiting) return waiting;
  const p = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      cache.set(src, img);
      pending.delete(src);
      resolve(img);
    };
    img.onerror = () => {
      pending.delete(src);
      reject(new Error("The image could not be decoded."));
    };
    img.src = src;
  });
  pending.set(src, p);
  return p;
}

export function cachedImage(src: string | undefined): HTMLImageElement | null {
  return src ? (cache.get(src) ?? null) : null;
}

export async function preloadImages(sources: string[]): Promise<void> {
  await Promise.allSettled(sources.map(loadImage));
}

/** The decoded image for a source, or null while it loads (or if it cannot be decoded). */
export function useImage(src: string | undefined): HTMLImageElement | null {
  const [, bump] = useState(0);
  useEffect(() => {
    if (!src || cache.has(src)) return;
    let alive = true;
    loadImage(src).then(
      () => alive && bump((n) => n + 1),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [src]);
  return cachedImage(src);
}

/** Reads an image file, scaled down so its longest side is at most `maxSide` pixels. */
export async function fileToAssetImage(file: File, maxSide = 2400): Promise<{ src: string; width: number; height: number }> {
  const raw = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("The file could not be read."));
    r.readAsDataURL(file);
  });
  const img = await loadImage(raw);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) throw new Error("The image has no size.");
  const scale = Math.min(1, maxSide / Math.max(w, h));
  if (scale === 1 && raw.length < 3_000_000) return { src: raw, width: w, height: h };
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return { src: raw, width: w, height: h };
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const keepAlpha = file.type === "image/png" || file.type === "image/webp" || file.type === "image/svg+xml" || file.type === "image/gif";
  const src = keepAlpha ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.9);
  return { src, width: canvas.width, height: canvas.height };
}
