import { customerPollDelay, failureDelay } from "./customer-polling";
import {
  createCustomerTrackingRequestGate,
  fetchCustomerOrderTrackingStatus,
  isTerminalCustomerOrderStatus,
  type CustomerOrderTrackingStatus,
} from "./order-tracking";

export type TrackingWarning = "temporary" | "offline" | "waiting" | "delayed";
export type TrackingView = {
  status?: CustomerOrderTrackingStatus;
  warning?: TrackingWarning;
  unavailable?: boolean;
  lastSync?: number;
  refreshing?: boolean;
};

export function watchTracking(orderId: string, token: string, render: (view: TrackingView) => void) {
  const gate = createCustomerTrackingRequestGate();
  gate.activate(token);
  let view: TrackingView = {};
  let timer: number, slow: number;
  let request: AbortController | undefined;
  let retryAt = 0, quietUntil = 0, failures = 0;
  let stopped = false, paused = false;
  function update(next: TrackingView) {
    view = next;
    render(view);
  }
  function schedule(delay: number) {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void read("timer"), Math.min(delay, 2_147_483_647));
  }
  async function read(reason: "manual" | "restore" | "timer") {
    if (stopped || paused || document.hidden || !navigator.onLine) return;
    if (reason !== "manual" && view.unavailable) return;
    if (reason !== "manual" && view.status && isTerminalCustomerOrderStatus(view.status.status)) {
      if (view.warning === "waiting" && retryAt > Date.now()) schedule(retryAt - Date.now());
      else if (view.warning) update({ status: view.status, lastSync: view.lastSync });
      return;
    }
    const now = Date.now();
    if (retryAt > now) return schedule(retryAt - now);
    if (reason === "restore" && quietUntil > now) return;
    const ticket = gate.begin(token);
    if (!ticket) return;
    window.clearTimeout(timer);
    request = new AbortController();
    if (reason === "manual") update({ ...view, refreshing: true });
    slow = window.setTimeout(() => {
      if (!view.warning && gate.canCommit(ticket)) update({ ...view, warning: "delayed" });
    }, 3000);
    const result = await fetchCustomerOrderTrackingStatus(orderId, token, fetch,
      AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]));
    if (!gate.finish(ticket)) return;
    window.clearTimeout(slow);
    request = undefined;
    quietUntil = Date.now() + 2000;
    if (result.kind === "unavailable") {
      update({ unavailable: true });
      return;
    }
    if (result.kind === "success" && (!view.status || result.status.updatedAt >= view.status.updatedAt)) {
      failures = 0;
      update({ status: result.status, lastSync: Date.now() });
      if (!isTerminalCustomerOrderStatus(result.status.status))
        schedule(Math.max(0, now + customerPollDelay(reason !== "timer") - Date.now()));
      return;
    }
    const cooldown = result.kind === "temporary" ? result.delay : 0;
    const backoff = failureDelay(++failures);
    retryAt = cooldown ? Date.now() + Math.max(cooldown, backoff) : 0;
    update({ ...view, refreshing: false, unavailable: false, warning: cooldown ? "waiting" : "temporary" });
    schedule(Math.max(backoff, cooldown));
  }
  function pause(event: Event) {
    paused = true;
    quietUntil = 0;
    gate.deactivate();
    request?.abort();
    window.clearTimeout(timer);
    window.clearTimeout(slow);
    if (view.refreshing) update({ ...view, refreshing: false });
    if (!view.unavailable && !(view.status && isTerminalCustomerOrderStatus(view.status.status)))
      update({ ...view, refreshing: false, warning: event.type === "offline" ? "offline" : "delayed" });
  }
  function restore() {
    if (document.hidden || !navigator.onLine) return;
    if (paused) gate.activate(token);
    paused = false;
    if (retryAt > Date.now()) update({ ...view, warning: "waiting" });
    else if (view.warning === "offline") update({ ...view, warning: "delayed" });
    void read("restore");
  }
  function visibility(event: Event) {
    if (document.hidden) pause(event);
    else restore();
  }
  function pageshow(event: PageTransitionEvent) {
    if (event.persisted) restore();
  }
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  window.addEventListener("offline", pause, options);
  window.addEventListener("pagehide", pause, options);
  window.addEventListener("pageshow", pageshow, options);
  window.addEventListener("focus", restore, options);
  window.addEventListener("online", restore, options);
  document.addEventListener("visibilitychange", visibility, options);
  timer = window.setTimeout(() => navigator.onLine ? restore() : pause(new Event("offline")), 0);
  return {
    refresh: () => void read("manual"),
    stop() {
      stopped = true;
      listeners.abort();
      gate.deactivate();
      request?.abort();
      window.clearTimeout(timer);
      window.clearTimeout(slow);
    },
  };
}
