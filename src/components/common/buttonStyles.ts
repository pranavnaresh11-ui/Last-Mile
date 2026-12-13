/** Shared button looks for plain <button>/<Link> elements outside the shadcn Button. One place to change them. */
export const BUTTON = {
  primary:
    "inline-flex h-9 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/85 disabled:opacity-60",
  secondary: "inline-flex h-8 items-center gap-2 rounded-md border border-border px-3 text-sm hover:bg-accent disabled:opacity-50",
  secondaryLarge: "inline-flex h-9 items-center gap-2 rounded-md border border-border px-3 text-sm hover:bg-accent disabled:opacity-50",
} as const;
