import type { Language } from "../../../lib/types";

// Both screens use the server's observation time. Keep the duration unbounded across days.
export function formatElapsed(milliseconds: number, language: Language) {
  const minutes = Math.max(0, Math.floor(milliseconds / 60_000));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const minuteUnit = language === "ar" ? "د" : "min";
  const hourUnit = language === "ar" ? "س" : "h";
  if (!hours) return `${rest} ${minuteUnit}`;
  if (!rest) return `${hours}${hourUnit}`;
  return language === "ar" ? `${hours} س ${rest} د` : `${hours}h${rest}min`;
}
