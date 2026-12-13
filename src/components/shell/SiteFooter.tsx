import { COPY } from "@/contracts";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border">
      <div className="mx-auto max-w-7xl space-y-1 px-4 py-6 text-sm text-muted-foreground">
        <p className="font-medium text-foreground">{COPY.neverSends}</p>
        <p>Built during the Blind Spot Hackathon, Dec 12 to 13, 2026. United States alerts only.</p>
      </div>
    </footer>
  );
}
