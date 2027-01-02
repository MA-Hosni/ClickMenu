"use client";

import { rewards } from "../../../features/storefront/i18n/rewards";
import { useAdminReads } from "../layout/AdminReads";
import { useSettlementAccess } from "./useSettlementAccess";
import { onSessionChange } from "@/features/admin/auth/session-change";
import { VisitMember } from "./VisitMember";
import { visitMemberCopy } from "../../../features/admin/i18n/visit-member";
import Link from "next/link";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "../../ui/dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import { verifiedZeroClose, settlementRecovery, type SettlementAttempt } from "../../../features/admin/settlement-recovery";
import { useAdmin } from "../../../features/admin/AdminProvider";
import type { reviewSettlement } from "../../../features/orders/settlement";
import { createDineInIdempotencyKey } from "../../../features/storefront/dine-in-order";
import { formatTndPrice } from "../../../lib/money";
import { Button } from "../../ui/button";
import { Input } from "../../ui/input";

type Review = NonNullable<Awaited<ReturnType<typeof reviewSettlement>>>;

type Method = "cash" | "card" | "other";
type Confirmation = { attempt: SettlementAttempt; outcome: "paid" | "unpaid" | "zero" | "discounted" | "reset"; detail: string };

export default function Settlement({
  tableId,
  startedAt,
  visitId,
  refresh,
}: {
  tableId: string;
  startedAt: number | null;
  visitId: string | null;
  refresh: () => Promise<number>;
}) {
  const { operationalReads, t, uiLanguage } = useAdmin();
  const copy = t.settlement;
  const { directory, reports, profiles, expired } = useAdminReads();
  const request = useSettlementAccess();
  const reconcile = useCallback(() => {
    if (!directory.active()) return;
    profiles.invalidate();
    directory.invalidate();
    reports.invalidate();
  }, [directory, profiles, reports]);
  const c = t.service;
  const cancel = useRef<HTMLButtonElement>(null);
  const [confirmation, setConfirmation] = useState<Confirmation>();
  const [prior, setPrior] = useState<{
    label?: string;
    visitId: string;
    amount: number;
    outcome: "paid" | "unpaid" | "zero" | "discounted";
    method?: Method;
    reason?: string;
  }>();
  const recoveredReceipt = useRef("");
  const [receipt, setReceipt] = useState("");
  const [resetMessage, setResetMessage] = useState<"resetDone" | "unowned" | "failed">();
  const money = (value: number) => formatTndPrice(value, uiLanguage);
  const [review, setReview] = useState<Review | null>();
  const [applyTier, setApplyTier] = useState(false);
  const [choice,setChoice] = useState("");
  const selected = review?.rewards?.find(r=>r.key===choice);
  const submitted = review?.rewards?.find(r=>r.submitted);
  const benefit = applyTier ? review?.offer : selected;
  const labels = rewards[uiLanguage];
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<"changed" | "uncertain" | "failed" | "linkUnknown" | null>(null);
  const [busy, setBusy] = useState(false);
  const recovery = useRef<ReturnType<typeof settlementRecovery> | null>(null);
  const [retry, setRetry] = useState<string | null>(null);
  const sending = useRef<number | null>(null);
  const [confirmedAfterDenial, setConfirmedAfterDenial] = useState(false);
  const sequence = useRef(0);
  const displayed = useRef<Review | null>(null);
  const resumePage = useRef(0);
  const blocked = useRef(false);

  const fetchReview = useCallback(
    (page: number) =>
      request(`/api/admin/settlement?tableId=${tableId}&page=${page}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }, recovery.current?.scope),
    [tableId, request],
  );

  const read = useCallback(
    async (page = 0, background = false, owner?: number) => {
      if (!directory.active() || (sending.current !== null && sending.current !== owner)) return 0;
      if (background && blocked.current) return 0;
      resumePage.current = 0;
      const version = owner ?? ++sequence.current;
      try {
        const response = await fetchReview(page);
        if (version !== sequence.current) return 0;
        const scope = response.headers.get("X-Settlement-Scope");
        if (response.ok && (!scope || !response.headers.get("X-Settlement-Key"))) {
          recovery.current = null;
          recoveredReceipt.current = "";
          setReceipt("");
          displayed.current = null;
          setReason("");
          throw new Error("Settlement access changed");
        }
        if (!response.ok) {
          setPrior(undefined);
          setRetry(null);
          setConfirmation(undefined);
          setReview(undefined);
          setMessage(response.status === 409 ? "changed" : "failed");
          return Number(response.headers.get("Retry-After")) * 1000 || 5000;
        }
        const next: Review | null = await response.json();
        if (!directory.active()) throw new Error("Settlement session ended");
        if (version !== sequence.current) return 0;
        // An older reader can omit membership even after a committed link.
        if (next && next.membership !== null && next.membership !== false &&
            (typeof next.membership?.initials !== "string" || typeof next.membership.suffix !== "string"))
          throw new Error("Incompatible settlement review");
        const vault = settlementRecovery(response.headers);
        recovery.current = vault;
        // A closed visit cannot become payable again, even if a lagging
        // review still returns it. A different visit supersedes the receipt.
        if (next && next.visitId === recoveredReceipt.current) return 0;
        if (next || !background) {
          recoveredReceipt.current = "";
          setReceipt("");
        }
        const pending = recovery.current.read();
        if (pending) {
          const saved = await vault.open(pending);
          if (version !== sequence.current) return 0;
          const resolved = await verifiedZeroClose(saved, tableId, next?.visitId, request);
          if (!directory.active()) throw new Error("Settlement session ended");
          if (resolved && vault.read() === pending) reconcile();
          if (version !== sequence.current) return 0;
          if (vault.read() !== pending) return 5000;
          if (resolved) {
            if (!next) recoveredReceipt.current = JSON.parse(saved.body).visitId;
            vault.clear(pending);
            displayed.current = null;
            setConfirmation(undefined);
          } else {
            setPrior({ ...JSON.parse(saved.body), label: saved.label });
            setConfirmation(undefined);
            blocked.current = false;
            setReview(undefined);
            setMessage("uncertain");
            setRetry(pending);
            return 0;
          }
        }
        setPrior(undefined);
        setRetry(null);
        const old = displayed.current;
        if (old) {
          const changedBill = !next ||
            old.visitId !== next.visitId ||
            old.expectedRevision !== next.expectedRevision ||
            old.generation !== next.generation ||
            JSON.stringify(old.rewards) !== JSON.stringify(next.rewards) ||
            JSON.stringify(old.offer) !== JSON.stringify(next.offer) ||
            old.outstanding !== next.outstanding ||
            old.billRevision !== next.billRevision;
          if (changedBill || old.label !== next.label) {
            // A rename still requires explicit review, but the same bill keeps its page.
            if (!changedBill) resumePage.current = old.page;
            setConfirmation(undefined);
            blocked.current = true;
            displayed.current = null;
            setReview(undefined);
            setReason("");
            setMessage("changed");
            return 0;
          }
        }
        if (!next || !old) { setReason(""); setApplyTier(false); setChoice(next?.rewards?.find(r=>r.submitted)?.key ?? ""); }
        displayed.current = next;
        // Keep the explicit Review bill action with a confirmed closure.
        // A manual read can show the empty table. A new party replaces it automatically.
        setReview(!next && recoveredReceipt.current ? undefined : next);
        // Never label a new party's bill as closed.
        setReceipt(recoveredReceipt.current);
        setMessage(null);
        blocked.current = false;
        return 0;
      } catch {
        if (version === sequence.current) {
          setConfirmation(undefined);
          if (!directory.active()) {
            recovery.current = null;
            recoveredReceipt.current = "";
            displayed.current = null;
            setReceipt("");
            setReason("");
          }
          setPrior(undefined);
          setRetry(null);
          setReview(undefined);
          setMessage("failed");
        }
        return 5000;
      }
    },
    [fetchReview, tableId, request, reconcile, directory],
  );

  useEffect(() => {
    const requests = sequence;
    const refresh = () => read(displayed.current?.page ?? 0, true);
    operationalReads.add(refresh);
    const timer = setTimeout(() => void read(), 0);
    return () => {
      clearTimeout(timer);
      operationalReads.delete(refresh);
      requests.current++;
    };
  }, [operationalReads, read]);

  function stopReview(reason: "changed" | "linkUnknown") {
    sequence.current++;
    setBusy(false);
    blocked.current = true;
    displayed.current = null;
    setReview(undefined);
    setConfirmation(undefined);
    setMessage(reason);
  }

  async function linkMember(body: string) {
    if (!review || sending.current || blocked.current || recovery.current?.read()) return;
    const version = ++sequence.current;
    sending.current = version;
    setBusy(true);
    try {
      const response = await request("/api/admin/settlement/member", {
        method: "POST", signal: AbortSignal.timeout(10000),
        headers: { "Content-Type": "application/json", "Idempotency-Key": createDineInIdempotencyKey() },
        body,
      });
      if (version !== sequence.current) return;
      if (!response.ok) return stopReview(response.status === 409 ? "changed" : "linkUnknown");
      // A receipt alone cannot identify today's occupant. Read the same visit again.
      const result = await response.json();
      if (!directory.active()) throw new Error("Settlement session ended");
      if (version !== sequence.current) return;
      if (result.resourceId !== review.visitId) return stopReview("changed");
      displayed.current = { ...review, expectedRevision: result.revision,
        billRevision: String(Number(review.billRevision) + 1) };
      // Keep the link's exclusive ownership through the authoritative bill read.
      await read(review.page, false, version);
    } catch {
      if (version === sequence.current) stopReview("linkUnknown");
    } finally {
      if (sending.current === version) sending.current = null;
      if (version === sequence.current) setBusy(false);
    }
  }

  function showClosure(visit: string) {
    recoveredReceipt.current = visit;
    blocked.current = false;
    setPrior(undefined);
    setRetry(null);
    setReceipt(visit);
    setMessage(null);
    if (directory.active()) void refresh();
  }

  async function send(attempt?: SettlementAttempt) {
    const vault = recovery.current;
    if (sending.current || !vault) return;
    const version = ++sequence.current;
    sending.current = version;
    blocked.current = true;
    setBusy(true);
    setConfirmation(undefined);
    let record = retry;
    let dispatched = false;
    let replaced = false;
    const remove = onSessionChange(() => { replaced = true; });
    try {
      if (attempt) record = await vault.save(attempt);
      else {
        // A different login may have replaced the cookie since the panel opened.
        // Check the current session before decrypting any saved financial data.
        const access = await fetchReview(0);
        if (version !== sequence.current) return;
        if (!access.ok || access.headers.get("X-Settlement-Scope") !== vault.scope) {
          setPrior(undefined);
          setRetry(null);
          setMessage("failed");
          return;
        }
      }
      if (!record) throw new Error();
      if (version !== sequence.current) return;
      const frozen = attempt ?? (await vault.open(record));
      // A remount may already have recovered this attempt. Never overwrite a
      // later record or substitute the table's current bill for the old one.
      if (version !== sequence.current) return;
      if (replaced || vault.read() !== record) throw new Error();
      dispatched = true;
      const response = await request("/api/admin/settlement", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": frozen.key,
          "X-Settlement-Scope": vault.scope,
        },
        body: frozen.body,
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok && response.status !== 409) throw new Error();
      if (response.ok && (await response.json()).resourceId !== JSON.parse(frozen.body).visitId) throw new Error();
      if (replaced) return;
      if (response.ok) reconcile();
      // A dismissed panel cannot display the outcome. Leave its exact attempt
      // for the next authorized panel to reconcile or retry with the same key.
      if (version !== sequence.current || vault.read() !== record) return;
      vault.clear(record);
      setPrior(undefined);
      if (response.ok) {
        if (!directory.active()) setConfirmedAfterDenial(true);
        showClosure(JSON.parse(frozen.body).visitId);
      } else {
        setRetry(null);
        setMessage("changed");
        blocked.current = true;
      }
    } catch {
      // The shared read lifetime outlives a dismissed sheet. Only the
      // originating sheet may change local state or retire the saved attempt.
      if (dispatched) reconcile();
      if (replaced || version !== sequence.current) return;
      const resolved = dispatched && record && attempt &&
        await verifiedZeroClose(attempt, tableId, undefined, request);
      if (resolved && vault.read() === record) reconcile();
      if (replaced || version !== sequence.current) return;
      if (!directory.active()) {
        setPrior(undefined);
        setRetry(null);
        setMessage("failed");
        return;
      }
      if (resolved && record && attempt) {
        vault.clear(record);
        showClosure(JSON.parse(attempt.body).visitId);
        return;
      }
      if (record && attempt) setPrior({ ...JSON.parse(attempt.body), label: attempt.label });
      blocked.current = !record;
      setMessage(record ? "uncertain" : "failed");
      setRetry(record);
    } finally {
      remove();
      if (sending.current === version) sending.current = null;
      if (version === sequence.current) {
        setReview(undefined);
        displayed.current = null;
        setReason("");
        setBusy(false);
      }
    }
  }

  function confirm(outcome: "paid" | "unpaid" | "zero" | "discounted", method?: Method) {
    if (!review?.eligible || busy || blocked.current || review !== displayed.current) return;
    const { visitId, generation, expectedRevision, billRevision } = review;
    const selection = outcome === "unpaid" ? null : benefit;
    const amount = selection?.net ?? review.outstanding;
    setConfirmation({
      outcome,
      detail: method ? copy[method] : outcome === "unpaid" ? reason.trim() : "",
      attempt: {
        label: review.label,
        key: createDineInIdempotencyKey(),
        body: JSON.stringify({
          tableId,
          visitId,
          generation,
          expectedRevision,
          billRevision,
          amount,
          ...(outcome === "paid" && choice === "none" && submitted ? {remove:submitted.key} : {}),
          ...(selection ? {...("tier" in selection ? {tier:selection.tier} : {choice:selection.key}), gross:selection.gross, discount:selection.discount} : {}),
          confirmed: true,
          outcome,
          ...(method ? { method } : outcome === "unpaid" ? { reason: reason.trim() } : {}),
        }),
      },
    });
  }

  async function reset(attempt?: SettlementAttempt) {
    if (sending.current || !review || blocked.current) return;
    const version = ++sequence.current;
    sending.current = version;
    setBusy(true);
    setResetMessage(undefined);
    setConfirmation(undefined);
    const url = "/api/admin/ownership/reset";
    try {
      const response = await request(
        attempt ? url : url + "?tableId=" + tableId,
        attempt
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json", "Idempotency-Key": attempt.key },
              body: attempt.body,
              signal: AbortSignal.timeout(10000),
            }
          : { cache: "no-store", signal: AbortSignal.timeout(8000) },
      );
      const context = await response.json();
      if (!directory.active()) throw new Error("Settlement session ended");
      if (version !== sequence.current) return;
      if (!attempt && response.status === 404) return setResetMessage("unowned");
      if (!response.ok && response.status !== 409) throw new Error();
      if (
        response.status === 409 ||
        (!attempt &&
          (context.tableId !== tableId ||
            context.visitId !== review.visitId ||
            context.generation !== review.generation ||
            context.expectedRevision !== review.expectedRevision))
      ) {
        setMessage("changed");
      } else if (!attempt) {
        setConfirmation({
          outcome: "reset",
          detail: "",
          attempt: {
            key: createDineInIdempotencyKey(),
            body: JSON.stringify({ ...context, confirmed: true }),
          },
        });
        return;
      } else {
        setResetMessage("resetDone");
        void refresh();
      }
      displayed.current = null;
      blocked.current = true;
      setReview(undefined);
      setReason("");
    } catch {
      if (version === sequence.current) setResetMessage("failed");
    } finally {
      if (sending.current === version) sending.current = null;
      if (version === sequence.current) setBusy(false);
    }
  }

  // A stopped layout never resumes. Like Club, bootstrap a new authenticated
  // layout on explicit reload, retaining beforeunload and encrypted attempts.
  if (expired) return (
    <div className="grid gap-3 p-5">
      {confirmedAfterDenial && <p role="status">{copy.closed}</p>}
      <p role="status" className="rounded-md bg-admin-error-bg p-3 text-admin-error">{copy.accessChanged}</p>
      <Button className="min-h-11" onClick={() => window.location.reload()}>{copy.reload}</Button>
    </div>
  );

  const confirmedAmount = confirmation?.outcome === "unpaid" ? review?.outstanding : benefit?.net ?? review?.outstanding;
  const action =
    confirmation &&
    (confirmation.outcome === "reset"
      ? c.reset
      : confirmation.outcome === "paid"
        ? c.record
        : copy[confirmation.outcome]);
  return (
    // In short sheets, scroll the bill as one document so the summary cannot crowd out the rounds.
    <section
      aria-busy={busy}
      className="flex min-h-0 flex-1 flex-col text-sm [&_.money]:whitespace-normal! [@container(height<32rem)]:flex-none [@container(height<32rem)]:[&>div]:max-h-none"
      onFocusCapture={({ currentTarget, target }) => {
        // Dialog focus restoration suppresses scrolling. The bill may have reflowed while it was open.
        if (currentTarget.contains(target) && target.matches(":focus-visible"))
          target.scrollIntoView({ block: "nearest" });
      }}
    >
      <div className="grid max-h-[35dvh] shrink-0 gap-1 overflow-y-auto border-b border-admin-line bg-admin-panel px-5 py-2">
        {review && (
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <span>
              {c.occupied}
              {startedAt !== null && visitId === review.visitId && (
                <>
                  {" "}
                  · {c.start}{" "}
                  <bdi>
                    {new Date(startedAt).toLocaleTimeString(uiLanguage, {
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: "Africa/Tunis",
                    })}
                  </bdi>
                </>
              )}
            </span>
            <strong className={review.requested ? "text-admin-attention-ink" : "font-normal text-admin-muted"}>
              {review.requested ? t.billRequested : c.noRequest}
            </strong>
          </div>
        )}
        {review === null && <p role="status">{copy.available}</p>}
        {busy && <p role="status">{c.sending}</p>}
        {!busy && receipt && (
          <div role="status" className="rounded-md p-3 font-medium bg-admin-success-bg text-admin-on">
            <p>{copy.closed}</p>
            <p>{c.released} · <bdi>{receipt.slice(0, 8)}</bdi></p>
          </div>
        )}
        {!busy && message && (
          <div
            role="status"
            className={`rounded-md p-3 font-medium ${
              message === "failed"
                  ? "bg-admin-error-bg text-admin-error"
                  : "bg-admin-attention-bg text-admin-attention-ink"
            }`}
          >
            <p>{message === "linkUnknown" ? visitMemberCopy[uiLanguage].unknown : copy[message]}</p>
          </div>
        )}
        {resetMessage && <p role="status">{resetMessage === "failed" ? copy.failed : c[resetMessage]}</p>}
      </div>
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(1rem,env(safe-area-inset-bottom))]"
        key={review?.page}
      >
        {retry ? (
          <div className="grid gap-3 py-4">
            {prior && (
              <div>
                <strong>
                  {c.previous} · {prior.label && <>{t.dineInTable(prior.label)} · </>}
                  <bdi>{prior.visitId.slice(0, 8)}</bdi>
                </strong>
                <p>
                  {copy[prior.outcome]} · <bdi className="money">{money(prior.amount)}</bdi>
                </p>
                <p dir="auto">{prior.method ? copy[prior.method] : prior.reason}</p>
              </div>
            )}
            <Button className="min-h-11" disabled={busy} onClick={() => void send()}>
              {copy.retry}
            </Button>
          </div>
        ) : review === undefined ? (
          receipt || message || resetMessage ? (
            <Button
              className="mt-4 min-h-11"
              disabled={busy}
              onClick={() => {
                setResetMessage(undefined);
                void read(resumePage.current);
              }}
            >
              {copy.review}
            </Button>
          ) : (
            <p role="status" className="py-4">
              {t.tablesLoading}
            </p>
          )
        ) : (
          review && (
            <>
              {review.membership !== false && (
                <VisitMember key={review.visitId + ":" + review.expectedRevision} review={review} busy={busy}
                  ownsReview={() => !sending.current && displayed.current?.visitId === review.visitId &&
                    displayed.current.expectedRevision === review.expectedRevision &&
                    displayed.current.generation === review.generation &&
                    displayed.current.billRevision === review.billRevision}
                  link={linkMember} stale={() => stopReview("changed")} />
              )}
              {review.rounds.map((round) => (
                <section className="border-b border-admin-line py-4" key={round.number}>
                  <h3 className="mb-3 flex flex-wrap justify-between gap-1 font-sans text-sm font-semibold">
                    {copy.round} {round.number}
                    <span className={round.status === "pending" ? "text-admin-attention-ink" : "text-admin-muted"}>
                      {t.dineInStatus[round.status as keyof typeof t.dineInStatus]}
                    </span>
                  </h3>
                  {round.items.map((item, index) => (
                    <div key={index} className="mt-2 flex flex-wrap items-baseline justify-between gap-x-2">
                      <div className="min-w-0 flex-[1_1_9rem]">
                        <bdi className="font-medium">{item.name}</bdi>
                        {item.options.map((option, i) => (
                          <div key={i} className="text-admin-muted">
                            {option.name} +<bdi className="money">{money(option.price)}</bdi>
                          </div>
                        ))}
                        <div className="text-admin-muted">
                          <bdi>
                            {item.quantity} × <span className="money">{money(item.unit)}</span>
                          </bdi>
                        </div>
                      </div>
                      <span className="ms-auto">
                        <bdi className="money font-semibold">{money(item.total)}</bdi>
                      </span>
                    </div>
                  ))}
                </section>
              ))}
              <div className="flex flex-wrap gap-2">
                {review.page > 0 && (
                  <Button
                    className="mt-3 min-h-11"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void read(review.page - 1)}
                  >
                    {copy.previous}
                  </Button>
                )}
                {(review.page + 1) * 10 < review.count && (
                  <Button
                    className="mt-3 min-h-11"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void read(review.page + 1)}
                  >
                    {copy.next}
                  </Button>
                )}
              </div>
              <details className="mt-3">
                <summary className="cursor-pointer py-3 font-medium">{c.reset}</summary>
                <p>{c.resetHelp}</p>
                <Button className="mt-2 min-h-11" variant="outline" disabled={busy} onClick={() => void reset()}>
                  {c.reset}
                </Button>
              </details>
              {review.eligible && review.outstanding > 0 && (
                <details>
                  <summary className="cursor-pointer py-3 font-medium">{copy.unpaid}</summary>
                  <label className="my-2 grid min-w-0 gap-2">
                    {copy.reason}
                    <Input
                      dir="auto"
                      className="min-h-11 w-full min-w-0 rounded-md border border-admin-muted bg-admin-surface px-3 py-2 text-base text-admin-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-admin-accent"
                      disabled={busy}
                      maxLength={500}
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                    />
                  </label>
                  <Button
                    className="min-h-11"
                    variant="outline"
                    disabled={busy || !reason.trim()}
                    onClick={() => confirm("unpaid")}
                  >
                    {copy.unpaid}
                  </Button>
                </details>
              )}
            </>
          )
        )}
      </div>
      {review && (
        <div className="grid auto-rows-max grid-cols-1 max-h-[48dvh] shrink-0 gap-2 overflow-y-auto border-t border-admin-line bg-admin-panel px-[min(1.25rem,20px)] pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="flex flex-wrap justify-between gap-x-2">
            {t.dineInStatus.pending}
            <bdi className="money">{money(review.pending)}</bdi>
          </div>
          <div className="flex flex-wrap justify-between gap-x-2">
            {copy.accepted}
            <bdi className="money">{money(review.accepted)}</bdi>
          </div>
          {review.rewards?.map((r,index)=>(
            <label key={r.key} className="flex min-h-12 cursor-pointer items-center gap-3 border-b py-2 text-sm">
              <input type="radio" name="reward" checked={choice===r.key} disabled={busy}
                onChange={()=>{setChoice(r.key); setApplyTier(false)}} />
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                {r.submitted && <strong className="block text-admin-accent">{labels.member}</strong>}
                {labels[r.reward.origin]} · <bdi>{r.reward.labels?.[uiLanguage] && <>{r.reward.labels[uiLanguage]} · </>}
                  {r.reward.kind==="fixed" ? money(r.reward.value!) :
                  r.reward.kind==="percent" ? r.reward.value!/100+"%" : labels[r.reward.kind]}</bdi>
                {r.name && <span className="block"><bdi>#{index+1} · {r.quantity} × {r.name} {r.options?.join(", ")} · {money(r.unit!)}</bdi>
                  <small className="block">{labels.unit} · {r.reward.extras ? labels.extras : labels.base}</small></span>}
              </span>
              <bdi className="money">−{money(r.discount)}</bdi>
            </label>
          ))}
          {submitted && <label className="flex min-h-12 cursor-pointer items-center gap-3 border-b py-2 text-sm">
            <input type="radio" name="reward" checked={choice==="none"} disabled={busy}
              onChange={()=>{setChoice("none");setApplyTier(false)}} />
            <span>{labels.none}<small className="block">{labels.release}</small></span>
            <bdi className="money ms-auto">{money(0)}</bdi>
          </label>}
          {selected && !selected.submitted && <Button variant="unstyled" type="button" disabled={busy} className="min-h-11 underline"
            onClick={()=>setChoice(review.rewards.find(r=>r.submitted)?.key??"")}>{labels.remove}</Button>}
          {review.offer && (
            <label className="flex min-h-11 cursor-pointer flex-wrap items-center gap-2 text-admin-accent">
              <input type="checkbox" checked={applyTier} disabled={busy}
                onChange={event => {setApplyTier(event.target.checked); setChoice(event.target.checked ? "" : review.rewards?.find(r=>r.submitted)?.key ?? "")}} />
              {copy.tier}
              <bdi className="money ms-auto">−{money(review.offer.discount)}</bdi>
            </label>
          )}
          <strong aria-live="polite" className="flex flex-wrap items-baseline justify-between gap-x-2 border-t border-admin-line pt-2 text-lg">
            {copy.outstanding}
            <bdi className="money ms-auto max-w-full text-end text-2xl leading-tight">{money(benefit?.net ?? review.outstanding)}</bdi>
          </strong>
          {!review.eligible ? (
            <p
              role="status"
              className="flex flex-wrap justify-between bg-admin-attention-bg p-3 text-admin-attention-ink"
            >
              {copy.unfinished} · {review.unfinished}
              <Link prefetch={false} href="/admin/orders" className="font-semibold underline">
                {t.navOrders}
              </Link>
            </p>
          ) : benefit?.net === 0 ? (
            <Button className="min-h-11" disabled={busy} onClick={() => confirm("discounted")}>
              {copy.discounted}
            </Button>
          ) : review.outstanding === 0 ? (
            <Button className="min-h-11" disabled={busy} onClick={() => confirm("zero")}>
              {copy.zero}
            </Button>
          ) : (
            <fieldset className="min-w-0">
              <legend className="mb-2">{c.method}</legend>
              <div className="flex flex-wrap gap-2">
                {(["cash", "card", "other"] as const).map((method) => (
                  <Button
                    className="min-h-11 flex-auto"
                    key={method}
                    disabled={busy}
                    onClick={() => confirm("paid", method)}
                  >
                    {copy[method]}
                  </Button>
                ))}
              </div>
            </fieldset>
          )}
        </div>
      )}
      <Dialog
        open={!!confirmation}
        onOpenChange={(open) => {
          if (!open) setConfirmation(undefined);
        }}
      >
        {confirmation && review && (
          <DialogContent
            lang={uiLanguage}
            dir={uiLanguage === "ar" ? "rtl" : "ltr"}
            initialFocus={cancel}
            showCloseButton={false}
            className="grid-cols-1 bg-admin-surface font-sans text-admin-ink max-sm:max-w-[calc(100%-32px)] max-sm:p-[min(1rem,16px)] sm:max-w-md"
          >
            <DialogTitle className="font-sans text-lg">
              {t.dineInTable(review.label)} · {confirmation.outcome === "reset" ? c.reset : copy[confirmation.outcome]}
            </DialogTitle>
            <DialogDescription>
              {c.visit} · <bdi>{review.visitId.slice(0, 8)}</bdi>
            </DialogDescription>
            {confirmation.outcome === "reset" ? (
              <p>{c.resetHelp}</p>
            ) : (
              <div>
                <bdi className="money text-xl font-semibold whitespace-normal!">{money(confirmedAmount ?? 0)}</bdi>
                {choice==="none" && submitted && confirmation.outcome==="paid" && (
                  <p>{labels[submitted.reward.origin]} · {labels.release} {copy.discount} <bdi>{money(submitted.discount)} → {money(0)}</bdi></p>
                )}
                {benefit && confirmation.outcome !== "unpaid" && (
                  <p>{copy.gross} <bdi>{money(benefit.gross)}</bdi> · {copy.discount} <bdi>{money(benefit.discount)}</bdi></p>
                )}
                <p dir="auto">{confirmation.detail}</p>
              </div>
            )}
            <Button ref={cancel} variant="outline" className="min-h-11" onClick={() => setConfirmation(undefined)}>
              {c.cancel}
            </Button>
            <Button
              className="min-h-11 max-sm:px-2"
              disabled={busy}
              onClick={() =>
                confirmation.outcome === "reset" ? void reset(confirmation.attempt) : void send(confirmation.attempt)
              }
            >
              <span className="min-w-0">
                {action} · {t.dineInTable(review.label)}
                {confirmation.outcome !== "reset" && (
                  <>
                    {" "}
                    · <bdi className="money whitespace-normal!">{money(confirmedAmount ?? 0)}</bdi>
                    {confirmation.outcome === "paid" && <> · {confirmation.detail}</>}
                  </>
                )}
              </span>
            </Button>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}
