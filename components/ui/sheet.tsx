"use client";

import * as React from "react";
import { Dialog as SheetPrimitive } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { cn } from "cn";
import { Button } from "./button";

type SheetSide = "right" | "left" | "top" | "bottom";

function Sheet(props: SheetPrimitive.Root.Props) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />;
}

const sideClasses: Record<SheetSide, string> = {
  right:
    "inset-y-0 end-0 h-[100dvh] w-[min(34rem,100vw)] border-s data-open:animate-[ui-sheet-right-in_200ms_ease-out] data-closed:animate-[ui-sheet-right-out_160ms_ease-in]",
  left:
    "inset-y-0 start-0 h-[100dvh] w-[min(34rem,100vw)] border-e data-open:animate-[ui-sheet-left-in_200ms_ease-out] data-closed:animate-[ui-sheet-left-out_160ms_ease-in]",
  top: "inset-x-0 top-0 max-h-[90dvh] w-full border-b data-open:animate-[ui-sheet-top-in_200ms_ease-out]",
  bottom: "inset-x-0 bottom-0 max-h-[90dvh] w-full border-t data-open:animate-[ui-sheet-bottom-in_200ms_ease-out]",
};

function SheetContent({
  className,
  side = "right",
  showCloseButton = true,
  closeLabel = "Close",
  children,
  ...props
}: SheetPrimitive.Popup.Props & {
  side?: SheetSide;
  showCloseButton?: boolean;
  closeLabel?: string;
}) {
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Backdrop
        data-slot="sheet-overlay"
        className="fixed inset-0 z-50 bg-scrim data-open:animate-[ui-sheet-overlay-in_180ms_ease-out] data-closed:animate-[ui-sheet-overlay-out_140ms_ease-in]"
      />
      <SheetPrimitive.Popup
        data-slot="sheet-content"
        data-side={side}
        className={cn(
          "fixed z-50 flex max-w-screen flex-col border-border bg-card text-foreground shadow-[0_18px_52px_var(--shadow-color)]",
          sideClasses[side],
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton ? (
          <SheetClose
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={closeLabel}
                className="absolute end-4 top-4 size-11 rounded-[6px] border border-input bg-card text-foreground hover:bg-background"
              />
            }
          >
            <X size={20} aria-hidden="true" className="size-5" />
            <span className="sr-only">{closeLabel}</span>
          </SheetClose>
        ) : null}
      </SheetPrimitive.Popup>
    </SheetPrimitive.Portal>
  );
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-1.5 p-4", className)}
      {...props}
    />
  );
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex flex-col gap-2 p-4", className)}
      {...props}
    />
  );
}

function SheetTitle({ className, ...props }: SheetPrimitive.Title.Props) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn("m-0 text-base font-semibold", className)}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: SheetPrimitive.Description.Props) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("m-0 text-[0.8125rem] text-muted-foreground", className)}
      {...props}
    />
  );
}

function SheetClose(props: SheetPrimitive.Close.Props) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

export {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
};
