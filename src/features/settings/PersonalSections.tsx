"use client";

import Link from "next/link";
import { RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import type { Format } from "@/contracts";
import { Avatar } from "@/components/common/Avatar";
import { DemoBadge } from "@/components/common/DemoBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { LoadingRows } from "@/components/common/LoadingRows";
import { SegmentedControl } from "@/components/common/SegmentedControl";
import { StatusBadge } from "@/components/common/StatusBadge";
import { NativeSelect } from "@/components/form/NativeSelect";
import { Button } from "@/components/ui/button";
import { DEMO_CURRENT_USER_ID, demoMember, demoOrg, demoRole, type DemoNotificationKind } from "@/demo";
import { useLanguages } from "@/hooks/api";
import { routes } from "@/lib/routes";
import { usePreferencesStore, type MotionPreference, type TextSize } from "@/stores/preferences";
import { useShellStore } from "@/stores/shell";
import { FORMAT_LABEL } from "@/features/organization/logic";
import { LOCAL_KEYS, formatBytes, languageCoverage, localDataRows } from "./logic";
import { SettingRow, SettingsGroup, UnavailableRow } from "./parts";

const NOTIFICATION_KINDS: { kind: DemoNotificationKind; label: string; description: string }[] = [
  { kind: "review_requested", label: "Review requests", description: "Sample team requests asking for a human language check." },
  { kind: "warning_update", label: "Warning updates", description: "Sample team notes about updated or expiring warnings." },
  { kind: "mention", label: "Mentions", description: "Sample notes addressed to your demo profile." },
];

const FORMATS: Format[] = ["wea360", "wea90", "sms", "radio", "flyer"];

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-fast focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${
        checked ? "border-signal bg-signal" : "border-hairline bg-well"
      }`}
    >
      <span className={`inline-block size-3.5 rounded-full bg-ink transition-transform duration-fast ${checked ? "translate-x-4" : "translate-x-0.5"}`} />
    </button>
  );
}

export function ProfileSection() {
  const orgId = useShellStore((s) => s.orgId);
  const org = demoOrg(orgId);
  const me = demoMember(DEMO_CURRENT_USER_ID);
  const role = me ? demoRole(me.role) : null;

  return (
    <div>
      <SettingsGroup
        id="profile-demo"
        title="Demo profile"
        badge={<DemoBadge size="xs" />}
        description="This build has no user accounts or sign-in. The profile shown in the workspace is fictional sample data."
      >
        <div className="flex items-center gap-3.5 py-3.5">
          <Avatar initials={me?.initials ?? "?"} size="md" />
          <div className="min-w-0">
            <p className="text-[0.875rem] font-medium text-ink">{me?.name ?? "Sample operator"}</p>
            <p className="text-xs text-steel">
              {me?.title ?? "Operator"} · {role?.name ?? "Member"}
            </p>
            {me?.email ? <p className="mono mt-0.5 text-[0.6875rem] text-steel">{me.email} (non-deliverable example address)</p> : null}
          </div>
        </div>
        <SettingRow label="Active sample organization" description="Change organizations from the sidebar or Organization screen.">
          <span className="text-[0.8125rem] text-ink">{org.name}</span>
          <Link href={routes.organization()} className="text-xs text-signal hover:underline">
            Manage
          </Link>
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup id="profile-auth" title="Account management">
        <UnavailableRow name="Sign-in, profile editing, and passwordless SSO" reason="No authentication or user database is built in this release. Everything stays in this browser." />
      </SettingsGroup>
    </div>
  );
}

export function NotificationsSection() {
  const prefs = usePreferencesStore((s) => s.teamNotifications);
  const setTeamNotification = usePreferencesStore((s) => s.setTeamNotification);

  return (
    <div>
      <SettingsGroup
        id="notif-team"
        title="In-app team notifications"
        badge={<DemoBadge size="xs" />}
        description="Controls which sample team items appear in the notification center. Saved in this browser only."
      >
        {NOTIFICATION_KINDS.map((item) => (
          <SettingRow key={item.kind} label={item.label} description={item.description}>
            <Toggle checked={prefs[item.kind]} onChange={(next) => setTeamNotification(item.kind, next)} label={item.label} />
          </SettingRow>
        ))}
      </SettingsGroup>

      <SettingsGroup id="notif-system" title="System notices">
        <SettingRow
          label="Feed staleness, verification blocks, and alert updates"
          description="Operational warnings from the server cannot be muted."
        >
          <StatusBadge status="live">Always on</StatusBadge>
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup id="notif-external" title="External delivery">
        <UnavailableRow name="Email, SMS, and browser push notifications" reason="Last Mile does not transmit external notifications or alerts." />
      </SettingsGroup>
    </div>
  );
}

export function AppearanceSection() {
  const textSize = usePreferencesStore((s) => s.textSize);
  const motion = usePreferencesStore((s) => s.motion);
  const setTextSize = usePreferencesStore((s) => s.setTextSize);
  const setMotion = usePreferencesStore((s) => s.setMotion);

  return (
    <div>
      <SettingsGroup id="app-display" title="Readability and motion" description="Applied immediately across every screen and saved in this browser.">
        <SettingRow label="Text size" description="Increase root typography scale for high-stress or distance reading.">
          <SegmentedControl<TextSize>
            label="Text size"
            value={textSize}
            onChange={setTextSize}
            options={[
              { value: "default", label: "Default" },
              { value: "large", label: "Larger" },
            ]}
          />
        </SettingRow>
        <SettingRow label="Motion" description="Follow your operating system setting or turn off non-essential transitions.">
          <SegmentedControl<MotionPreference>
            label="Motion preference"
            value={motion}
            onChange={setMotion}
            options={[
              { value: "system", label: "System" },
              { value: "reduce", label: "Reduce motion" },
            ]}
          />
        </SettingRow>
        <SettingRow label="Color theme" description="Last Mile uses the dark emergency command palette (#09090B obsidian, #121215 slate) for legibility and low glare.">
          <span className="mono text-xs text-steel">Deep Obsidian (fixed)</span>
        </SettingRow>
      </SettingsGroup>
    </div>
  );
}

export function LanguagesSection() {
  const langsQ = useLanguages();
  const preferred = usePreferencesStore((s) => s.preferredLanguages);
  const togglePreferred = usePreferencesStore((s) => s.togglePreferredLanguage);
  const defaultFormat = usePreferencesStore((s) => s.defaultFormat);
  const setDefaultFormat = usePreferencesStore((s) => s.setDefaultFormat);

  return (
    <div>
      <SettingsGroup id="lang-format" title="Default format" description="Preselected when opening Translation & Verification or assigning a new review.">
        <SettingRow label="Starting alert format" htmlFor="default-format-select" description="Phone alerts allow up to 360 characters; some older network parts only carry 90. We test both.">
          <NativeSelect id="default-format-select" value={defaultFormat} onChange={(e) => setDefaultFormat(e.target.value as Format)} className="w-52">
            {FORMATS.map((f) => (
              <option key={f} value={f}>
                {FORMAT_LABEL[f]}
              </option>
            ))}
          </NativeSelect>
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup
        id="lang-priority"
        title="Pinned languages"
        description="Pinned languages appear first in pickers and command search. Sourcing counts below come live from /api/languages."
      >
        {langsQ.isPending ? (
          <LoadingRows rows={4} label="Loading languages" />
        ) : langsQ.isError ? (
          <div className="py-3">
            <ErrorState error={langsQ.error} title="Supported languages could not be loaded" />
          </div>
        ) : (langsQ.data?.languages.length ?? 0) === 0 ? (
          <EmptyState compact title="No languages configured on the server" />
        ) : (
          langsQ.data!.languages.map((l) => {
            const cov = languageCoverage(l);
            const active = preferred.includes(l.code);
            return (
              <SettingRow
                key={l.code}
                label={
                  <span className="inline-flex items-center gap-2">
                    <span>{l.name}</span>
                    <span lang={l.code} className="text-steel">
                      {l.nativeName}
                    </span>
                    <span className="mono text-[0.6875rem] text-steel">{l.code}</span>
                  </span>
                }
                description={`${cov.glossary} · ${cov.wordLists}`}
              >
                <Toggle checked={active} onChange={() => togglePreferred(l.code)} label={`Pin ${l.name}`} />
              </SettingRow>
            );
          })
        )}
      </SettingsGroup>
    </div>
  );
}

export function SecuritySection() {
  const resetPrefs = usePreferencesStore((s) => s.reset);
  const [cleared, setCleared] = useState(false);

  const rows = typeof window !== "undefined" ? localDataRows((k) => window.localStorage.getItem(k)) : [];

  const clearLocal = () => {
    if (typeof window === "undefined") return;
    for (const k of LOCAL_KEYS) window.localStorage.removeItem(k.key);
    resetPrefs();
    setCleared(true);
  };

  return (
    <div>
      <SettingsGroup id="sec-keys" title="Model keys and signing" description="Every AI call and export token signature runs on the server only.">
        <SettingRow label="API keys" description="Gemini, Groq, and Anthropic keys are read from server environment variables and never shipped to browser code.">
          <StatusBadge status="pass">Server-only</StatusBadge>
        </SettingRow>
        <SettingRow label="Export verification" description="The server re-checks the signed token, exact text hash, and live alert status before generating an export.">
          <StatusBadge status="pass">Server-enforced</StatusBadge>
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup id="sec-local" title="Data stored in this browser" description="Because there are no accounts, workspace preferences and sample edits stay in localStorage on this device.">
        {rows.map((r) => (
          <SettingRow key={r.key} label={<span className="mono text-xs">{r.key}</span>} description={r.holds}>
            <span className="mono text-xs text-steel">{r.bytes === null ? "Empty" : formatBytes(r.bytes)}</span>
          </SettingRow>
        ))}
        <SettingRow label="Clear local browser state" description="Resets preferences, sidebar state, and sample Organization changes on this device.">
          <Button variant="outline" size="sm" onClick={clearLocal}>
            {cleared ? <RotateCcw aria-hidden /> : <Trash2 aria-hidden />}
            {cleared ? "Cleared" : "Clear local data"}
          </Button>
        </SettingRow>
      </SettingsGroup>
    </div>
  );
}
