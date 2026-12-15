"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatTndPrice } from "../../../lib/money";
import type { Language } from "../../../lib/types";
import { copy } from "../../../features/storefront/i18n/copy";
import { createDineInIdempotencyKey } from "../../../features/storefront/dine-in-order";
import type { useDineInCheckout } from "../../../features/storefront/useDineInCheckout";

export default function SessionBill({ checkout, language }: {
  checkout: ReturnType<typeof useDineInCheckout>; language: Language;
}) {
  const { session, claim, tableToken, refreshContext } = checkout;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const retries = useRef(new Map<string, string>());
  const t = copy[language];
  if (!session) return null;
  const labels: Record<string, string> = {
    pending: t.trackingStatusPending, confirmed: t.trackingStatusConfirmed, preparing: t.trackingStatusPreparing,
    completed: t.trackingStatusCompleted, rejected: t.trackingStatusRejected, cancelled: t.trackingStatusCancelled,
  };
  const price = (n: number) => <bdi className="money">{formatTndPrice(n, language)}</bdi>;

  async function send(cancel?: { ticket: string; revision: string }) {
    if (!claim || busy) return;
    const body = JSON.stringify({ tableToken, claim, action: cancel ? "cancel" : "request", ...cancel });
    const key = retries.current.get(body) ?? createDineInIdempotencyKey();
    retries.current.set(body, key);
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch("/api/dine-in/session", {
        method: "POST", body, signal: AbortSignal.timeout(10000),
        headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      });
      if (!response.ok) throw new Error();
      retries.current.delete(body);
    } catch {
      setFailed(true);
    } finally {
      await refreshContext();
      setBusy(false);
    }
  }

  return <section className="grid grid-cols-1 gap-4 border-t border-border p-6" aria-label={t.sessionBill}>
    <h3 className="font-serif text-2xl">{t.sessionBill}</h3>
    <div className="grid gap-1 rounded-xl bg-primary-tint p-4 tabular-nums" aria-live="polite">
      <strong>{t.accepted} · {price(session.accepted)}</strong>
      <span>{t.pendingAmount} · {price(session.pending)}</span>
      {session.requested && <span>{t.requested}</span>}
    </div>
    {failed && <p role="alert">{t.dineErrorUnavailable}</p>}
    <div className="flex flex-wrap gap-2">
      {claim && !session.requested && <Button disabled={busy} onClick={() => void send()}>{t.askBill}</Button>}
      <Button variant="outline" disabled={busy} onClick={() => void refreshContext()}>{t.trackingRefresh}</Button>
    </div>
    {session.rounds.map(round => <article key={round.number} className="grid gap-2 border-t border-border pt-4">
      <h4 className="font-semibold">{t.tableOrderReference} {round.number} · {new Date(round.time).toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit" })}</h4>
      <p className="text-sm text-muted-foreground">{labels[round.status]}</p>
      {round.items.map((item, index) => <div key={index} className="flex flex-wrap justify-between gap-2 tabular-nums">
        <span>{item.name} × {item.quantity} · {price(item.unit)}
          {item.options.map((option, i) => <small className="block" key={i}>{option.name} · {price(option.price)}</small>)}
        </span>
        <strong className="ms-auto">{price(item.total)}</strong>
      </div>)}
      <strong className="text-end">{price(round.total)}</strong>
      {claim && round.cancel && <Button variant="outline" disabled={busy} onClick={() => void send(round.cancel)}>{t.cancelRound}</Button>}
    </article>)}
    {session.page > 0 && <Button onClick={() => void refreshContext(session.page - 1)}>{t.earlier}</Button>}
    {(session.page + 1) * 10 < session.count && <Button onClick={() => void refreshContext(session.page + 1)}>{t.later}</Button>}
  </section>;
}
