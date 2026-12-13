import { CircleX, FlaskConical, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import { useId } from "react";
import { cn } from "cn";

/** A titled group inside the inspector: small heading, optional one-line description and actions, then content. */
export function StepSection({ title, description, actions, children, className }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("space-y-3", className)}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h2 id={id} className="text-[0.8125rem] leading-5 font-semibold text-ink">
            {title}
          </h2>
          {description ? <p className="text-xs leading-4 text-steel">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

/** The SIMULATED tag: Hazard Amber, like UNOFFICIAL DRAFT, with the word always visible. */
export function SimulatedTag({ className, children = "SIMULATED" }: { className?: string; children?: React.ReactNode }) {
  return (
    <span className={cn("inline-flex h-[1.125rem] shrink-0 items-center gap-1 rounded-[4px] border border-dashed border-steel/70 bg-well px-1.5 text-[0.6875rem] font-semibold tracking-[0.06em] whitespace-nowrap text-ink uppercase", className)}>
      <FlaskConical aria-hidden className="size-2.5 text-steel" />
      {children}
    </span>
  );
}

const CALLOUT: Record<"info" | "warn" | "fail", { Icon: LucideIcon; box: string; icon: string }> = {
  info: { Icon: Info, box: "border-hairline bg-well/60", icon: "text-steel" },
  warn: { Icon: TriangleAlert, box: "border-hazard/40 bg-hazard/[0.07]", icon: "text-hazard" },
  fail: { Icon: CircleX, box: "border-crimson/45 bg-glow", icon: "text-crimson" },
};

/** A short framed note with an icon and a title in words (never color alone). */
export function Callout({ tone = "info", title, children, className, ...props }: { tone?: "info" | "warn" | "fail"; title?: React.ReactNode; children?: React.ReactNode; className?: string } & Omit<React.ComponentProps<"div">, "title">) {
  const { Icon, box, icon } = CALLOUT[tone];
  return (
    <div className={cn("flex gap-2.5 rounded-lg border px-3 py-2.5 text-[0.8125rem] leading-5", box, className)} {...props}>
      <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", icon)} />
      <div className="min-w-0 space-y-1 text-steel">
        {title ? <p className="font-medium text-ink">{title}</p> : null}
        {children}
      </div>
    </div>
  );
}
