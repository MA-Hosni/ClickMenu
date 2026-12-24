import { staffTicketHeaders } from "../orders/staff-ticket-response";
import { parseDineInCreatedAt } from "./dine-in-orders-list";
import { DINE_IN_ORDER_STATUSES } from "./dine-in-orders-list";
import type { DineInOrderStatus } from "./dine-in-orders-list";

export interface DineInOrderDetailItem {
  lineNumber: number;
  productName: string;
  quantity: number;
  unitPriceMillimes: number;
  lineTotalMillimes: number;
  options: {
    id: string;
    name: string;
    priceAdjustmentMillimes: number;
  }[];
}

export interface DineInOrderDetail {
  orderId: string;
  createdAt: string;
  status: DineInOrderStatus;
  customerName: string | null;
  cancelReason?: string;
  customerNotes: string | null;
  tableLabel: string;
  subtotalMillimes: number;
  totalMillimes: number;
  items: DineInOrderDetailItem[];
}

export interface DineInOrderDetailState {
  orderId: string | null;
  detail: DineInOrderDetail | null;
  loading: boolean;
  error: boolean;
}

const UUID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function safeNonnegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function nonemptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function parseDineInOrderDetail(value: unknown): DineInOrderDetail {
  if (!isRecord(value) ||
    ("cancelReason" in value && (value.status !== "cancelled" || typeof value.cancelReason !== "string")) ||
    Object.keys(value).filter(key => key !== "cancelReason").sort().join(",") !==
      "createdAt,customerName,customerNotes,items,orderId,status,subtotalMillimes,tableLabel,totalMillimes" ||
    typeof value.orderId !== "string" || !UUID_PATTERN.test(value.orderId) ||
    typeof value.createdAt !== "string" || !parseDineInCreatedAt(value.createdAt) ||
    typeof value.status !== "string" || !(DINE_IN_ORDER_STATUSES as readonly string[]).includes(value.status) ||
    !(value.customerName === null || typeof value.customerName === "string") ||
    !(value.customerNotes === null || typeof value.customerNotes === "string") ||
    !nonemptyString(value.tableLabel) ||
    !safeNonnegativeInteger(value.subtotalMillimes) ||
    !safeNonnegativeInteger(value.totalMillimes) || value.subtotalMillimes !== value.totalMillimes ||
    !Array.isArray(value.items) || value.items.length === 0
  ) throw new Error("Invalid dine-in order detail response.");

  let lineSum = BigInt(0);
  const items = value.items.map((candidate, index): DineInOrderDetailItem => {
    if (!isRecord(candidate) ||
      Object.keys(candidate).sort().join(",") !==
        "lineNumber,lineTotalMillimes,options,productName,quantity,unitPriceMillimes" ||
      candidate.lineNumber !== index + 1 ||
      !Number.isSafeInteger(candidate.quantity) || typeof candidate.quantity !== "number" || candidate.quantity < 1 ||
      !nonemptyString(candidate.productName) ||
      !safeNonnegativeInteger(candidate.unitPriceMillimes) ||
      !safeNonnegativeInteger(candidate.lineTotalMillimes) ||
      !Array.isArray(candidate.options)
    ) throw new Error("Invalid dine-in order detail response.");

    const seenOptionIds = new Set<string>();
    const options = candidate.options.map((optionValue) => {
      if (!isRecord(optionValue) ||
        Object.keys(optionValue).sort().join(",") !== "id,name,priceAdjustmentMillimes" ||
        typeof optionValue.id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/u.test(optionValue.id) ||
        seenOptionIds.has(optionValue.id) || !nonemptyString(optionValue.name) ||
        !safeNonnegativeInteger(optionValue.priceAdjustmentMillimes)
      ) throw new Error("Invalid dine-in order detail response.");
      seenOptionIds.add(optionValue.id);
      return {
        id: optionValue.id,
        name: optionValue.name,
        priceAdjustmentMillimes: optionValue.priceAdjustmentMillimes,
      };
    });

    const optionTotal = options.reduce((sum, option) => sum + BigInt(option.priceAdjustmentMillimes), BigInt(0));
    if (optionTotal > BigInt(candidate.unitPriceMillimes) ||
      BigInt(candidate.unitPriceMillimes) * BigInt(candidate.quantity) !== BigInt(candidate.lineTotalMillimes)
    ) throw new Error("Invalid dine-in order detail response.");

    lineSum += BigInt(candidate.lineTotalMillimes);
    return {
      lineNumber: candidate.lineNumber as number,
      productName: candidate.productName,
      quantity: candidate.quantity,
      unitPriceMillimes: candidate.unitPriceMillimes,
      lineTotalMillimes: candidate.lineTotalMillimes,
      options,
    };
  });

  if (lineSum !== BigInt(value.subtotalMillimes))
    throw new Error("Invalid dine-in order detail response.");

  return {
    orderId: value.orderId,
    createdAt: value.createdAt,
    status: value.status as DineInOrderStatus,
    customerName: value.customerName,
    ...(typeof value.cancelReason === "string" ? { cancelReason: value.cancelReason } : {}),
    customerNotes: value.customerNotes,
    tableLabel: value.tableLabel,
    subtotalMillimes: value.subtotalMillimes,
    totalMillimes: value.totalMillimes,
    items,
  };
}

export function createDineInOrderDetailController(fetcher: typeof fetch = fetch) {
  let state: DineInOrderDetailState = {
    orderId: null,
    detail: null,
    loading: false,
    error: false,
  };
  let generation = 0;
  let currentRequest: { orderId: string; promise: Promise<void> } | null = null;
  const listeners = new Set<(next: DineInOrderDetailState) => void>();

  function update(next: DineInOrderDetailState) {
    state = next;
    for (const listener of listeners) listener(state);
  }

  async function open(orderId: string): Promise<void> {
    if (state.orderId === orderId && state.loading && currentRequest?.orderId === orderId)
      return currentRequest.promise;

    generation += 1;
    const requestGeneration = generation;
    update({
      orderId, detail: null, loading: true, error: false,
    });
    const promise = Promise.resolve().then(async () => {
      try {
        const response = await fetcher(`/api/admin/dine-in/orders/${encodeURIComponent(orderId)}`, {
          headers: staffTicketHeaders,
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Dine-in order details could not be loaded.");
        const detail = parseDineInOrderDetail(await response.json());
        if (requestGeneration === generation)
          update({ ...state, orderId, detail, loading: false, error: false });
      } catch {
        if (requestGeneration === generation)
          update({ ...state, orderId, detail: null, loading: false, error: true });
      } finally {
        if (currentRequest?.promise === promise) currentRequest = null;
      }
    });
    currentRequest = { orderId, promise };
    return promise;
  }

  return {
    getSnapshot: () => state,
    subscribe(listener: (next: DineInOrderDetailState) => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    open,
    retry() {
      return state.orderId ? open(state.orderId) : Promise.resolve();
    },
    close() {
      generation += 1;
      currentRequest = null;
      update({
        orderId: null, detail: null, loading: false, error: false,
      });
    },
  };
}
