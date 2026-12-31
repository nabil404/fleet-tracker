import * as React from "react"
import { cn } from "cn"
import { ChevronDownIcon } from "lucide-react"

function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <div
      className="relative w-full has-[select:disabled]:opacity-40"
      data-slot="native-select-wrapper"
    >
      <select
        data-slot="native-select"
        className={cn(
          "h-(--control-height) w-full min-w-0 cursor-pointer appearance-none truncate rounded-md border border-input bg-secondary px-3 pr-9 text-base tracking-[0.01em] outline-offset-2 outline-ring focus-visible:outline-2 disabled:pointer-events-none aria-invalid:border-destructive wide:text-[15px]",
          className
        )}
        {...props}
      />
      <ChevronDownIcon
        className="pointer-events-none absolute top-1/2 right-3 size-4.5 -translate-y-1/2 text-muted-foreground"
        strokeWidth={1.75}
        aria-hidden="true"
        data-slot="native-select-icon"
      />
    </div>
  )
}

function NativeSelectOption({
  className,
  ...props
}: React.ComponentProps<"option">) {
  return (
    <option
      data-slot="native-select-option"
      className={cn("bg-secondary text-foreground", className)}
      {...props}
    />
  )
}

export { NativeSelect, NativeSelectOption }
