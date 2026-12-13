"use client";

import Link from "next/link";
import { Bell, Database, Languages, MonitorCog, Palette, PlugZap, ShieldCheck, UserRound, type LucideIcon } from "lucide-react";
import { PageBody, PageHeader } from "@/components/common/Page";
import { routes } from "@/lib/routes";
import { cn } from "cn";
import { SETTINGS_GROUPS, SETTINGS_SECTIONS, type SettingsSection, type SettingsServerData } from "./logic";
import { AppearanceSection, LanguagesSection, NotificationsSection, ProfileSection, SecuritySection } from "./PersonalSections";
import { PreferencesEffect } from "./PreferencesEffect";
import { ApplicationSection, DataSourcesSection, ServicesSection } from "./SystemSections";

const ICON: Record<SettingsSection, LucideIcon> = {
  profile: UserRound,
  notifications: Bell,
  appearance: Palette,
  languages: Languages,
  security: ShieldCheck,
  services: PlugZap,
  data: Database,
  application: MonitorCog,
};

/**
 * SCREEN 9: Settings. Preferences live in this browser; the System sections show the real state of the
 * server (model ids, whether a key is configured, feed status, data vintage) and say plainly what is not built.
 */
export function SettingsView({ section, server }: { section: SettingsSection; server: SettingsServerData }) {
  const current = SETTINGS_SECTIONS.find((s) => s.id === section) ?? SETTINGS_SECTIONS[0];
  return (
    <>
      <PreferencesEffect />
      <PageHeader title="Settings" description="Your preferences in this browser, and the real status of the models, feeds and data behind the app. Anything not built or not configured says so." />
      <PageBody className="grid items-start gap-x-10 gap-y-5 lg:grid-cols-[13.5rem_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 lg:sticky lg:top-5 lg:mx-0 lg:block lg:space-y-5 lg:overflow-visible lg:px-0 lg:pb-0">
          {SETTINGS_GROUPS.map((group) => (
            <div key={group} className="flex shrink-0 gap-1 lg:block lg:space-y-0.5">
              <p className="eyebrow hidden px-2 pb-1.5 lg:block">{group}</p>
              {SETTINGS_SECTIONS.filter((s) => s.group === group).map((s) => {
                const Icon = ICON[s.id];
                const active = s.id === section;
                return (
                  <Link
                    key={s.id}
                    href={routes.settings({ section: s.id === "profile" ? undefined : s.id })}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-8 shrink-0 items-center gap-2 rounded-md px-2 text-[0.8125rem] whitespace-nowrap outline-offset-0",
                      active ? "bg-well font-medium text-ink" : "text-steel hover:bg-well/60 hover:text-ink",
                    )}
                  >
                    <Icon aria-hidden className={cn("size-3.5 shrink-0", active ? "text-signal" : "text-steel")} />
                    {s.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <section aria-labelledby="settings-section" className="min-w-0 max-w-3xl">
          <header className="border-b border-hairline pb-3">
            <h2 id="settings-section" className="text-[0.9375rem] leading-6 font-semibold text-ink">
              {current.label}
            </h2>
            <p className="text-[0.8125rem] leading-5 text-steel">{current.description}</p>
          </header>
          {section === "profile" ? <ProfileSection /> : null}
          {section === "notifications" ? <NotificationsSection /> : null}
          {section === "appearance" ? <AppearanceSection /> : null}
          {section === "languages" ? <LanguagesSection /> : null}
          {section === "security" ? <SecuritySection /> : null}
          {section === "services" ? <ServicesSection /> : null}
          {section === "data" ? <DataSourcesSection server={server} /> : null}
          {section === "application" ? <ApplicationSection server={server} /> : null}
        </section>
      </PageBody>
    </>
  );
}
