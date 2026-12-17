"use client";

import { useRef } from "react";
import type { ReactNode } from "react";
import type { Language } from "../../../lib/types";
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
  language,
  closeLabel,
  drawer = false,
  compact = false,
  finalFocus,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  label: string;
  language: Language;
  closeLabel: string;
  drawer?: boolean;
  compact?: boolean;
  finalFocus?: () => HTMLElement | null;
}) {
  const locale = { lang: language, dir: language === "ar" ? "rtl" : "ltr" };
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
          {...locale}
          initialFocus={initialFocus}
          finalFocus={finalFocus}
          data-modal=""
          data-drawer=""
          side="right"
          showCloseButton={false}
          closeLabel={closeLabel}
          className={compact
            ? "max-lg:top-auto! max-lg:bottom-0! max-lg:h-auto! max-lg:max-h-dvh max-lg:rounded-t-2xl! lg:inset-0! lg:m-auto! lg:h-fit! lg:max-h-[calc(100dvh-2rem)]! lg:rounded-2xl! lg:animate-none! w-[min(27rem,100%)] max-w-none! overflow-y-auto! border-0! bg-background! text-foreground! shadow-none!"
            : "h-dvh max-h-dvh w-[min(500px,100%)] max-w-none! overflow-y-auto! rounded-none! border-0! bg-background! text-foreground! shadow-none!"}
        >
          <SheetTitle render={<span />} className="sr-only">{label}</SheetTitle>
          {content}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose(); }}>
      <DialogContent
        {...locale}
        initialFocus={initialFocus}
        data-modal=""
        showCloseButton={false}
        closeLabel={closeLabel}
        className="block max-h-[min(92dvh,calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-2rem))] w-[min(520px,calc(100%-28px))] max-w-none overflow-y-auto overscroll-contain rounded-[6px] border-0 bg-background p-0 text-base text-foreground shadow-none ring-0 dark:shadow-[inset_0_1px_0_#ffffff0f]"
      >
        <DialogTitle className="sr-only">{label}</DialogTitle>
        {content}
      </DialogContent>
    </Dialog>
  );
}
