import { StickyNote } from "lucide-react";

export default function DineInOrderNote({ note, label }: {
  note?: string | null;
  label: string;
}) {
  if (!note?.trim()) return null;

  return (
    <div className="mt-3 flex min-w-0 items-start gap-2.5 rounded-md border-s-2 border-admin-attention-ink/40 bg-admin-paper px-3 py-2.5 text-start text-admin-ink">
      <StickyNote size={16} className="mt-0.5 shrink-0 text-admin-attention-ink" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="m-0 text-xs font-semibold text-pretty">{label}</p>
        <p dir="auto" className="mt-1 mb-0 whitespace-pre-wrap wrap-anywhere text-sm leading-normal text-pretty">{note}</p>
      </div>
    </div>
  );
}
