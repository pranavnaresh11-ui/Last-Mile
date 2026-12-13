"use client";

import Link from "next/link";
import { ChevronDown, FlaskConical, History, Plus, Siren } from "lucide-react";
import { DemoBadge } from "@/components/common/DemoBadge";
import { buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuLinkItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { routes } from "@/lib/routes";
import { cn } from "cn";

/** Quick-create: three real ways to start an incident. Each item opens a working screen. */
export function NewIncidentMenu({ incidentId }: { incidentId: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(buttonVariants({ size: "default" }), "gap-1.5 pr-2 pl-2.5")}>
        <Plus aria-hidden strokeWidth={2.25} />
        New incident
        <ChevronDown aria-hidden className="size-3.5 opacity-80" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Start an incident from</DropdownMenuLabel>
          <DropdownMenuLinkItem render={<Link href={routes.incidents({ mode: "live" })} />} className="items-start gap-2 py-1.5">
            <Siren aria-hidden className="mt-0.5 text-steel" />
            <span>
              <span className="block text-ink">A live warning</span>
              <span className="block text-xs text-steel">Pick an active National Weather Service alert</span>
            </span>
          </DropdownMenuLinkItem>
          <DropdownMenuLinkItem render={<Link href={routes.incident(incidentId, { mode: "demo" })} />} className="items-start gap-2 py-1.5">
            <History aria-hidden className="mt-0.5 text-steel" />
            <span>
              <span className="flex items-center gap-2 text-ink">
                The Hurricane Ida replay <DemoBadge size="xs" />
              </span>
              <span className="block text-xs text-steel">A real archived warning, shown as a historical replay</span>
            </span>
          </DropdownMenuLinkItem>
          <DropdownMenuLinkItem render={<Link href={routes.prepare()} />} className="items-start gap-2 py-1.5">
            <FlaskConical aria-hidden className="mt-0.5 text-steel" />
            <span>
              <span className="block text-ink">A simulated area</span>
              <span className="block text-xs text-steel">Draw an area in Preparedness and see who lives there</span>
            </span>
          </DropdownMenuLinkItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
