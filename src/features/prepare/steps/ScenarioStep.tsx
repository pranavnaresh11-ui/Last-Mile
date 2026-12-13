"use client";

import { ArrowRight, CloudLightning, CloudRainWind, MapPinned, Save, Siren, Tornado, Trash2, Waves, WavesArrowUp, Wind, type LucideIcon } from "lucide-react";
import { useId } from "react";
import { Field, fieldAria } from "@/components/form/Field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "cn";
import { HAZARDS, PRESET_AREAS, type HazardKey, type PresetArea } from "../config";
import { formatEt, hasPlaceholders } from "../logic";
import type { SavedScenario } from "../scenarios";
import { StepSection } from "./parts";

const HAZARD_ICON: Record<HazardKey, LucideIcon> = {
  flash_flood_warning: Waves,
  flash_flood_emergency: Siren,
  tornado_warning: Tornado,
  severe_thunderstorm: CloudLightning,
  hurricane: CloudRainWind,
  storm_surge: WavesArrowUp,
  extreme_wind: Wind,
};

export interface ScenarioFields {
  name: string;
  hazard: HazardKey;
  areaName: string;
  until: string;
}

export function ScenarioStep({
  fields,
  onChange,
  corners,
  closed,
  activePresetId,
  onPreset,
  source,
  availableHazards,
  saved,
  canSave,
  onSave,
  onLoad,
  onDelete,
  onNext,
}: {
  fields: ScenarioFields;
  onChange: (patch: Partial<ScenarioFields>) => void;
  corners: number;
  closed: boolean;
  activePresetId: string | null;
  onPreset: (p: PresetArea) => void;
  /** The English sample warning built from the FCC template and the fields above. */
  source: string;
  /** Hazards whose English FCC template was found on the server. */
  availableHazards: ReadonlySet<string>;
  saved: SavedScenario[];
  canSave: boolean;
  onSave: () => void;
  onLoad: (s: SavedScenario) => void;
  onDelete: (id: string) => void;
  onNext: () => void;
}) {
  const uid = useId();
  const nameError = fields.name.trim() ? null : "Give the scenario a name.";
  return (
    <div className="space-y-6">
      <StepSection title="Area" description="A hypothetical shape for practice. It is never a real warning polygon.">
        <p className="text-[0.8125rem] leading-5 text-steel">
          Click the map to place corners, then close the shape. Or start from a sample area:
        </p>
        <ul className="divide-y divide-hairline overflow-hidden rounded-lg border border-hairline">
          {PRESET_AREAS.map((p) => {
            const active = closed && activePresetId === p.id;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onPreset(p)}
                  aria-pressed={active}
                  aria-label={`Use a sample area: ${p.name}`}
                  className={cn("flex w-full items-center gap-3 px-3 py-2 text-left outline-offset-[-2px] hover:bg-well/70", active && "bg-well")}
                >
                  <MapPinned aria-hidden className={cn("size-4 shrink-0", active ? "text-signal" : "text-steel")} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[0.8125rem] font-medium text-ink">{p.name}</span>
                    <span className="block text-xs text-steel">{p.hint}</span>
                  </span>
                  <span className="mono shrink-0 text-[0.6875rem] text-steel">{p.vertices.length} corners</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="text-xs leading-4 text-steel">
          Census data in this build covers New York State at tract level. Elsewhere the estimate falls back to whole counties, or is not available.
        </p>
      </StepSection>

      <StepSection title="Scenario">
        <Field id={`${uid}-name`} label="Scenario name" error={nameError}>
          <Input id={`${uid}-name`} value={fields.name} maxLength={80} onChange={(e) => onChange({ name: e.target.value })} {...fieldAria(`${uid}-name`, nameError)} />
        </Field>
        <fieldset className="space-y-1.5">
          <legend className="text-xs font-medium text-ink">Hazard</legend>
          <div className="grid grid-cols-2 gap-1.5">
            {HAZARDS.map((h) => {
              const Icon = HAZARD_ICON[h.key];
              const active = fields.hazard === h.key;
              const available = availableHazards.has(h.key);
              return (
                <label
                  key={h.key}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-[0.8125rem] has-focus-visible:outline-2 has-focus-visible:outline-signal",
                    active ? "border-signal/60 bg-signal/10 text-ink" : "border-hairline text-steel hover:bg-well/70 hover:text-ink",
                    !available && "cursor-not-allowed opacity-50 hover:bg-transparent",
                  )}
                >
                  <input type="radio" name={`${uid}-hazard`} className="sr-only" checked={active} disabled={!available} onChange={() => onChange({ hazard: h.key })} />
                  <Icon aria-hidden className={cn("size-4 shrink-0", active ? "text-signal" : "text-steel")} />
                  <span className="min-w-0 leading-4">{h.label}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <Field id={`${uid}-area`} label="Area name" hint="Fills the place in the sample warning.">
            <Input id={`${uid}-area`} value={fields.areaName} maxLength={80} onChange={(e) => onChange({ areaName: e.target.value })} {...fieldAria(`${uid}-area`, null, true)} />
          </Field>
          <Field id={`${uid}-until`} label="In effect until" hint="Free text, for example 9:00 PM.">
            <Input id={`${uid}-until`} value={fields.until} maxLength={40} onChange={(e) => onChange({ until: e.target.value })} {...fieldAria(`${uid}-until`, null, true)} />
          </Field>
        </div>
      </StepSection>

      <StepSection title="Sample warning (English)" description="Official FCC template wording with this scenario's details. The sender is EXERCISE, the drill convention.">
        {source ? (
          <figure aria-label="Sample warning text" className="rounded-lg border border-dashed border-steel/50 bg-well/60 p-3">
            <p className="mb-1.5 flex items-center gap-2">
              <span className="rounded-[4px] border border-hazard/45 bg-hazard/10 px-1 text-[0.5625rem] leading-4 font-semibold tracking-[0.06em] text-hazard">SIMULATED</span>
              <span className="text-[0.6875rem] text-steel">Not a National Weather Service message</span>
            </p>
            <p className="text-[0.8125rem] leading-5 whitespace-pre-wrap text-ink">{source}</p>
          </figure>
        ) : (
          <p className="rounded-lg border border-hairline bg-well/60 p-3 text-[0.8125rem] text-steel">The FCC template for this hazard could not be loaded, so no sample warning is shown.</p>
        )}
        {hasPlaceholders(source) ? <p className="text-xs leading-4 text-hazard">Bracketed parts are still placeholders. Fill in the area name and the time above.</p> : null}
      </StepSection>

      <StepSection
        title="Saved scenarios"
        description="Kept in this browser only. There are no accounts and nothing is stored on the server."
        actions={
          <Button size="sm" variant="outline" onClick={onSave} disabled={!canSave}>
            <Save aria-hidden />
            Save scenario
          </Button>
        }
      >
        {!canSave ? <p className="text-xs leading-4 text-steel">Close a shape and name the scenario to save it.</p> : null}
        {saved.length === 0 ? (
          <p className="text-[0.8125rem] text-steel">No saved scenarios yet.</p>
        ) : (
          <ul aria-label="Saved scenarios" className="divide-y divide-hairline overflow-hidden rounded-lg border border-hairline">
            {saved.map((s) => (
              <li key={s.id} className="flex items-center gap-2 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.8125rem] font-medium text-ink">{s.name}</p>
                  <p className="truncate text-xs text-steel">
                    {HAZARDS.find((h) => h.key === s.hazard)?.short ?? s.hazard} · {s.areaName || "no area name"} · <span className="mono text-[0.6875rem]">{formatEt(s.savedAt)}</span>
                  </p>
                </div>
                <Button size="xs" variant="outline" onClick={() => onLoad(s)} aria-label={`Open scenario ${s.name}`}>
                  Open
                </Button>
                <Button size="icon-xs" variant="ghost" onClick={() => onDelete(s.id)} aria-label={`Delete scenario ${s.name}`}>
                  <Trash2 aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </StepSection>

      <div className="flex items-center justify-between gap-3 border-t border-hairline pt-4">
        <p className="text-xs text-steel" aria-live="polite">
          {closed ? `Area closed with ${corners} corners.` : corners === 0 ? "No area yet." : `${corners} ${corners === 1 ? "corner" : "corners"} placed. Close the shape to continue.`}
        </p>
        <Button size="sm" onClick={onNext} disabled={!closed}>
          Estimate impact
          <ArrowRight aria-hidden />
        </Button>
      </div>
    </div>
  );
}
