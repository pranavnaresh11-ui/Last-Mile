import { cn } from "cn";

const SIZE = {
  xs: "size-5 text-[0.6875rem]",
  sm: "size-6 text-[0.6875rem]",
  md: "size-8 text-xs",
} as const;

/** Initials tile. Square for organizations, round for people. Decorative: always show the name next to it or pass a label. */
export function Avatar({
  initials,
  shape = "round",
  size = "sm",
  label,
  className,
}: {
  initials: string;
  shape?: "round" | "square";
  size?: keyof typeof SIZE;
  /** Accessible name when the avatar stands alone (collapsed sidebar, stacked avatars). */
  label?: string;
  className?: string;
}) {
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn(
        "inline-flex shrink-0 items-center justify-center border border-hairline bg-well font-semibold tracking-wide text-ink select-none",
        shape === "round" ? "rounded-full" : "rounded-md",
        SIZE[size],
        className,
      )}
    >
      {initials.slice(0, 2).toUpperCase()}
    </span>
  );
}

/** Overlapping avatars for "assigned team" cells. */
export function AvatarStack({ people, max = 4, size = "sm" }: { people: { id: string; initials: string; name: string }[]; max?: number; size?: keyof typeof SIZE }) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <span className="inline-flex items-center" role="group" aria-label={people.map((p) => p.name).join(", ")}>
      {shown.map((p, i) => (
        <Avatar key={p.id} initials={p.initials} size={size} className={cn("ring-1 ring-panel", i > 0 && "-ml-0.5")} />
      ))}
      {rest > 0 ? <span className="mono ml-1.5 text-[0.6875rem] text-steel">+{rest}</span> : null}
    </span>
  );
}
