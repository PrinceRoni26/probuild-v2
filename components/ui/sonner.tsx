"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: (
          <CircleCheckIcon className="size-4 text-success" />
        ),
        info: (
          <InfoIcon className="size-4 text-primary" />
        ),
        warning: (
          <TriangleAlertIcon className="size-4 text-primary" />
        ),
        error: (
          <OctagonXIcon className="size-4 text-danger" />
        ),
        loading: (
          <Loader2Icon className="size-4 animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        // White card, dark text, one colored edge + icon per type: readable on every
        // background (AA contrast), no colored fills (D-042).
        classNames: {
          toast: "cn-toast !bg-card !text-foreground !border !border-border !shadow-lg !border-l-4 !border-l-primary",
          title: "!text-sm !font-semibold !text-foreground",
          description: "!text-sm !text-muted-foreground !opacity-100",
          actionButton: "!h-8 !rounded-md !bg-primary !px-3 !text-xs !font-semibold !text-primary-foreground",
          cancelButton: "!h-8 !rounded-md !bg-muted !px-3 !text-xs !text-foreground",
          closeButton: "!bg-card !text-foreground !border-border",
          success: "!border-l-success",
          info: "!border-l-primary",
          warning: "!border-l-primary",
          error: "!border-l-danger",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
