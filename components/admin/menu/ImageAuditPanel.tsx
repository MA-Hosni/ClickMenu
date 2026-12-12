"use client";

import { useRef, useState } from "react";
import { Button } from "../../ui/button";
import { useAdminCopy } from "../../../features/admin/i18n/admin-copy";
import { IMAGE_AUDIT_LIMIT, type ImageAudit } from "../../../features/catalog/images/image-audit";

export default function ImageAuditPanel() {
  const { language, t } = useAdminCopy();
  const copy = t.imageAudit;
  const [audit, setAudit] = useState<ImageAudit | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);

  async function refresh() {
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setFailed(false);
    try {
      const response = await fetch("/api/admin/images", { cache: "no-store" });
      if (!response.ok) throw new Error();
      setAudit(await response.json());
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }

  return (
    <details className="mb-4 rounded-lg border p-4" onToggle={(event) => {
      if (event.currentTarget.open && !audit && !failed) void refresh();
    }}>
      <summary className="cursor-pointer font-semibold">{copy.title}</summary>
      <p className="my-2 text-sm">{copy.note}</p>
      <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => void refresh()}>{copy.refresh}</Button>
      {loading && <p role="status">{copy.loading}</p>}
      {failed && <p role="alert">{copy.failed}</p>}
      {audit && (
        <>
          <p className="mt-3">{copy.capacity(audit.used, audit.limit)}</p>
          <h3 className="mt-2 font-semibold">{copy.recent(IMAGE_AUDIT_LIMIT)}</h3>
          {audit.recent.length === 0 ? <p>{copy.empty}</p> : (
            <ul className="divide-y">
              {audit.recent.map((image) => (
                <li key={image.id} className="flex flex-wrap items-center gap-x-4 py-2">
                  <bdi className="font-mono text-xs" title={image.id}>{image.id.slice(0, 8)}</bdi>
                  <span>{copy[image.status]}</span>
                  <time dateTime={new Date(image.createdAt).toISOString()}>
                    {new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(image.createdAt)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </details>
  );
}
