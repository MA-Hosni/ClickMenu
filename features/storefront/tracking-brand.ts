// Public branding never receives an order ID, tracking capability, or session cookie.
export async function trackingBrand(signal: AbortSignal): Promise<string> {
  try {
    const response = await fetch("/api/catalog/name", {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal,
    });
    if (response.ok) {
      const { name } = await response.json();
      if (typeof name === "string" && name.trim()) return name.trim();
    }
  } catch {
    // The order watcher has its own independent error and recovery handling.
  }
  return "ClickMenu";
}
