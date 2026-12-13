import { cn } from "cn"

/** A keyboard key hint, in Geist Mono. */
function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        "mono inline-flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-[4px] border border-hairline bg-well px-1 text-[0.6875rem] leading-none font-medium text-steel",
        className
      )}
      {...props}
    />
  )
}

export { Kbd }
