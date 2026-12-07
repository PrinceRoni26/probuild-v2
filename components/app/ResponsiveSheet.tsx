"use client";

import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/**
 * Bottom sheet on phones, centered dialog from 640px. Header and footer stay put while
 * the body scrolls; the footer respects the phone's safe area. Close (X) is top-right.
 */
export function ResponsiveSheet({
  title, description, footer, children, onClose, dismissible = true, size = "md",
}: {
  title: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  onClose: () => void;
  /** False while saving, so a stray tap cannot close it mid-request. */
  dismissible?: boolean;
  size?: "sm" | "md";
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && dismissible && onClose()}>
      <DialogContent
        showCloseButton={dismissible}
        className={[
          // overflow-clip, not hidden: a hidden box can still be scrolled by focusing a field
          // near the bottom, which slid the footer up and left a blank band under it.
          "flex max-h-[92dvh] flex-col gap-0 overflow-clip p-0",
          size === "sm" ? "sm:max-w-md" : "sm:max-w-lg",
          // Phone: full-width sheet anchored to the bottom.
          "max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-w-full max-sm:translate-x-0 max-sm:translate-y-0",
          "max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:data-open:slide-in-from-bottom-8 max-sm:data-open:zoom-in-100",
        ].join(" ")}
      >
        <header className="shrink-0 border-b px-5 pt-3 pb-3 pr-12">
          <span aria-hidden className="mx-auto mb-2 block h-1 w-10 rounded-full bg-border sm:hidden" />
          <DialogTitle className="font-heading text-lg font-semibold text-brand-deep">{title}</DialogTitle>
          {description ? <DialogDescription className="mt-0.5">{description}</DialogDescription> : null}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer ? (
          <footer
            className={[
              "shrink-0 border-t bg-popover px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]",
              // Phones: a row of buttons stacks full-width (main action on top), so a long
              // label like "Save PO and payment of ₱26,500.00" never pushes the sheet wider.
              "max-sm:[&>.flex]:flex-col-reverse max-sm:[&>.flex]:items-stretch max-sm:[&>.flex>*]:w-full",
            ].join(" ")}
          >
            {footer}
          </footer>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
