"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { settlementRecovery, type SettlementAttempt } from "../../../features/admin/settlement-recovery";
import { useAdmin } from "../../../features/admin/AdminProvider";
import type { reviewSettlement } from "../../../features/orders/settlement";
import { createDineInIdempotencyKey } from "../../../features/storefront/dine-in-order";
import { formatTndPrice } from "../../../lib/money";
import { Button } from "../../ui/button";
import { Input } from "../../ui/input";

type Review = NonNullable<Awaited<ReturnType<typeof reviewSettlement>>>;

export default function Settlement({ tableId }: { tableId: string }) {
  const { operationalReads, t, uiLanguage } = useAdmin();
  const copy = t.settlement;
  const money = (value: number) => formatTndPrice(value, uiLanguage);
  const [review, setReview] = useState<Review | null>();
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<"changed" | "closed" | "uncertain" | "failed" | null>(null);
  const [busy, setBusy] = useState(false);
  const recovery = useRef<ReturnType<typeof settlementRecovery> | null>(null);
  const [retry, setRetry] = useState<string | null>(null);
  const sending = useRef(false);
  const sequence = useRef(0);
  const displayed = useRef<Review | null>(null);
  const blocked = useRef(false);

  const fetchReview = useCallback((page: number) =>
    fetch(`/api/admin/settlement?tableId=${tableId}&page=${page}`, {
      cache: "no-store", signal: AbortSignal.timeout(8000),
    }), [tableId]);

  const read = useCallback(async (page = 0, background = false) => {
    if (sending.current || (background && blocked.current)) return 0;
    const version = ++sequence.current;
    try {
      const response = await fetchReview(page);
      if (!response.ok) {
        if (version === sequence.current) {
          setReview(undefined);
          setMessage(response.status === 409 ? "changed" : "failed");
        }
        return Number(response.headers.get("Retry-After")) * 1000 || 5000;
      }
      const next: Review | null = await response.json();
      if (version !== sequence.current) return 0;
      recovery.current = settlementRecovery(response.headers);
      const pending = recovery.current.read();
      if (pending) {
        blocked.current = true;
        setReview(undefined);
        setMessage("uncertain");
        setRetry(pending);
        return 0;
      }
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
  }, [fetchReview]);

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

  async function send(attempt?: SettlementAttempt) {
    const vault = recovery.current;
    if (sending.current || !vault) return;
    sending.current = true;
    blocked.current = true;
    const version = ++sequence.current;
    setBusy(true);
    let record = retry;
    try {
      if (attempt) record = await vault.save(attempt);
      else {
        // A different login may have replaced the cookie since the panel opened.
        // Check the current session before decrypting any saved financial data.
        const access = await fetchReview(0);
        if (!access.ok || access.headers.get("X-Settlement-Scope") !== vault.scope) {
          setRetry(null);
          setMessage("failed");
          return;
        }
      }
      if (!record) throw new Error();
      if (version !== sequence.current) return;
      const frozen = attempt ?? await vault.open(record);
      // A remount may already have recovered this attempt. Never overwrite a
      // later record or substitute the table's current bill for the old one.
      if (vault.read() !== record) throw new Error();
      const response = await fetch("/api/admin/settlement", {
        method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": frozen.key,
          "X-Settlement-Scope": vault.scope },
        body: frozen.body, signal: AbortSignal.timeout(10000),
      });
      if (response.status === 401 || response.status === 403) {
        setRetry(null);
        setMessage("failed");
        return;
      }
      if (!response.ok && response.status !== 409) throw new Error();
      if (response.ok && (await response.json()).resourceId !== JSON.parse(frozen.body).visitId) throw new Error();
      if (version !== sequence.current) return;
      vault.clear(record);
      setRetry(null);
      setMessage(response.ok ? "closed" : "changed");
      blocked.current = !response.ok;
    } catch {
      setMessage(record ? "uncertain" : "failed");
      setRetry(record);
    } finally {
      setReview(undefined);
      displayed.current = null;
      setReason("");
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
    <section aria-busy={busy} className="mt-4 grid grid-cols-1 gap-3 text-sm">
      {message && (
        <p role="status" className={`rounded-md px-3 py-2 font-medium ${
          message === "closed" ? "bg-admin-success-bg text-admin-on" :
          message === "failed" ? "bg-admin-error-bg text-admin-error" :
          "bg-admin-attention-bg text-admin-attention-ink"
        }`}>
          {copy[message]}
        </p>
      )}
      {retry ? <Button disabled={busy} onClick={() => void send()}>{copy.retry}</Button>
        : review === undefined ? message
          ? <Button onClick={() => void read()}>{copy.review}</Button>
          : <p role="status">{t.tablesLoading}</p>
        : review === null ? <p role="status">{copy.available}</p>
        : <>
          <strong>{t.dineInTable(review.label)}{review.requested && <> · {t.billRequested}</>}</strong>
          {review.rounds.map(round => (
            <div className="border-b border-admin-line pb-2" key={round.number}>
              <b>{copy.round} {round.number} · {t.dineInStatus[round.status as keyof typeof t.dineInStatus]}</b>
              {round.items.map((item, index) => (
                <div key={index} className="my-1">
                  {item.name} · {item.quantity} × <bdi className="money">{money(item.unit)}</bdi> = <bdi className="money">{money(item.total)}</bdi>
                  {item.options.map((option, i) => <div key={i} className="text-admin-muted">{option.name} +<bdi className="money">{money(option.price)}</bdi></div>)}
                </div>
              ))}
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            {review.page > 0 && <Button disabled={busy} onClick={() => void read(review.page - 1)}>{copy.previous}</Button>}
            {(review.page + 1) * 10 < review.count && <Button disabled={busy} onClick={() => void read(review.page + 1)}>{copy.next}</Button>}
          </div>
          <p>{copy.accepted} · <bdi className="money">{money(review.accepted)}</bdi></p>
          <strong className="text-lg">{copy.outstanding} · <bdi className="money">{money(review.outstanding)}</bdi></strong>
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
