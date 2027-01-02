import type { ComponentProps } from "react"
import { cn } from "cn"

/** A gray bar that holds the place of what is coming. Set its width, and a height if it is not text. */
function Skeleton({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      data-slot="skeleton"
      className={cn(
        "block h-3 max-w-full shrink-0 animate-skeleton rounded-md bg-skeleton motion-reduce:animate-none",
        className
      )}
      {...props}
    />
  )
}

export { Skeleton }
