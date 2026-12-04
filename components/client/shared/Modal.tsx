"use client";

import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { cn } from "cn";

export default function Modal({
  open,
  onClose,
  children,
  label,
  drawer = false,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  label: string;
  drawer?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (open && !element.open) {
      element.showModal();
      element.querySelector<HTMLElement>("[data-modal-inner]")?.focus();
    } else if (!open && element.open) {
      element.setAttribute("data-closing", "");
      const finish = () => {
        element.removeAttribute("data-closing");
        if (element.open) element.close();
      };
      const timer = setTimeout(finish, 220);
      element.addEventListener("animationend", finish, { once: true });
      return () => {
        clearTimeout(timer);
        element.removeAttribute("data-closing");
      };
    }
    if (open) {
      const oldOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = oldOverflow;
      };
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      data-modal=""
      data-drawer={drawer ? "" : undefined}
      className={cn(
        "border-0 bg-background p-0 text-foreground max-h-[92svh] overscroll-contain backdrop:bg-scrim dark:shadow-[inset_0_1px_0_#ffffff0f]",
        drawer
          ? "fixed inset-y-0 right-0 left-auto m-0 h-svh max-h-svh w-[min(500px,100%)] rounded-none"
          : "w-[min(520px,calc(100%-28px))] rounded-[6px]",
      )}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div data-modal-inner tabIndex={-1} className="focus:outline-none">
        {children}
      </div>
    </dialog>
  );
}
