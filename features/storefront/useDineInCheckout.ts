"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useWallet } from "./useWallet";
import { customerPollDelay, failureDelay, retryDelay } from "./customer-polling";
import type { readBill } from "../orders/session";
import type { CartItem, MenuItem } from "../../lib/types";
import { saveTrackingCapability } from "./order-tracking";
import {
  cartFromDineInPayload,
  canCreateNewDineInSubmission,
  canSubmitWithPendingState,
  acknowledgeDineInSubmission,
  createDineInIdempotencyKey,
  createDineInOrderPayload,
  createPendingDineInSubmission,
  getDineInStorage,
  loadDineInCart,
  readCartSnapshot,
  consumeSubmittedCart,
  recoverAcceptedOrder,
  isRegisteredTableToken,
  dineInOrderSessionHistoryKey,
  loadDineInOrderSessionHistory,
  rememberDineInOrderInSession,
  markPendingDineInTerminal,
  postDineInSubmission,
  pendingDineInStorageKey,
  reconcilePendingDineInSubmission,
  removePendingDineInSubmission,
  releaseAcknowledgedDineInOrder,
  saveDineInCart,
  savePendingDineInSubmission,
  sameSubmission,
  withDineInTableLock,
  type PendingDineInStorageState,
  type PendingDineInSubmission,
  type DineInOrderSessionReference,
} from "./dine-in-order";

export interface DineInReceipt {
  visitTag?: string;
  orderId: string;
  trackingToken: string;
  status: string;
  createdAt: number;
}

export type DineInPendingStatus = "loading" | "none" | "retryable" | "terminal-conflict" | "completed" | "unknown";

export type DineInSubmitState =
  | { kind: "idle" }
  | { kind: "submitting"; retry: boolean }
  | { kind: "error"; reason: "ownership-changed" | "intake-disabled" | "unavailable" | "idempotency-conflict" | "catalog-not-ready" | "invalid" | "rate-limit" | "table-unavailable" | "network" | "server" | "storage" | "terminal-storage" | "coordination" | "operation-changed" };

interface CheckoutState {
  ownerToken: string;
  ready: boolean;
  pendingStatus: DineInPendingStatus;
  refusedCleanup?: boolean;
  pending: PendingDineInSubmission | null;
  completedOrderId: string | null;
  customerName: string;
  notes: string;
  receipt: DineInReceipt | null;
  // Kept only in the submitting tab after its retry slot has been released.
  releasedReceipt?: DineInReceipt;
  receiptOperation: PendingDineInSubmission | null;
  receiptAcknowledged: boolean;
  receiptAckError: boolean;
  orderHistory: DineInOrderSessionReference[];
  submitState: DineInSubmitState;
}

function emptyState(ownerToken: string): CheckoutState {
  return {
    ownerToken,
    ready: false,
    pendingStatus: "loading",
    pending: null,
    completedOrderId: null,
    customerName: "",
    notes: "",
    receipt: null,
    receiptOperation: null,
    receiptAcknowledged: false,
    receiptAckError: false,
    orderHistory: [],
    submitState: { kind: "idle" },
  };
}

function persistTrackingCapability(orderId: string, token: string): boolean {
  try {
    return typeof window !== "undefined" && saveTrackingCapability(window.localStorage, orderId, token);
  } catch {
    return false;
  }
}

function stateForStorage(ownerToken: string, stored: PendingDineInStorageState): CheckoutState {
  const state = { ...emptyState(ownerToken), ready: true };
  switch (stored.kind) {
    case "none":
      return { ...state, pendingStatus: "none" };
    case "retryable":
      // Pre-visit attempts have no authority. Allow explicit discard, never replay or rebind.
      if (!stored.operation.payload.claim) return {
        ...state, pendingStatus: "terminal-conflict", pending: stored.operation,
        submitState: { kind: "error", reason: "ownership-changed" },
      };
      return {
        ...state,
        pendingStatus: "retryable",
        pending: stored.operation,
        customerName: stored.operation.payload.customerName ?? "",
        notes: stored.operation.payload.notes ?? "",
      };
    case "terminal-conflict":
      return {
        ...state,
        pendingStatus: "terminal-conflict",
        pending: stored.operation,
        customerName: stored.operation.payload.customerName ?? "",
        notes: stored.operation.payload.notes ?? "",
        submitState: { kind: "error", reason: "idempotency-conflict" },
      };
    case "completed":
      return { ...state, pendingStatus: "completed", completedOrderId: stored.orderId };
    case "unknown":
      return {
        ...state,
        pendingStatus: "unknown",
        submitState: { kind: "idle" },
      };
  }
}

