export type SettlementAttempt = { body: string; key: string; label?: string };

// Only the authorized table read supplies the key. Keep it in memory and
// persist just the random IV and authenticated ciphertext in this tab.
export function settlementRecovery(headers: Headers) {
  const scope = headers.get("X-Settlement-Scope");
  const secret = headers.get("X-Settlement-Key");
  if (!scope || !secret) throw new Error("Recovery unavailable");
  const slot = "clickmenu:settlement:" + scope;
  const read = () => sessionStorage.getItem(slot);
  const key = () => crypto.subtle.importKey("raw", Uint8Array.from(atob(secret), c => c.charCodeAt(0)),
    "AES-GCM", false, ["encrypt", "decrypt"]);

  return {
    scope,
    read,
    async save(attempt: SettlementAttempt) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = new TextEncoder().encode(JSON.stringify(attempt));
      const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), data);
      const record = btoa(String.fromCharCode(...iv, ...new Uint8Array(encrypted)));
      if (read() !== null) throw new Error("Existing confirmation");
      sessionStorage.setItem(slot, record);
      return record;
    },
    async open(record: string): Promise<SettlementAttempt> {
      const bytes = Uint8Array.from(atob(record), c => c.charCodeAt(0));
      const data = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, await key(), bytes.slice(12));
      return JSON.parse(new TextDecoder().decode(data));
    },
    clear(record: string) {
      if (read() === record) sessionStorage.removeItem(slot);
    },
  };
}
