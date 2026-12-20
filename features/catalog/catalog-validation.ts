import type {
  Catalog,
  DietaryFlag,
  MenuItemImage,
  LocalizedText,
  MenuCategory,
  MenuItem,
  MenuOption,
  RestaurantSettings,
} from "../../lib/types";
import { DIETARY_FLAGS } from "../../lib/types";

export class CatalogValidationError extends Error {}

const dietaryFlagOrder: readonly DietaryFlag[] = DIETARY_FLAGS;
function object(value: unknown, field: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new CatalogValidationError(`${field} must be an object.`);
  return value as Record<string, unknown>;
}

function string(
  value: unknown,
  field: string,
  maximum: number,
  allowEmpty = false,
): string {
  if (
    typeof value !== "string" ||
    value.length > maximum ||
    !value.isWellFormed() ||
    (!allowEmpty && !value.trim()) ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)
  )
    throw new CatalogValidationError(
      `${field} must contain ${allowEmpty ? "0" : "1"}–${maximum} characters.`,
    );
  return value.trim();
}

function integer(value: unknown, field: string, maximum = 1_000_000): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > maximum
  )
    throw new CatalogValidationError(
      `${field} must be a whole number between 0 and ${maximum}.`,
    );
  return value;
}

/**
 * Translations are optional: "one" needs text in at least one language
 * (names), "optional" may be empty everywhere (descriptions). Missing
 * languages fall back on the customer menu (see lib/text.ts).
 */
function localized(
  value: unknown,
  field: string,
  maximum: number,
  required: "one" | "optional" = "one",
): LocalizedText {
  const row = object(value, field);
  const text = {
    en: string(row.en ?? "", `${field} (English)`, maximum, true),
    fr: string(row.fr ?? "", `${field} (French)`, maximum, true),
    ar: string(row.ar ?? "", `${field} (Arabic)`, maximum, true),
  };
  if (required === "one" && !text.en && !text.fr && !text.ar)
    throw new CatalogValidationError(
      `${field} needs text in at least one language.`,
    );
  return text;
}

function id(value: unknown, field: string): string {
  const result = string(value, field, 64);
  if (!/^[a-zA-Z0-9_-]+$/.test(result))
    throw new CatalogValidationError(
      `${field} can only contain letters, numbers, hyphens and underscores.`,
    );
  return result;
}

function imageValue(value: unknown): MenuItemImage {
  if (value === null) return null;
  const row = object(value, "Image");
  const kind = string(row.kind, "Image kind", 20);
  if (kind === "uploaded") {
    if (Object.keys(row).some((key) => !["kind", "imageId"].includes(key)))
      throw new CatalogValidationError("Unexpected uploaded photo fields.");
    const imageId = string(row.imageId, "Image ID", 32);
    if (!/^[a-f0-9]{32}$/.test(imageId))
      throw new CatalogValidationError("Choose a valid uploaded photo.");
    return { kind: "uploaded", imageId };
  }
  if (kind === "external") {
    if (Object.keys(row).some((key) => !["kind", "url"].includes(key)))
      throw new CatalogValidationError("Unexpected external photo fields.");
    const result = string(row.url, "Image URL", 1200);
    let url: URL;
    try {
      url = new URL(result);
    } catch {
      throw new CatalogValidationError("Use a secure HTTPS photo URL.");
    }
    if (url.protocol !== "https:" || url.username || url.password)
      throw new CatalogValidationError("Use a secure HTTPS photo URL.");
    const appOrigins = [process.env.SITE_URL, ...(process.env.TRUSTED_ADDITIONAL_ORIGINS ?? "").split(",")]
      .filter((origin): origin is string => Boolean(origin?.trim()))
      .flatMap((origin) => { try { return [new URL(origin.trim()).origin]; } catch { return []; } });
    let decodedPath = url.pathname;
    try { decodedPath = decodeURIComponent(url.pathname); } catch { /* malformed escapes cannot resolve to a valid image route */ }
    if (appOrigins.includes(url.origin) && /^\/api\/images\/[a-f0-9]{32}\/?$/.test(decodedPath))
      throw new CatalogValidationError("Use the uploaded photo reference for application images.");
    return { kind: "external", url: url.toString() };
  }
  throw new CatalogValidationError("Choose an uploaded photo or a secure HTTPS URL.");
}

/* Legacy string shapes are intentionally rejected; disposable catalogs are reset. */
function rejectLegacyImageString(value: unknown): void {
  if (typeof value === "string")
    throw new CatalogValidationError("Legacy image URL found. Reset the disposable catalog before using image references.");
}