export function useDineInCheckout({
  tableToken,
  menuItems,
  cart,
  setCart,
  storefrontReady,
  cartUnsaved = false,
  submitOperation = postDineInSubmission,
}: {
  tableToken: string;
  menuItems: MenuItem[];
  cart: CartItem[];
  setCart: (cart: CartItem[]) => void;
  storefrontReady: boolean;
  cartUnsaved?: boolean;
  submitOperation?: typeof postDineInSubmission;
}) {
  const [state, setState] = useState<CheckoutState>(() => emptyState(tableToken));
  const [context, setContext] = useState<{
    token: string; state: string; claim?: string; account?: string; visitTag?: string; session?: Awaited<ReturnType<typeof readBill>>;
    previousClaim?: string; restart?: string; recoverable?: boolean; orderingEnabled?: boolean;
  } | null>(null);
  const sequence = useRef(0);
  const page = useRef(0);
  const retryAt = useRef(0);
  const failures = useRef(0);
  const schedule = useRef<(delay: number) => void>(() => {});
  const reading = useRef(false);
  const quietUntil = useRef(0);
  const observed = context?.token === tableToken ? context : null;
  const storageReadGeneration = useRef(0);
  const activeState = state.ownerToken === tableToken ? state : emptyState(tableToken);
  // An accepted receipt cannot place a fresh order. Its new seat proof
  // becomes a wallet consumer only when the next round can actually begin.
  const receiptOnly = activeState.receipt || activeState.completedOrderId;
  const wallet = useWallet({tableToken,account:observed?.account,claim:receiptOnly ? undefined : observed?.claim},cart,menuItems);
  const acceptedReward = wallet.accepted;
  const ready = activeState.ready && storefrontReady;

  const updateOwnedState = useCallback((ownerToken: string, update: (current: CheckoutState) => CheckoutState) => {
    setState((current) => current.ownerToken === ownerToken ? update(current) : current);
  }, []);

  const applyStorageState = useCallback((ownerToken: string, stored: PendingDineInStorageState, preserveUnknownEmpty: boolean) => {
    updateOwnedState(ownerToken, (current) => {
      // A definite refusal can unlock only after its storage slot is clear.
      // A different operation always takes precedence over the local draft.
      if (current.refusedCleanup && current.pending) {
        if (stored.kind === "unknown" ||
          (stored.kind === "retryable" && sameSubmission(current.pending, stored.operation))) return current;
        if (stored.kind === "none")
          return { ...current, refusedCleanup: false, pendingStatus: "none", pending: null };
      }
      if (stored.kind === "completed" && current.receipt?.orderId === stored.orderId)
        return {
          ...current,
          pendingStatus: "completed",
          pending: null,
          receiptOperation: null,
          completedOrderId: stored.orderId,
          receiptAcknowledged: true,
          receiptAckError: false,
        };
      if (stored.kind === "none" && preserveUnknownEmpty && current.pendingStatus !== "none")
        return { ...current, pendingStatus: "unknown", submitState: { kind: "error", reason: "server" } };
      return {
        ...stateForStorage(ownerToken, stored),
        orderHistory: current.orderHistory,
        releasedReceipt: stored.kind === "completed" ? undefined : current.releasedReceipt,
      };
    });
    if (stored.kind === "retryable" || stored.kind === "terminal-conflict")
      setCart(cartFromDineInPayload(stored.operation.payload));
    else if (stored.kind === "completed") setCart([]);
  }, [setCart, updateOwnedState]);

  const refreshContext = useCallback(async (reason: "auto" | "review" | "update" = "auto", target?: number, restart?: string, periodic = false) => {
    if (!isRegisteredTableToken(tableToken) || document.hidden) return;
    // Foreground events often arrive together. Only explicit navigation or a
    // mutation can supersede a read that may already be holding the table lock.
    if (reason === "auto" && (reading.current || Date.now() < quietUntil.current)) return;
    if (reason === "auto" && !navigator.onLine) return;
    // Spread automatic arrivals. An explicit reconciliation starts a full interval.
    schedule.current(customerPollDelay(reason === "auto" && !periodic));
    reading.current = true;
    const version = ++sequence.current;
    if (target !== undefined) page.current = target;
    try {
      if (!navigator.onLine || Date.now() < retryAt.current) throw new Error("Context unavailable");
      return await withDineInTableLock(tableToken, async () => {
        if (version !== sequence.current) return;
        if (Date.now() < retryAt.current) throw new Error("Context throttled");
        const storage = restart ? getDineInStorage() : null;
        let stored = restart ? await reconcilePendingDineInSubmission(storage, tableToken) : null;
        if (stored?.kind === "unknown") return false;
        const readContext = (completed?: string, pendingKey?: string) => {
          const headers = new Headers({ "Content-Type": "application/json" });
          if (pendingKey) {
            headers.set("Idempotency-Key", pendingKey);
            headers.set("X-ClickMenu-Prepare", "1");
          }
          return fetch("/api/dine-in/context", {
            method: "POST", headers,
            body: JSON.stringify({ tableToken, page: page.current, restart, completed }), signal: AbortSignal.timeout(10000),
          });
        };
        let response = await readContext(stored?.kind === "completed" ? stored.orderId : undefined,
          stored?.kind === "retryable" ? stored.operation.idempotencyKey : undefined);
        if (restart && storage && stored?.kind === "retryable" && response.ok) {
          const check = await response.clone().json();
          if (version !== sequence.current) return;
          if (check.paid === true && check.restart === restart && check.submitted === true) {
            // Read-only exact replay while the original HttpOnly proof still exists.
            // A reload after the atomic debit can finish via recoverAcceptedOrder.
            const { operation } = stored;
            const { receipt } = await submitOperation(operation, fetch, restart);
            if (!receipt || version !== sequence.current ||
                !persistTrackingCapability(receipt.orderId, receipt.trackingToken)) return false;
            await consumeSubmittedCart(storage, tableToken, operation, receipt.orderId, receipt.createdAt);
            const history = await rememberDineInOrderInSession(storage, tableToken, { orderId: receipt.orderId, createdAt: receipt.createdAt });
            if (!history.some(row => row.orderId === receipt.orderId) ||
                !await acknowledgeDineInSubmission(storage, tableToken, operation, receipt.orderId)) return false;
            if (version !== sequence.current) return;
            stored = { kind: "completed", orderId: receipt.orderId };
            updateOwnedState(tableToken, current => ({ ...current, orderHistory: history }));
            response = await readContext(receipt.orderId);
          }
        }
        if (!response.ok) {
          const delay = retryDelay(response);
          if (delay) retryAt.current = Math.max(retryAt.current, Date.now() + delay);
          if (response.status === 409 && version === sequence.current) page.current = 0;
          throw new Error("Context unavailable");
        }
        const { state, claim, account, session, orderingEnabled, paid, recoverable, restart: marker, restarted, submitted } = await response.json();
        if (version !== sequence.current) return;
        if ((paid !== undefined && typeof paid !== "boolean") ||
            (paid && (typeof marker !== "string" || !/^[a-f0-9]{64}$/.test(marker))))
          throw new Error("Invalid payment confirmation");
        if (restart && !paid && state !== "other" &&
            (!["available", "unowned", "owner"].includes(state) || typeof claim !== "string" || !/^[a-f0-9]{64}$/.test(claim)))
          return false;
        if (restart && storage && stored && !paid) {
          // The table lock spans the authoritative check and local cleanup. A
          // competing restart or replacement owner only causes a storage reread.
          if (restarted === true && submitted === true && state === "available") {
            if (stored.kind === "retryable") {
              await consumeSubmittedCart(storage, tableToken, stored.operation);
              await removePendingDineInSubmission(storage, tableToken, { kind: "pending", operation: stored.operation }, "abandon");
            } else if (stored.kind === "completed") {
              await removePendingDineInSubmission(storage, tableToken, stored, "new-order");
            }
          }
          const latest = await reconcilePendingDineInSubmission(storage, tableToken);
          const draft = await loadDineInCart(storage, tableToken);
          if (version !== sequence.current) return;
          applyStorageState(tableToken, latest, false);
          if (latest.kind === "none") setCart(draft);
        }
        // Every bill page carries the same opaque visit marker across owner
        // transfers. Missing evidence hides the shortcut without retiring it.
        const tag = session && response.headers.get("X-ClickMenu-Visit");
        const visitTag = tag && /^[a-f0-9]{64}$/.test(tag) ? tag : undefined;
        if (paid || state === "available" || restarted || visitTag) {
          updateOwnedState(tableToken, current => current.releasedReceipt &&
            (paid || state === "available" || restarted || visitTag !== current.releasedReceipt.visitTag)
            ? { ...current, releasedReceipt: undefined } : current);
        }
        failures.current = 0;
        setContext(current => {
          // Focus/reconnect must not turn a stale cart into a new claim.
          const previousClaim = current?.claim ?? current?.previousClaim;
          if (paid === true) return { token: tableToken, state: "paid", restart: marker, recoverable: recoverable === true, previousClaim };
          if (reason !== "review" && !restart && current?.token === tableToken && previousClaim && (previousClaim !== claim || current.account !== account || current.state === "changed"))
            return { token: tableToken, state: claim ? "changed" : state, session, visitTag, previousClaim };
          return { token: tableToken, state, claim, account, session, visitTag, orderingEnabled };
        });
        return !paid;
      });
    } catch {
      if (version !== sequence.current) return;
      const throttled = Date.now() < retryAt.current;
      if (throttled) schedule.current(retryAt.current - Date.now());
      else if (navigator.onLine) schedule.current(failureDelay(++failures.current));
      if (restart) return false;
      setContext(current => {
        // A suppressed poll has no new evidence about the retired proof.
        if (current?.token === tableToken && current.restart && throttled) return current;
        if (current?.token === tableToken && current.state === "unavailable") return current;
        if (current?.token !== tableToken) return { token: tableToken, state: "unavailable" };
        // A failed read cannot satisfy an outstanding ownership review.
        return { token: tableToken, state: current.state === "changed" ? "changed" : "unavailable",
          previousClaim: current.claim ?? current.previousClaim, account: current.account };
      });
    } finally {
      if (version === sequence.current) {
        reading.current = false;
        quietUntil.current = navigator.onLine ? Math.min(Date.now() + 2000, retryAt.current > Date.now() ? retryAt.current : Infinity) : 0;
      }
    }
  }, [applyStorageState, setCart, submitOperation, tableToken, updateOwnedState]);

  useEffect(() => {
    if (!isRegisteredTableToken(tableToken)) return;
    const requests = sequence;
    page.current = 0;
    let lastActive = Date.now();
    let timer: number;
    failures.current = 0;
    schedule.current = (delay) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (document.hidden || !navigator.onLine || Date.now() - lastActive >= 300000) return;
        const remaining = Math.max(retryAt.current, quietUntil.current) - Date.now();
        if (remaining > 0) schedule.current(remaining);
        else if (reading.current) schedule.current(2000);
        else void refreshContext("auto", undefined, undefined, true);
      }, Math.min(delay, 2_147_483_647));
    };
    const refresh = () => {
      lastActive = Date.now();
      if (!document.hidden) void refreshContext();
      else {
        sequence.current++;
        reading.current = false;
        quietUntil.current = 0;
        setContext(current => current && { ...current, session: undefined });
      }
    };
    const activity = () => {
      if (Date.now() - lastActive >= 300000) refresh();
      lastActive = Date.now();
    };
    refresh();
    const invalidate = (event?: Event) => {
      sequence.current++;
      reading.current = false;
      quietUntil.current = 0;
      setContext(current => current && (event?.type === "offline" || current.state === "changed" ? { ...current, session: undefined } : { token: current.token, state: "unavailable",
        previousClaim: current.claim ?? current.previousClaim, account: current.account }));
    };
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) { invalidate(); refresh(); }
    };
    const changeAccount = () => { invalidate(); refresh(); };
    let club: BroadcastChannel | undefined;
    try {
      club = new BroadcastChannel("cm-club");
      club.onmessage = changeAccount;
    } catch { /* Visibility restoration still validates the claim. */ }
    window.addEventListener("offline", invalidate);
    window.addEventListener("pagehide", invalidate);
    window.addEventListener("pageshow", restored);
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    document.addEventListener("pointerdown", activity);
    document.addEventListener("keydown", activity);
    return () => {
      requests.current++;
      reading.current = false;
      quietUntil.current = 0;
      schedule.current = () => {};
      window.clearTimeout(timer);
      club?.close();
      window.removeEventListener("offline", invalidate);
      window.removeEventListener("pagehide", invalidate);
      window.removeEventListener("pageshow", restored);
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      document.removeEventListener("pointerdown", activity);
      document.removeEventListener("keydown", activity);
    };
  }, [refreshContext, tableToken]);

  useEffect(() => {
    if (!storefrontReady || !isRegisteredTableToken(tableToken)) return;
    let live = true;
    const generation = ++storageReadGeneration.current;
    const storage = getDineInStorage();
    void withDineInTableLock(tableToken, async () => {
      let stored = await reconcilePendingDineInSubmission(storage, tableToken);
      if (storage && stored.kind === "retryable") {
        const orderId = await recoverAcceptedOrder(storage, tableToken, stored.operation);
        if (orderId) stored = { kind: "completed", orderId };
      }
      const orderHistory = await loadDineInOrderSessionHistory(storage, tableToken);
      if (live && generation === storageReadGeneration.current) {
        // Menu refresh re-enters initialization. Preserve editable fields only
        // for the same table and an empty submission slot on both sides.
        if (stored.kind === "none") {
          updateOwnedState(tableToken, current => current.refusedCleanup
            ? { ...current, refusedCleanup: false, pendingStatus: "none", pending: null, orderHistory }
            : current.pendingStatus === "none"
            ? { ...current, orderHistory, submitState: { kind: "idle" } }
            : { ...stateForStorage(tableToken, stored), orderHistory, releasedReceipt: current.releasedReceipt });
        } else {
          applyStorageState(tableToken, stored, false);
          updateOwnedState(tableToken, current => ({ ...current, orderHistory }));
        }
      }
    }).catch(() => {
      if (live && generation === storageReadGeneration.current)
        updateOwnedState(tableToken, (current) => ({ ...current, pendingStatus: "unknown", submitState: { kind: "error", reason: "coordination" } }));
    });
    return () => { live = false; storageReadGeneration.current += 1; };
  }, [applyStorageState, storefrontReady, tableToken, updateOwnedState]);

  // A storage event reveals only that the hashed table record changed. The new
  // tab re-reads that record and never broadcasts personal data or a receipt.
  useEffect(() => {
    if (!storefrontReady || !isRegisteredTableToken(tableToken)) return;
    let live = true;
    let expectedKey = "";
    let expectedHistoryKey = "";
    void pendingDineInStorageKey(tableToken).then((key) => {
      if (!live) return;
      expectedKey = key;
    }).catch(() => {});
    void dineInOrderSessionHistoryKey(tableToken).then((key) => {
      if (!live) return;
      expectedHistoryKey = key;
    }).catch(() => {});
    const onStorage = (event: StorageEvent) => {
      if (event.key === expectedHistoryKey && expectedHistoryKey) {
        void loadDineInOrderSessionHistory(getDineInStorage(), tableToken).then((orderHistory) => {
          if (live) updateOwnedState(tableToken, (current) => ({ ...current, orderHistory }));
        });
        return;
      }
      if (!expectedKey || event.key !== expectedKey) return;
      const ownerToken = tableToken;
      // A sibling can release its accepted order before our lock is granted.
      // A completion notice can retire a shortcut, never confer one.
      if (event.newValue) {
        try {
          const marker = JSON.parse(event.newValue);
          if (marker?.state === "completed" && typeof marker.orderId === "string") {
            updateOwnedState(ownerToken, current => current.releasedReceipt &&
              current.releasedReceipt.orderId !== marker.orderId
              ? { ...current, releasedReceipt: undefined } : current);
          }
        } catch { /* Reconcile malformed storage under the lock below. */ }
      }
      const generation = ++storageReadGeneration.current;
      void withDineInTableLock(ownerToken, async () => {
        const stored = await reconcilePendingDineInSubmission(getDineInStorage(), ownerToken);
        if (live && generation === storageReadGeneration.current) applyStorageState(ownerToken, stored, true);
      }).catch(() => {
        if (live && generation === storageReadGeneration.current)
          updateOwnedState(ownerToken, (current) => ({ ...current, pendingStatus: "unknown", submitState: { kind: "error", reason: "coordination" } }));
      });
    };
    window.addEventListener("storage", onStorage);
    return () => {
      live = false;
      window.removeEventListener("storage", onStorage);
    };
  }, [applyStorageState, storefrontReady, tableToken, updateOwnedState]);

  const send = useCallback(async (ownerToken: string, operation: PendingDineInSubmission, retry: boolean) => {
    updateOwnedState(ownerToken, (current) => ({ ...current, submitState: { kind: "submitting", retry } }));
    const result = !navigator.onLine
      ? { receipt: null, error: "network" as const }
      : await submitOperation(operation);
    if (!result.receipt) {
      if (result.error === "ownership-changed" || result.error === "intake-disabled") void refreshContext("update");
      // These responses refuse a fresh order after the server checks for a replay.
      // Keep the editable draft. Transport failures must retain the exact request.
      if (result.error === "invalid" || result.error === "catalog-not-ready" || result.error === "intake-disabled") {
        const storage = getDineInStorage();
        const removed = await removePendingDineInSubmission(storage, ownerToken, { kind: "pending", operation }, "abandon");
        if (removed !== "removed") {
          const reconciled = await reconcilePendingDineInSubmission(storage, ownerToken);
          if (reconciled.kind === "unknown" ||
            (reconciled.kind === "retryable" && sameSubmission(operation, reconciled.operation))) {
            updateOwnedState(ownerToken, current => current.pending && sameSubmission(current.pending, operation)
              ? { ...current, refusedCleanup: true, pendingStatus: "unknown",
                  submitState: { kind: "error", reason: result.error } }
              : current);
            return;
          }
          if (reconciled.kind !== "none") {
            applyStorageState(ownerToken, reconciled, false);
            return;
          }
          // Cleanup resumed successfully. Keep the same fields and refusal
          // feedback as a successful first cleanup.
        }
        if (storage) setCart(await loadDineInCart(storage, ownerToken));
        updateOwnedState(ownerToken, current => ({
          ...current, pendingStatus: "none", pending: null,
          submitState: { kind: "error", reason: result.error },
        }));
        return;
      }
      if (result.error === "idempotency-conflict") {
        const storage = getDineInStorage();
        const persisted = await markPendingDineInTerminal(storage, ownerToken, operation);
        updateOwnedState(ownerToken, (current) => persisted
          ? {
              ...current,
              pendingStatus: "terminal-conflict",
              pending: { ...operation, disposition: "terminal-conflict" },
              submitState: { kind: "error", reason: "idempotency-conflict" },
            }
          : { ...current, pendingStatus: "unknown", submitState: { kind: "error", reason: "terminal-storage" } });
        return;
      }
      updateOwnedState(ownerToken, (current) => ({ ...current, submitState: { kind: "error", reason: result.error } }));
      return;
    }

    acceptedReward(operation.payload.hold);
    // Server acceptance is final even when local storage fails. Keep the
    // frozen operation until acknowledgement can finish the same cleanup.
    const storage = getDineInStorage();
    persistTrackingCapability(result.receipt.orderId, result.receipt.trackingToken);
    let cleanupFailed = !storage;
    if (storage) {
      try { await consumeSubmittedCart(storage, ownerToken, operation, result.receipt.orderId, result.receipt.createdAt); }
      catch { cleanupFailed = true; }
    }
    void refreshContext("review", 0);

    updateOwnedState(ownerToken, (current) => ({
      ...current,
      pendingStatus: "retryable",
      pending: operation,
      completedOrderId: result.receipt.orderId,
      receipt: result.receipt,
      releasedReceipt: undefined,
      receiptOperation: operation,
      receiptAcknowledged: false,
      receiptAckError: cleanupFailed,
      submitState: { kind: "idle" },
    }));

    const history = await rememberDineInOrderInSession(storage, ownerToken, {
      orderId: result.receipt.orderId, createdAt: result.receipt.createdAt,
    }).catch(() => null);
    if (history) updateOwnedState(ownerToken, current => ({ ...current, orderHistory: history }));
  }, [applyStorageState, refreshContext, setCart, acceptedReward, submitOperation, updateOwnedState]);

  const transferredReceipt = observed?.state === "other" && observed.session && observed.visitTag &&
    observed.visitTag === activeState.releasedReceipt?.visitTag && activeState.pendingStatus === "none"
    ? activeState.releasedReceipt : undefined;
  const acknowledgeReceipt = useCallback(async () => {
    if (transferredReceipt) {
      // The cart has already been released. Never write another completion
      // marker over a newer round belonging to this or a sibling tab.
      updateOwnedState(tableToken, current => current.releasedReceipt === transferredReceipt
        ? { ...current, releasedReceipt: undefined } : current);
      return;
    }
    const receipt = activeState.receipt;
    const operation = activeState.receiptOperation;
    if (!receipt || !operation || activeState.ownerToken !== tableToken || activeState.receiptAcknowledged) return;
    try {
      persistTrackingCapability(receipt.orderId, receipt.trackingToken);
      await withDineInTableLock(tableToken, async () => {
        const acknowledged = await acknowledgeDineInSubmission(
          getDineInStorage(), tableToken, operation, receipt.orderId,
        );
        if (!acknowledged) {
          updateOwnedState(tableToken, (current) => ({ ...current, receiptAckError: true }));
          return;
        }
        updateOwnedState(tableToken, (current) => {
          if (current.receipt?.orderId !== receipt.orderId ||
            current.receiptOperation?.idempotencyKey !== operation.idempotencyKey ||
            current.receiptOperation?.payloadJson !== operation.payloadJson) return current;
          return {
            ...current,
            pendingStatus: "completed",
            pending: null,
            receiptOperation: null,
            receiptAcknowledged: true,
            receiptAckError: false,
            submitState: { kind: "idle" },
          };
        });
        setCart([]);
      });
    } catch {
      updateOwnedState(tableToken, (current) => ({ ...current, receiptAckError: true }));
    }
  }, [activeState, setCart, tableToken, transferredReceipt, updateOwnedState]);

  const submitting = useRef(false);
  const rewardBlocked = wallet.blocked;
  const rewardHold = wallet.selected ? wallet.draft?.token : undefined;
  const submit = useCallback(async (intent: "place" | "retry") => {
    // Bind this click to the operation shown before waiting for another tab.
    const reviewed = activeState.pending;
    if ((intent === "place" && cartUnsaved) || submitting.current || (intent === "retry") !== Boolean(reviewed)) return;
    if (observed?.state === "other" || (reviewed && !reviewed.payload.claim) ||
        (!reviewed && (!observed?.claim || observed.orderingEnabled !== true))) return;
    if (!ready || !canSubmitWithPendingState(activeState.pendingStatus) ||
      activeState.submitState.kind === "submitting" || activeState.receipt) return;
    if (activeState.submitState.kind === "error" &&
      (activeState.submitState.reason === "idempotency-conflict" || activeState.submitState.reason === "table-unavailable")) return;

    submitting.current = true;
    updateOwnedState(tableToken, (current) => ({ ...current, submitState: { kind: "submitting", retry: intent === "retry" } }));
    try {
      await withDineInTableLock(tableToken, async () => {
        // Always re-read after acquiring the cross-tab lock; state observed before
        // waiting may have been replaced by another tab's submission.
        const storage = getDineInStorage();
        const stored = await reconcilePendingDineInSubmission(storage, tableToken);
        if (stored.kind !== "none") {
          applyStorageState(tableToken, stored, false);
          if (stored.kind === "retryable" && reviewed && sameSubmission(reviewed, stored.operation))
            await send(tableToken, stored.operation, true);
          return;
        }
        if (reviewed || !canCreateNewDineInSubmission(activeState.pendingStatus)) {
          applyStorageState(tableToken, { kind: "unknown", reason: "read-failed" }, false);
          return;
        }

        const payload = createDineInOrderPayload(tableToken, observed?.account ? "" : activeState.customerName, activeState.notes, cart, menuItems);
        if (!payload.payload) {
          updateOwnedState(tableToken, (current) => ({ ...current, submitState: { kind: "error", reason: "invalid" } }));
          return;
        }
        if (!storage) {
          applyStorageState(tableToken, { kind: "unknown", reason: "unavailable" }, false);
          return;
        }
        const { items: latest, raw } = await readCartSnapshot(storage, tableToken);
        const selections = (lines: CartItem[]) => JSON.stringify(lines.map(line => [line.key, line.quantity]));
        if (selections(latest) !== selections(cart)) {
          setCart(latest);
          updateOwnedState(tableToken, current => ({
            ...current, submitState: { kind: "error", reason: "operation-changed" },
          }));
          return;
        }
        let operation: PendingDineInSubmission;
        try {
          if (!observed?.claim) return;
          payload.payload.claim = observed.claim;
          if (observed.account) payload.payload.account = observed.account;
          if (rewardBlocked) return;
          if (rewardHold) payload.payload.hold = rewardHold;
          operation = createPendingDineInSubmission(createDineInIdempotencyKey(), payload.payload);
        } catch {
          updateOwnedState(tableToken, (current) => ({ ...current, submitState: { kind: "error", reason: "storage" } }));
          return;
        }
        if (!await saveDineInCart(storage, tableToken, latest, operation, raw) ||
            !await savePendingDineInSubmission(storage, tableToken, operation)) {
          applyStorageState(tableToken, { kind: "unknown", reason: "unavailable" }, false);
          return;
        }
        applyStorageState(tableToken, { kind: "retryable", operation }, false);
        await send(tableToken, operation, false);
      });
    } catch {
      updateOwnedState(tableToken, (current) => ({ ...current, submitState: { kind: "error", reason: "coordination" } }));
    } finally {
      submitting.current = false;
    }
  }, [activeState, applyStorageState, cart, cartUnsaved, menuItems, observed, rewardBlocked, rewardHold, ready, send, setCart, tableToken, updateOwnedState]);

  const reloadPending = useCallback(async () => {
    try {
      await withDineInTableLock(tableToken, async () => {
        const storage = getDineInStorage();
        let stored = await reconcilePendingDineInSubmission(storage, tableToken);
        if (activeState.refusedCleanup && activeState.pending) {
          if (stored.kind === "retryable" && sameSubmission(activeState.pending, stored.operation)) {
            await removePendingDineInSubmission(storage, tableToken, { kind: "pending", operation: stored.operation }, "abandon");
            stored = await reconcilePendingDineInSubmission(storage, tableToken);
          }
          if (storage && stored.kind === "none") setCart(await loadDineInCart(storage, tableToken));
        }
        applyStorageState(tableToken, stored, true);
      });
    } catch {
      updateOwnedState(tableToken, (current) => ({ ...current, submitState: { kind: "error", reason: "coordination" } }));
    }
  }, [activeState.pending, activeState.refusedCleanup, applyStorageState, setCart, tableToken, updateOwnedState]);

  const abandonPending = useCallback(async () => {
    const expected = activeState.pending ? { kind: "pending" as const, operation: activeState.pending } : null;
    try {
      await withDineInTableLock(tableToken, async () => {
        const storage = getDineInStorage();
        const result = await removePendingDineInSubmission(storage, tableToken, expected, "abandon");
        if (result === "changed") {
          const actual = await reconcilePendingDineInSubmission(storage, tableToken);
          applyStorageState(tableToken, actual, false);
          if (activeState.refusedCleanup && (actual.kind === "none" || actual.kind === "unknown")) return;
          updateOwnedState(tableToken, (current) => ({ ...current, submitState: { kind: "error", reason: "operation-changed" } }));
          return;
        }
        if (result !== "removed") {
          applyStorageState(tableToken, { kind: "unknown", reason: "unavailable" }, false);
          return;
        }
        updateOwnedState(tableToken, (current) => ({
          ...current,
          refusedCleanup: false,
          pendingStatus: "none",
          pending: null,
          completedOrderId: null,
          receipt: null,
          submitState: current.refusedCleanup ? current.submitState : { kind: "idle" },
        }));
      });
    } catch {
      updateOwnedState(tableToken, (current) => ({ ...current, submitState: { kind: "error", reason: "coordination" } }));
    }
  }, [activeState.pending, activeState.refusedCleanup, applyStorageState, tableToken, updateOwnedState]);

  const editRejectedOrder = useCallback(() => {
    if (activeState.submitState.kind === "error" && activeState.submitState.reason === "invalid")
      void abandonPending();
  }, [abandonPending, activeState.submitState]);

  const restoreDraft = useCallback(async () => {
    const storage = getDineInStorage();
    setCart(storage ? await loadDineInCart(storage, tableToken) : []);
  }, [setCart, tableToken]);

  const startNewOrder = useCallback(async (keepReceipt = false): Promise<boolean> => {
    const expectedOrderId = activeState.completedOrderId ??
      (activeState.receiptAcknowledged ? activeState.receipt?.orderId : null);
    const receipt = activeState.receipt;
    const receiptOperation = activeState.receiptOperation;
    const targetOrderId = expectedOrderId ?? receipt?.orderId ?? null;
    if (!targetOrderId) return false;
    let started = false;
    try {
      await withDineInTableLock(tableToken, async () => {
        const storage = getDineInStorage();
        if (receipt && receiptOperation && !activeState.receiptAcknowledged) {
          const released = await releaseAcknowledgedDineInOrder(
            storage, tableToken, receiptOperation, receipt.orderId,
          );
          if (!released) {
            updateOwnedState(tableToken, (current) => ({ ...current, receiptAckError: true }));
            return;
          }
          await restoreDraft();
          updateOwnedState(tableToken, (current) => ({
            ...emptyState(tableToken), ready: true, pendingStatus: "none", orderHistory: current.orderHistory,
            releasedReceipt: keepReceipt ? receipt : undefined,
          }));
          started = true;
          return;
        }
        const result = await removePendingDineInSubmission(
          storage, tableToken, { kind: "completed", orderId: targetOrderId }, "new-order",
        );
        if (result === "changed") {
          const actual = await reconcilePendingDineInSubmission(storage, tableToken);
          applyStorageState(tableToken, actual, false);
          updateOwnedState(tableToken, (current) => ({ ...current, submitState: { kind: "error", reason: "operation-changed" } }));
          return;
        }
        if (result !== "removed") {
          updateOwnedState(tableToken, (current) => ({ ...current, submitState: { kind: "error", reason: "storage" } }));
          return;
        }
        await restoreDraft();
        updateOwnedState(tableToken, (current) => ({
          ...emptyState(tableToken), ready: true, pendingStatus: "none", orderHistory: current.orderHistory,
          releasedReceipt: keepReceipt && receipt?.orderId === targetOrderId ? receipt : undefined,
        }));
        started = true;
      });
      return started;
    } catch {
      updateOwnedState(tableToken, (current) => ({ ...current, submitState: { kind: "error", reason: "coordination" } }));
      return false;
    }
  }, [activeState.completedOrderId, activeState.receipt, activeState.receiptAcknowledged, activeState.receiptOperation, applyStorageState, restoreDraft, tableToken, updateOwnedState]);

  async function orderAgain() {
    if (!observed?.restart || !ready || activeState.submitState.kind === "submitting") return false;
    return refreshContext("update", 0, observed.restart);
  }

  const setCustomerName = useCallback((customerName: string) => updateOwnedState(tableToken, (current) => ({ ...current, customerName })), [tableToken, updateOwnedState]);
  const setNotes = useCallback((notes: string) => updateOwnedState(tableToken, (current) => ({ ...current, notes })), [tableToken, updateOwnedState]);

  return {
    ready,
    orderAgain,
    wallet,
    paid: Boolean(observed?.restart),
    recoverable: observed?.recoverable,
    ownership: observed?.state ?? "loading",
    orderingEnabled: observed?.orderingEnabled === true,
    tableToken,
    session: observed?.session,
    claim: observed?.state === "owner" ? observed.claim : undefined,
    refreshContext: (target?: number) => refreshContext(target === undefined && observed?.state === "changed" ? "review" : "update", target),
    pendingStatus: activeState.pendingStatus,
    pending: activeState.pending,
    completedOrderId: activeState.completedOrderId,
    customerName: activeState.customerName,
    setCustomerName,
    notes: activeState.notes,
    setNotes,
    receipt: activeState.receipt ?? transferredReceipt ?? null,
    // Only this tab's validated checkout response grants the private receipt view.
    privateReceipt: !!transferredReceipt || (!!activeState.receipt && !activeState.receiptAcknowledged),
    receiptAcknowledged: activeState.receiptAcknowledged,
    receiptAckError: activeState.receiptAckError,
    orderHistory: activeState.orderHistory,
    acknowledgeReceipt,
    submitState: activeState.submitState,
    submit,
    reloadPending,
    startNewOrder,
    abandonPending,
    editRejectedOrder,
  };
}
