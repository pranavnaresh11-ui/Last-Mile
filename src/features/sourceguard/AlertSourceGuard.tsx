"use client";

import type { AlertDetail } from "@/contracts";
import { defaultShortText, fullWarningText } from "./logic";
import type { SourceGuardData } from "./loadSourceGuard";
import { SourceGuardPanel } from "./SourceGuardPanel";

/** SourceGuard for one alert: short text = the NWS phone text or the filled FCC English template; full = the alert. */
export function AlertSourceGuard({ alert, data, idPrefix }: { alert: AlertDetail; data: SourceGuardData; idPrefix?: string }) {
  const short = defaultShortText(alert, data.enTemplates);
  const full = fullWarningText(alert.sourceText);
  return (
    <SourceGuardPanel
      key={`${alert.id}|${alert.version}`}
      defaultShort={short.text}
      shortOrigin={short.origin}
      defaultFull={full || null}
      instructions={alert.sourceText.instruction}
      areaDesc={alert.areaDesc}
      terms={data.terms}
      idPrefix={idPrefix}
    />
  );
}
