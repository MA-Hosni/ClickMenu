"use client";

import * as React from "react";
import { X } from "lucide-react";
import { cn } from "cn";

type SheetSide = "right" | "left" | "top" | "bottom";

type SheetContextValue = {
  open: boolean;
  state: "open" | "closed";
  onOpenChange: (open: boolean) => void;
};

const SheetContext = React.createContext<SheetContextValue | null>(null);

function useSheetContext(component: string): SheetContextValue {
  const context = React.useContext(SheetContext);
  if (!context) {
    throw new Error(`<${component}> must be rendered inside <Sheet>`);
  }
  return context;
}

/**
 * Generic side sheet. The overlay and the panel carry `data-state`, so the
 * open/close motion lives in the stylesheet rather than in this component.
 */
function Sheet({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}) {
  const [phase, setPhase] = React.useState<"closed" | "open" | "closing">(
    open ? "open" : "closed",
  );
  const [lastOpen, setLastOpen] = React.useState(open);

  // The panel stays mounted while it plays its closing animation.
  if (open !== lastOpen) {
    setLastOpen(open);
    setPhase(open ? "open" : "closing");
  }

  React.useEffect(() => {
    if (phase !== "closing") return;
    const timer = window.setTimeout(() => setPhase("closed"), 200);
    return () => window.clearTimeout(timer);
  }, [phase]);

  React.useEffect(() => {
    if (phase === "closed") return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onOpenChange(false);
    }
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [phase, onOpenChange]);

  const state: SheetContextValue["state"] =
    phase === "closing" ? "closed" : "open";
  const context = React.useMemo(
    () => ({ open, state, onOpenChange }),
    [open, state, onOpenChange],
  );

  if (phase === "closed") return null;

  return (
    <SheetContext.Provider value={context}>
      <div
        data-state={state}
        aria-hidden="true"
        onClick={() => onOpenChange(false)}
        className="fixed inset-0 z-50 bg-scrim data-open:animate-[ui-sheet-overlay-in_180ms_ease-out] data-closed:animate-[ui-sheet-overlay-out_140ms_ease-in]"
      />
      {children}
    </SheetContext.Provider>
  );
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
  children,
  ...props
}: React.ComponentProps<"div"> & {
  side?: SheetSide;
  showCloseButton?: boolean;
}) {
  const { state } = useSheetContext("SheetContent");

  return (
    <div
      data-state={state}
      role="dialog"
      aria-modal="true"
      className={cn(
        "fixed z-50 flex max-w-screen flex-col border-border bg-card text-foreground shadow-[0_18px_52px_var(--shadow-color)]",
        sideClasses[side],
        className,
      )}
      {...props}
    >
      {children}
      {showCloseButton ? (
        <SheetClose>
          <X size={20} aria-hidden="true" className="size-5" />
          <span className="sr-only">Close</span>
        </SheetClose>
      ) : null}
    </div>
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

function SheetTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return (
    <h2
      data-slot="sheet-title"
      className={cn("m-0 text-base font-semibold", className)}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="sheet-description"
      className={cn("m-0 text-[0.8125rem] text-muted-foreground", className)}
      {...props}
    />
  );
}

function SheetClose({
  className,
  children,
  asChild,
  ...props
}: React.ComponentProps<"button"> & { asChild?: boolean }) {
  const { onOpenChange } = useSheetContext("SheetClose");
  const classes = cn(
    "absolute end-4 top-4 grid size-10 cursor-pointer place-items-center rounded-[6px] border border-input bg-card text-foreground hover:bg-background",
    className,
  );

  if (asChild && React.isValidElement(children)) {
    const child = children as React.ReactElement<{
      className?: string;
      onClick?: (event: React.MouseEvent) => void;
    }>;
    return React.cloneElement(child, {
      onClick: (event: React.MouseEvent) => {
        child.props.onClick?.(event);
        onOpenChange(false);
      },
      className: cn(classes, child.props.className),
    });
  }

  return (
    <button
      type="button"
      data-slot="sheet-close"
      onClick={() => onOpenChange(false)}
      className={classes}
      {...props}
    >
      {children}
    </button>
  );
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
