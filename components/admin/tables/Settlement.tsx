"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAdmin } from "../../../features/admin/AdminProvider";
import type { reviewSettlement } from "../../../features/orders/settlement";
import { createDineInIdempotencyKey } from "../../../features/storefront/dine-in-order";
import { formatTndPrice } from "../../../lib/money";
import { Button } from "../../ui/button";
import { Input } from "../../ui/input";

type Review = NonNullable<Awaited<ReturnType<typeof reviewSettlement>>>;
type Attempt = { body: string; key: string };

export default function Settlement({ tableId }: { tableId: string }) {
  const { operationalReads, t, uiLanguage } = useAdmin();
  const copy = t.settlement;
  const money = (value: number) => formatTndPrice(value, uiLanguage);
  const [review, setReview] = useState<Review | null>();
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<"changed" | "closed" | "failed" | null>(null);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState<Attempt | null>(null);
  const sending = useRef(false);
  const sequence = useRef(0);
  const displayed = useRef<Review | null>(null);
  const blocked = useRef(false);

  const read = useCallback(async (page = 0, background = false) => {
    if (sending.current || (background && blocked.current)) return 0;
    const version = ++sequence.current;
    try {
      const response = await fetch(`/api/admin/settlement?tableId=${tableId}&page=${page}`, {
        cache: "no-store", signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        if (version === sequence.current) {
          setReview(undefined);
          setMessage(response.status === 409 ? "changed" : "failed");
        }
        return Number(response.headers.get("Retry-After")) * 1000 || 5000;
      }
      const next: Review | null = await response.json();
      if (version !== sequence.current) return 0;
      const old = displayed.current;
      if (old && next && (old.visitId !== next.visitId || old.expectedRevision !== next.expectedRevision || old.billRevision !== next.billRevision)) {
        blocked.current = true;
        displayed.current = null;
        setReview(undefined);
        setReason("");
        setMessage("changed");
        return 0;
      }
      if (!next || !old) setReason("");
      displayed.current = next;
      setReview(next);
      setMessage(null);
      blocked.current = false;
      return 0;
    } catch {
      if (version === sequence.current) {
        setReview(undefined);
        setMessage("failed");
      }
      return 5000;
    }
  }, [tableId]);

  useEffect(() => {
    const requests = sequence;
    const refresh = () => read(displayed.current?.page ?? 0, true);
    operationalReads?.add(refresh);
    const timer = setTimeout(() => void read(), 0);
    return () => {
      clearTimeout(timer);
      operationalReads?.delete(refresh);
      requests.current++;
    };
  }, [operationalReads, read]);

  async function send(attempt: Attempt) {
    if (sending.current) return;
    sending.current = true;
    blocked.current = true;
    sequence.current++;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/settlement", {
        method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": attempt.key },
        body: attempt.body, signal: AbortSignal.timeout(10000),
      });
      if (!response.ok && response.status !== 409) throw new Error();
      setRetry(null);
      setMessage(response.ok ? "closed" : "changed");
      setReview(undefined);
      displayed.current = null;
      setReason("");
      blocked.current = !response.ok;
    } catch {
      setMessage("failed");
      setRetry(attempt);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  function confirm(outcome: "paid" | "unpaid" | "zero", method?: "cash" | "card" | "other") {
    if (!review?.eligible || busy || blocked.current || review !== displayed.current) return;
    const { visitId, label, generation, expectedRevision, billRevision, outstanding: amount } = review;
    const detail = method ? copy[method] : outcome === "unpaid" ? reason.trim() : "";
    if (!window.confirm([t.dineInTable(label), copy[outcome], money(amount), detail].join("\n"))) return;
    void send({
      key: createDineInIdempotencyKey(),
      body: JSON.stringify({ tableId, visitId, generation, expectedRevision, billRevision, amount, confirmed: true, outcome,
        ...(method ? { method } : outcome === "unpaid" ? { reason: reason.trim() } : {}) }),
    });
  }

  return (
    <section aria-busy={busy} className="mt-4 grid gap-3 text-sm">
      {message && <p role="status">{copy[message]}</p>}
      {retry ? <Button disabled={busy} onClick={() => void send(retry)}>{copy.retry}</Button>
        : review === undefined ? message
          ? <Button onClick={() => void read()}>{copy.review}</Button>
          : <p role="status">{t.tablesLoading}</p>
        : review === null ? <p role="status">{copy.available}</p>
        : <>
          <strong>{t.dineInTable(review.label)} · {review.requested && t.billRequested}</strong>
          {review.rounds.map(round => (
            <div className="border-b border-admin-line pb-2" key={round.number}>
              <b>{copy.round} {round.number} · {t.dineInStatus[round.status as keyof typeof t.dineInStatus]}</b>
              {round.items.map((item, index) => (
                <div key={index} className="my-1">
                  {item.name} · {item.quantity} × {money(item.unit)} = {money(item.total)}
                  {item.options.map((option, i) => <div key={i} className="text-admin-muted">{option.name} +{money(option.price)}</div>)}
                </div>
              ))}
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            {review.page > 0 && <Button disabled={busy} onClick={() => void read(review.page - 1)}>{copy.previous}</Button>}
            {(review.page + 1) * 10 < review.count && <Button disabled={busy} onClick={() => void read(review.page + 1)}>{copy.next}</Button>}
          </div>
          <p>{copy.accepted} · {money(review.accepted)}</p>
          <strong>{copy.outstanding} · {money(review.outstanding)}</strong>
          {!review.eligible ? <p role="status">{copy.unfinished} · {review.unfinished}</p>
            : review.outstanding === 0 ? <Button disabled={busy} onClick={() => confirm("zero")}>{copy.zero}</Button>
            : <>
              <p>{copy.paid}</p>
              <div className="flex flex-wrap gap-2">
                {(["cash", "card", "other"] as const).map(method =>
                  <Button key={method} disabled={busy} onClick={() => confirm("paid", method)}>{copy[method]}</Button>)}
              </div>
              <label>{copy.reason}
                <Input disabled={busy} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} />
              </label>
              <Button disabled={busy || !reason.trim()} onClick={() => confirm("unpaid")}>{copy.unpaid}</Button>
            </>}
        </>}
    </section>
  );
}