function imageUrl(value: unknown): MenuItemImage {
  rejectLegacyImageString(value);
  if (value === undefined) throw new CatalogValidationError("Image must be null or an explicit image reference.");
  return imageValue(value);
}

export function validPublicUrl(value: string) {
  if (!value.trim()) return true;
  try {
    const url = new URL(value);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    return (url.protocol === "https:" || (local && url.protocol === "http:")) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export const contactKeys = ["facebook", "instagram", "tiktok", "phone"] as const;
export type ContactKey = typeof contactKeys[number];

// Only emit direct profile destinations. Drop share/tracking parameters and fragments.
export function contactHref(key: ContactKey, input: string): string | null {
  if (typeof input !== "string" || !input.isWellFormed() || input.length > (key === "phone" ? 32 : 1200)) return null;
  const value = input.trim();
  if (key === "phone") {
    if (!/^\+?(?:\d|\(\d+\))(?:[ .-]?(?:\d|\(\d+\)))*$/.test(value)) return null;
    const digits = value.replace(/[ ().-]/g, "");
    if (/^[2-9]\d{7}$/.test(digits)) return "tel:+216" + digits;
    if (digits.startsWith("+216")) return /^\+216[2-9]\d{7}$/.test(digits) ? "tel:" + digits : null;
    return /^\+[1-9]\d{6,14}$/.test(digits) ? "tel:" + digits : null;
  }

  const parts = /^https:\/\/([a-z.]+)\/([^?#\s\\]+)(?:[?#][^\s\\]*)?$/i.exec(value);
  if (!parts || Array.from(value).some((c) => c < " " || c === "\x7f")) return null;
  const host = parts[1].toLowerCase();
  const domain = key + ".com";
  if (host !== domain && host !== "www." + domain &&
      !(key === "facebook" && (host === "m.facebook.com" || host === "web.facebook.com"))) return null;

  const path = parts[2].replace(/\/$/, "");
  const base = "https://" + host + "/";
  if (key === "facebook") {
    if (path === "profile.php") {
      const ids = new URL(value).searchParams.getAll("id");
      return ids.length === 1 && /^[1-9]\d{0,19}$/.test(ids[0]) ? base + path + "?id=" + ids[0] : null;
    }
    if (/^people\/[a-z0-9._-]+\/[1-9]\d{0,19}$/i.test(path)) return base + path;
    if (/^(?:login|share|sharer|watch|groups|events|pages|help|marketplace|reel|dialog)$|\.php$/i.test(path)) return null;
    return /^[a-z0-9]+(?:\.[a-z0-9]+)*$/i.test(path) ? base + path : null;
  }
  if (key === "instagram") {
    if (/^(?:accounts|p|reels?|stories|explore|direct|share|about|tv)$/i.test(path)) return null;
    return path.length <= 30 && /^[\w]+(?:\.[\w]+)*$/.test(path) ? base + path : null;
  }
  return /^@[\w.]{0,23}\w$/.test(path) ? base + path : null;
}

function settings(value: unknown): RestaurantSettings {
  const row = object(value, "settings");
  if (typeof row.slug === "string" && !row.slug.isWellFormed())
    throw new CatalogValidationError(
      "Restaurant slug must contain well-formed text.",
    );
  const contacts: Partial<Record<ContactKey, string>> = {};
  for (const key of contactKeys) {
    if (row[key] === undefined) continue;
    const raw = string(row[key], key, key === "phone" ? 32 : 1200, true).trim();
    if (!raw) continue;
    if (!contactHref(key, raw)) throw new CatalogValidationError("Invalid " + key + " contact.");
    contacts[key] = raw;
  }
  const publicUrl = string(row.publicUrl, "Public URL", 1200, true);
  if (!validPublicUrl(publicUrl)) {
    throw new CatalogValidationError("Enter a full HTTPS public URL, or leave it blank.");
  }
  return {
    name: string(row.name, "Restaurant name", 100),
    tagline: string(row.tagline, "Tagline", 150, true),
    description: string(row.description, "Description", 1000, true),
    address: string(row.address, "Address", 300, true),
    hours: string(row.hours, "Opening hours", 300, true),
    publicUrl,
    ...contacts,
  };
}

function category(value: unknown): MenuCategory {
  const row = object(value, "category");
  return {
    id: id(row.id, "Category ID"),
    name: localized(row.name, "Category name", 60),
  };
}

function option(value: unknown): MenuOption {
  const row = object(value, "option");
  return {
    id: id(row.id, "Option ID"),
    label: localized(row.label, "Option label", 100),
    price: integer(row.price, "Option price"),
  };
}

function item(value: unknown, categoryIds: Set<string>): MenuItem {
  const row = object(value, "item");
  const categoryId = string(row.category, "Category ID", 64);
  if (!categoryIds.has(categoryId))
    throw new CatalogValidationError("Choose a valid menu category.");
  if (typeof row.available !== "boolean")
    throw new CatalogValidationError("Availability must be true or false.");
  if (!Array.isArray(row.tags) || row.tags.length > 8)
    throw new CatalogValidationError("An item can have up to 8 tags.");
  if (!Array.isArray(row.dietaryFlags) || row.dietaryFlags.length > dietaryFlagOrder.length)
    throw new CatalogValidationError("Choose valid dietary flags.");
  const suppliedFlags = row.dietaryFlags.map((flag) => string(flag, "Dietary flag", 20));
  if (suppliedFlags.some((flag) => !dietaryFlagOrder.includes(flag as DietaryFlag)) ||
      new Set(suppliedFlags).size !== suppliedFlags.length)
    throw new CatalogValidationError("Choose valid dietary flags.");
  if (!Array.isArray(row.options) || row.options.length > 12)
    throw new CatalogValidationError("An item can have up to 12 options.");
  const options = row.options.map(option);
  if (new Set(options.map((entry) => entry.id)).size !== options.length)
    throw new CatalogValidationError(
      "Option IDs must be unique within each item.",
    );
  return {
    id: id(row.id, "Item ID"),
    category: categoryId,
    name: localized(row.name, "Item name", 100),
    description: localized(row.description, "Item description", 500, "optional"),
    price: integer(row.price, "Item price"),
    image: imageUrl(row.image),
    tags: row.tags.map((tag) => string(tag, "Tag", 30)),
    dietaryFlags: dietaryFlagOrder.filter((flag) => suppliedFlags.includes(flag)),
    available: row.available,
    options,
  };
}

/** Reconstructs a bounded, known shape; database partition keys are never accepted from a payload. */
export function validateCatalog(value: unknown): Catalog {
  const row = object(value, "Catalog");
  if (
    Object.keys(row).some(
      (key) => !["settings", "categories", "items", "revision"].includes(key),
    )
  )
    throw new CatalogValidationError("Unexpected catalog fields.");
  if (
    !Array.isArray(row.items) ||
    row.items.length > 100
  )
    throw new CatalogValidationError(
      "A menu can contain up to 100 items.",
    );
  if (
    !Array.isArray(row.categories) ||
    row.categories.length > 20
  )
    throw new CatalogValidationError(
      "A menu can contain up to 20 categories.",
    );
  const categories = row.categories.map(category);
  const categoryIds = new Set(categories.map((entry) => entry.id));
  if (categoryIds.size !== categories.length)
    throw new CatalogValidationError("Every category must have a unique ID.");
  const items = row.items.map((entry, index) => {
    try {
      return item(entry, categoryIds);
    } catch (error) {
      if (!(error instanceof CatalogValidationError)) throw error;
      // Name the dish so the owner can find it in a long menu.
      const name = (entry as { name?: { en?: unknown } } | null)?.name?.en;
      const label =
        typeof name === "string" && name.trim()
          ? `“${name.trim().slice(0, 100)}”`
          : `Dish ${index + 1}`;
      throw new CatalogValidationError(`${label}: ${error.message}`);
    }
  });
  if (new Set(items.map((entry) => entry.id)).size !== items.length)
    throw new CatalogValidationError("Every item must have a unique ID.");
  return {
    settings: settings(row.settings),
    categories,
    items,
    revision: integer(row.revision, "Revision", 2_000_000_000),
  };
}

/**
 * Fills fields added after a menu was first saved, so older stored menus keep
 * loading. Runs before validation; it never removes owner content.
 */
export function upgradeStoredCatalog(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const row = value as Record<string, unknown>;
  if (Array.isArray(row.items)) {
    for (const [index, entry] of row.items.entries()) {
      if (entry && typeof entry === "object" && !Array.isArray(entry))
        rejectLegacyImageString((entry as Record<string, unknown>).image);
      else if (entry === null || typeof entry !== "object")
        throw new CatalogValidationError(`Dish ${index + 1} is not valid.`);
    }
  }
  const items = Array.isArray(row.items)
    ? row.items.map((entry) => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
        const item = entry as Record<string, unknown>;
        return {
          tags: [],
          options: [],
          ...item,
          dietaryFlags: item.dietaryFlags === undefined ? [] : item.dietaryFlags,
        };
      })
    : row.items;
  return {
    ...row,
    categories: Array.isArray(row.categories) ? row.categories : [],
    items,
  };
}
