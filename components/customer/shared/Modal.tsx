"use client";

import { useRef } from "react";
import type { ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "../../ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from "../../ui/sheet";

export default function Modal({
  open,
  onClose,
  children,
  label,
  closeLabel,
  drawer = false,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  label: string;
  closeLabel: string;
  drawer?: boolean;
}) {
  const initialFocus = useRef<HTMLDivElement>(null);
  const content = (
    <div
      ref={initialFocus}
      data-modal-inner
      tabIndex={-1}
      className="focus:outline-none"
    >
      {children}
    </div>
  );

  if (drawer) {
    return (
      <Sheet open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose(); }}>
        <SheetContent
          initialFocus={initialFocus}
          data-modal=""
          data-drawer=""
          side="right"
          showCloseButton={false}
          closeLabel={closeLabel}
          className="h-svh! max-h-svh! w-[min(500px,100%)]! max-w-none! overflow-y-auto! rounded-none! border-0! bg-background! p-0! text-foreground! shadow-none!"
        >
          <SheetTitle className="sr-only">{label}</SheetTitle>
          {content}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose(); }}>
      <DialogContent
        initialFocus={initialFocus}
        data-modal=""
        showCloseButton={false}
        closeLabel={closeLabel}
        className="block max-h-[92svh] w-[min(520px,calc(100%-28px))] max-w-none overflow-y-auto overscroll-contain rounded-[6px] border-0 bg-background p-0 text-base text-foreground shadow-none ring-0 dark:shadow-[inset_0_1px_0_#ffffff0f]"
      >
        <DialogTitle className="sr-only">{label}</DialogTitle>
        {content}
      </DialogContent>
    </Dialog>
  );
}
