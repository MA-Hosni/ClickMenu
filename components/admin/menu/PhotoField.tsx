"use client";

import { Button } from "@/components/ui/button";

import { useRef, useState } from "react";
import { ImageUp, Link2 } from "lucide-react";
import { useAdminCopy } from "../../../features/admin/i18n/admin-copy";
import { Input } from "../../ui/input";
import type { MenuItemImage } from "@/lib/types";

export default function PhotoField({
  value,
  staged,
  onStage,
  onChange,
}: {
  value: MenuItemImage;
  staged: boolean;
  onStage: (file: File) => void;
  onChange: (image: MenuItemImage) => void;
}) {
  const { t } = useAdminCopy();
  const input = useRef<HTMLInputElement>(null);
  const [showLink, setShowLink] = useState(
    () => !value || value.kind === "external",
  );

  return (
    <div className="block text-[0.8125rem] font-medium mb-5">
      <span className="block">{t.photo}</span>
      <div className="flex flex-wrap items-center gap-[8px_18px] mt-2">
        <Button variant="unstyled"
          type="button"
          className="border border-admin-control rounded-[6px] inline-flex min-h-11 items-center justify-center gap-2 p-[8px_14px] text-[0.8125rem] font-medium whitespace-normal [transition:background-color_0.15s,color_0.15s] text-admin-ink bg-admin-surface hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink [@media(max-width:640px)]:min-h-11"
          onClick={() => input.current?.click()}
        >
          <ImageUp size={16} />
          {t.choosePhoto}
        </Button>
        <Button variant="unstyled"
          type="button"
          className="inline-flex min-h-11 items-center gap-1.75 bg-none border-0 p-[8px_0] text-admin-ink text-[0.8125rem]! hover:underline"
          onClick={() => setShowLink((open) => !open)}
          aria-expanded={showLink}
        >
          <Link2 size={15} />
          {t.useLink}
        </Button>
        {(value || staged) && (
          <Button variant="unstyled"
            type="button"
            className="inline-flex min-h-11 items-center gap-1.75 bg-none border-0 p-[8px_0] text-admin-ink text-[0.8125rem]! hover:underline"
          onClick={() => onChange(null)}
          >
            {t.removePhoto}
          </Button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onStage(file);
          e.target.value = "";
        }}
      />
      {showLink && (
          <Input
          className="block w-full border border-admin-control rounded-[6px] p-[10px_12px] min-h-10 bg-admin-surface text-admin-ink text-[0.875rem] mt-2 outline-offset-2 [@media(max-width:640px)]:text-[1rem] [@media(max-width:640px)]:min-h-11"
          dir="ltr"
          aria-label={t.photoLink}
          value={value?.kind === "external" ? value.url : ""}
          onChange={(e) => onChange(e.target.value ? { kind: "external", url: e.target.value } : null)}
          placeholder="https://…"
        />
      )}
      <small className="block text-admin-muted text-[0.8125rem] font-normal leading-normal mt-2">
        {staged ? t.stagedPhotoHint : t.photoHint}
      </small>
    </div>
  );
}
