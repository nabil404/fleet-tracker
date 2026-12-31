import { CircleAlertIcon, CircleCheckIcon, XIcon } from "lucide-react"
import { Toaster as Sonner } from "sonner"

function Toaster({ closeLabel }: { closeLabel: string }) {
  return (
    <Sonner
      position="bottom-center"
      closeButton
      visibleToasts={1}
      icons={{
        success: <CircleCheckIcon className="size-5.5 text-success-ink" strokeWidth={1.75} />,
        error: <CircleAlertIcon className="size-5.5 text-destructive" strokeWidth={1.75} />,
        close: <XIcon className="size-5" strokeWidth={1.75} />,
      }}
      toastOptions={{
        unstyled: true,
        closeButtonAriaLabel: closeLabel,
        classNames: {
          toast:
            "flex min-h-13 w-full items-center gap-3 rounded-lg border border-input bg-secondary py-2 pr-2 pl-4 text-foreground outline-ring focus-visible:outline-2",
          icon: "shrink-0",
          content: "min-w-0 flex-1",
          title: "body wrap-anywhere",
          actionButton:
            "body order-1 h-(--control-height) shrink-0 rounded-md px-3 font-medium text-(--link) outline-offset-2 outline-ring hover:bg-accent focus-visible:outline-2",
          closeButton:
            "order-2 grid size-(--control-height) shrink-0 place-items-center rounded-md outline-offset-2 outline-ring hover:bg-accent focus-visible:outline-2",
        },
      }}
    />
  )
}

export { Toaster }
