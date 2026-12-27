import type { DatabaseTransaction } from "../db/transaction";
import { ApiError } from "./api-security";
import { sha256 } from "./crypto";

/** A bare count uses the requested window. A newer stored window takes precedence. */
type Counter = number | { count: number; windowStart: number };
export interface RateLimitStore {
  hit(key: string, windowStart: number): Promise<Counter> | Counter;
  clear(key: string): Promise<void> | void;
  read(key: string, windowStart: number): Promise<Counter> | Counter;
  withLimitLock<Result>(key: string, callback: (tx?: DatabaseTransaction) => Promise<Result>): Promise<Result>;
}

function counterTiming(counter: Counter, requested: number, windowMs: number, now: number) {
  const { count, windowStart } = typeof counter === "number" ? { count: counter, windowStart: requested } : counter;
  const resetAt = windowStart + windowMs;
  // A delayed caller may have sampled its clock before the active window began.
  const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - Math.max(now, windowStart)) / 1_000));
  return { count, resetAt, retryAfterSeconds };
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  count: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

export class RateLimitExceededError extends ApiError {
  constructor(message: string, readonly result: RateLimitResult) {
    super(message, 429, result.retryAfterSeconds);
    this.name = "RateLimitExceededError";
  }
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const LIMITS = {
  clubAdmin: { limit: 180, windowMs: MINUTE, message: "rate_limited" },
  clubTest: { limit: 3, windowMs: MINUTE, message: "rate_limited" },
  clubArtwork: { limit: 6, windowMs: MINUTE, message: "rate_limited" },
  cashierMember: { limit: 30, windowMs: MINUTE, message: "rate_limited" },
  clubIngress: { limit: 1800, windowMs: 10 * MINUTE, message: "rate_limited" },
  clubSession: { limit: 900, windowMs: MINUTE, message: "rate_limited" },
  clubWallet: { limit: 900, windowMs: MINUTE, message: "rate_limited" },
  clubLogout: { limit: 240, windowMs: MINUTE, message: "rate_limited" },
  /** Orders one visitor can send to any restaurant. */
  orderPerIp: {
    limit: 200,
    windowMs: 10 * MINUTE,
    message: "Too many orders from this connection. Please wait a few minutes.",
  },
  orderPerTable: {
    limit: 20,
    windowMs: 10 * MINUTE,
    message: "Too many orders for this table. Please wait a few minutes.",
  },
  // Separate shared Wi-Fi budgets. 80 visible clients × (4 polls + 2 extra reads).
  contextPerIp: { limit: 480, windowMs: MINUTE, message: "rate_limited" },
  contextInvalidPerIp: { limit: 120, windowMs: 10 * MINUTE, message: "rate_limited" },
  orderTrackingPerIp: {
    limit: 480,
    windowMs: MINUTE,
    message: "Too many order status checks. Please wait a few minutes.",
  },
  orderTrackingInvalidPerIp: {
    limit: 120,
    windowMs: 10 * MINUTE,
    message: "Too many order status checks. Please wait a few minutes.",
  },
  orderTrackingPerToken: {
    limit: 60,
    windowMs: 10 * MINUTE,
    message: "Too many order status checks. Please wait a few minutes.",
  },
  staffGrantPerIp: { limit: 120, windowMs: 10 * MINUTE, message: "rate_limited" },
  adminLoginPerIp: {
    limit: 10,
    windowMs: 15 * MINUTE,
    message: "Too many sign-in attempts. Please wait a few minutes.",
  },
  adminLoginPerAccount: {
    limit: 30,
    windowMs: 15 * MINUTE,
    message: "Too many sign-in attempts. Please wait a few minutes.",
  },
} as const;

/**
 * Throws 429 once `subject` (an IP address or email) passes the limit. Only a
 * hash of the subject is stored, and rows only matter for one window.
 */
export async function enforceLimit(
  store: RateLimitStore,
  name: keyof typeof LIMITS,
  subject: string,
  now?: number,
): Promise<RateLimitResult> {
  const { limit, windowMs, message } = LIMITS[name];
  const windowStart = Math.floor((now ?? Date.now()) / windowMs) * windowMs;
  const key = await limitKey(name, subject);
  const counter = await store.hit(key, windowStart);
  const { count, resetAt, retryAfterSeconds } = counterTiming(counter, windowStart, windowMs, now ?? Date.now());
  const result: RateLimitResult = {
    allowed: count <= limit,
    limit,
    count,
    remaining: Math.max(0, limit - count),
    resetAt,
    retryAfterSeconds,
  };
  if (!result.allowed) throw new RateLimitExceededError(message, result);
  return result;
}

export async function checkLimit(
  store: RateLimitStore,
  name: keyof typeof LIMITS,
  subject: string,
  now?: number,
): Promise<RateLimitResult> {
  const { limit, windowMs, message } = LIMITS[name];
  const windowStart = Math.floor((now ?? Date.now()) / windowMs) * windowMs;
  const key = await limitKey(name, subject);
  const counter = await store.read(key, windowStart);
  const { count, resetAt, retryAfterSeconds } = counterTiming(counter, windowStart, windowMs, now ?? Date.now());
  const result: RateLimitResult = {
    allowed: count < limit,
    limit,
    count,
    remaining: Math.max(0, limit - count),
    resetAt,
    retryAfterSeconds,
  };
  if (!result.allowed) throw new RateLimitExceededError(message, result);
  return result;
}

export async function withLimitLock<Result>(
  store: RateLimitStore,
  name: keyof typeof LIMITS,
  subject: string,
  callback: (tx?: DatabaseTransaction) => Promise<Result>,
): Promise<Result> {
  return store.withLimitLock(await limitKey(name, subject), callback);
}

export async function clearLimit(
  store: RateLimitStore,
  name: keyof typeof LIMITS,
  subject: string,
): Promise<void> {
  await store.clear(await limitKey(name, subject));
}

async function limitKey(name: keyof typeof LIMITS, subject: string): Promise<string> {
  // The pre-B ten-minute policy must never overwrite a minute counter during rollout.
  const scope = name === "orderTrackingPerIp" ? "orderTrackingPerIp:minute" : name;
  return `${scope}:${await sha256(`${scope}:${subject}`)}`;
}

export const RATE_LIMIT_MAX_WINDOW_MS = 24 * HOUR;
