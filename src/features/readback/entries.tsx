"use client";

import dynamic from "next/dynamic";

/* These views read the URL #fragment and localStorage, which exist only in the browser. */
const loading = () => <div className="h-40 animate-pulse rounded-lg border border-border bg-card" aria-busy="true" />;

export const CoordinatorEntry = dynamic(() => import("./CoordinatorView"), { ssr: false, loading });
export const ReaderEntry = dynamic(() => import("./ReaderView"), { ssr: false, loading });
export const SheetEntry = dynamic(() => import("./SheetView"), { ssr: false, loading });
