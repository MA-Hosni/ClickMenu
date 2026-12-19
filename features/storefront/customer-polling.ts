// Spread the first scheduled wave after a synchronized arrival or restoration.
// Subsequent reads retain the 15-second cadence without accumulating drift.
export function customerPollDelay(first: boolean, random = Math.random) {
  return first ? 12_000 + Math.floor(random() * 3_000) : 15_000;
}

export function retryDelay(response: Response, now = Date.now(), random = Math.random) {
  const raw = response.headers.get("Retry-After")?.trim();
  const delay = raw && /^\d+$/.test(raw) ? Number(raw) * 1000
    : raw ? Date.parse(raw) - now : 0;
  const minimum = delay > 0 && Number.isFinite(delay) ? delay : response.status === 429 ? 15_000 : 0;
  return minimum ? minimum + Math.floor(random() * 3000) : 0;
}

export function failureDelay(failures: number, random = Math.random) {
  return Math.min(60_000, 5000 * 2 ** Math.min(4, failures - 1)) + Math.floor(random() * 1000);
}
