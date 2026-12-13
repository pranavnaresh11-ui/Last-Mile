"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DataModeBadge } from "@/components/common/DataModeBadge";
import { COPY } from "@/contracts";
import { cn } from "cn";

export const NAV = [
  { href: "/", label: "Overview" },
  { href: "/tutorial", label: "Tutorial" },
  { href: "/alerts", label: "Alerts" },
  { href: "/prepare", label: "Prepare" },
  { href: "/check", label: "Check" },
  { href: "/honesty", label: "Honesty" },
  { href: "/coverage", label: "Coverage" },
  { href: "/scoreboard", label: "Scoreboard" },
  { href: "/report", label: "Report" },
  { href: "/planned", label: "Planned" },
] as const;

function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function TopBar() {
  const pathname = usePathname() ?? "/";
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <Link href="/" className="inline-flex items-center gap-2 text-lg font-semibold tracking-tight">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="" width={24} height={24} aria-hidden className="size-6 rounded" />
          {COPY.productName}
        </Link>
        <nav aria-label="Main" className="order-3 w-full overflow-x-auto [mask-image:linear-gradient(to_right,black_85%,transparent)] sm:order-none sm:w-auto sm:[mask-image:none]">
          <ul className="flex gap-1">
            {NAV.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "block rounded-md px-3 py-1.5 text-sm whitespace-nowrap text-muted-foreground hover:bg-muted hover:text-foreground",
                      active && "bg-muted font-medium text-foreground",
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="ml-auto">
          <DataModeBadge />
        </div>
      </div>
    </header>
  );
}
