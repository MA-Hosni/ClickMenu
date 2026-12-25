import { validPublicUrl } from "../catalog/catalog-validation"

export function membershipUrl(savedUrl: string) {
  if (!savedUrl.trim() || !validPublicUrl(savedUrl)) return null
  return new URL("/club", new URL(savedUrl).origin).href
}
