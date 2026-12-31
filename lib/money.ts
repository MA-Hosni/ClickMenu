import type { Language } from "./types";

const MONEY_SCALE = 1000;
export const DISPLAY_CURRENCY = "TND";

/** Parses a decimal major-unit input without floating-point monetary math. */
export function parseMajorUnits(
  value: string,
): number | null {
  const digits = 3;
  const match = /^(\d+)(?:\.(\d*))?$/.exec(value.trim());
  if (!match || (match[2]?.length ?? 0) > digits) return null;

  const fraction = (match[2] ?? "").padEnd(digits, "0");
  const result =
    BigInt(match[1]) * BigInt(MONEY_SCALE) + BigInt(fraction || 0);
  return result <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(result) : null;
}

function createFormatters(locale: string) {
  return {
    whole: new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }),
    decimal: new Intl.NumberFormat(locale).formatToParts(1.1).find((part) => part.type === "decimal")?.value ?? ".",
    fraction: new Intl.NumberFormat(locale, { useGrouping: false, minimumIntegerDigits: 3 }),
  };
}

// Reuse the three locale configurations across rows. Never cache customer values.
const formatters = new Map<string, ReturnType<typeof createFormatters>>();

export function formatMinorUnits(
  amount: number,
  language: Language = "en",
): string {
  if (!Number.isSafeInteger(amount)) throw new RangeError("Amount must be a safe integer.");
  const scale = MONEY_SCALE;
  const locale = language === "ar" ? "ar-TN" : language === "fr" ? "fr-TN" : "en-TN";
  const absoluteAmount = Math.abs(amount);
  const whole = Math.trunc(absoluteAmount / scale);
  const remainder = absoluteAmount % scale;
  let format = formatters.get(locale);
  if (!format) {
    format = createFormatters(locale);
    formatters.set(locale, format);
  }
  const wholeText = `${amount < 0 ? "-" : ""}${format.whole.format(whole)}`;
  if (!remainder) return wholeText;
  return `${wholeText}${format.decimal}${format.fraction.format(remainder)}`;
}

/** Formats integer millimes using the established localized digits and TND suffix. */
export function formatTndPrice(amount: number, language: Language = "en"): string {
  return `${formatMinorUnits(amount, language)} ${DISPLAY_CURRENCY}`;
}

export function formatMajorUnitsInput(amount: number): string {
  if (!Number.isSafeInteger(amount)) throw new RangeError("Amount must be a safe integer.");
  const scale = MONEY_SCALE;
  const whole = Math.trunc(amount / scale);
  const fraction = String(amount % scale).padStart(3, "0");
  return fraction === "0".repeat(fraction.length) ? String(whole) : `${whole}.${fraction}`;
}

