import { ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "cn";

export function SourceLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("inline-flex items-center gap-1 text-lm-accent underline underline-offset-2 hover:no-underline", className)}
    >
      {children}
      <ExternalLink aria-hidden className="size-3.5" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}
