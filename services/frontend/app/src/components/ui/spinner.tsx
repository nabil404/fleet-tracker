import { cn } from "cn"

/** A turning ring. It goes beside words that say what is happening. */
function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      data-slot="spinner"
      className={cn(
        "block size-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none",
        className
      )}
    />
  )
}

export { Spinner }
