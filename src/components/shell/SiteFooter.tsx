import Link from "next/link";
import { COPY } from "@/contracts";

/** Secondary pages, linked here to keep the top bar short. */
const MORE_NAV = [
  { href: "/coverage", label: "Coverage" },
  { href: "/scoreboard", label: "Scoreboard" },
  { href: "/report", label: "After-action report" },
  { href: "/memory", label: "Translation memory" },
  { href: "/review", label: "Multi-agency review" },
] as const;

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border">
      <div className="mx-auto max-w-7xl space-y-2 px-4 py-6 text-sm text-muted-foreground">
        <nav aria-label="More pages">
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {MORE_NAV.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="hover:text-foreground hover:underline">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p className="font-medium text-foreground">{COPY.neverSends}</p>
        <p>Built during the Blind Spot Hackathon, Dec 12 to 13, 2026. United States alerts only.</p>
      </div>
    </footer>
  );
}
