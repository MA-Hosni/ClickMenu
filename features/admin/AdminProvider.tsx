"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import type { Catalog, Language } from "../../lib/types";
import { createOrderingControl } from "./ordering-control";
import { sessionChanged } from "./auth/session-change";
import { createDineInIdempotencyKey } from "../storefront/dine-in-order";
import { createEmptyCatalog } from "../catalog/menu-data";
import { contactKeys, validateCatalog } from "../catalog/catalog-validation";
import { reconcileCatalogSave } from "./reconcileCatalogSave";
import {
  AdminCopyContext,
  adminCopy,
  localizeError,
} from "./i18n/admin-copy";

import { PhotoTooDetailed, resizePhoto, uploadPhotoDraft, type PhotoDraft } from "./photo-draft";
import { firstInvalidPrice } from "./price-draft";
import { useLocale } from "@/lib/use-locale";
import { pickText } from "../../lib/text";

type CatalogUpdater = (current: Catalog) => Catalog;

interface AdminContextValue {
  editorExitRef: React.RefObject<((target: string) => void) | null>;
  ordering: ReturnType<typeof createOrderingControl>;
  operationalReads: Set<() => Promise<number>>;
  pendingAvailability: (id: string) => boolean | undefined;
  markAvailabilityEdit: (id: string, edited: boolean) => void;
  quickAvailability: (id: string, available: boolean) => Promise<void>;
  user: { name: string } | null;
  catalog: Catalog;
  saved: Catalog;
  loading: boolean;
  saving: boolean;
  saveUncertain: "pending" | "checkFailed" | null;
  error: string;
  sessionError: string;
  catalogUnavailable: boolean;
  conflict: boolean;
  notice: string;
  dirty: boolean;
  priceDrafts: ReadonlyMap<string, string>;
  setPriceText: (key: string, text: string | undefined) => void;
  showPriceErrors: boolean;
  photoDrafts: ReadonlyMap<string, PhotoDraft>;
  setPhotoDraft: (id: string, draft: PhotoDraft | undefined) => void;
  restoreDishPrices: (id: string, drafts: ReadonlyMap<string, string>) => void;
  uiLanguage: Language;
  t: (typeof adminCopy)[Language];
  reload: () => Promise<void>;
  updateCatalog: (updater: CatalogUpdater) => void;
  clearNotice: () => void;
  saveCatalog: (options?: { checkOnly: boolean }) => Promise<true | undefined>;
  signOut: () => Promise<boolean | undefined>;
  setDashboardLanguage: (language: Language) => void;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: ReactNode }) {
  const editorExitRef = useRef<((target: string) => void) | null>(null);
  const [ordering] = useState(() => createOrderingControl(createDineInIdempotencyKey));
  const [operationalReads] = useState(() => new Set<() => Promise<number>>());
  const quickRetry = useRef<{ body: string; key: string } | null>(null);
  // Comparing booleans alone loses an edit that toggles back to the starting value.
  const quick = useRef<{ product: string; edited: boolean } | null>(null);
  const pendingAvailability = useCallback((id: string) =>
    quick.current?.product === id ? quick.current.edited : undefined, []);
  const markAvailabilityEdit = useCallback((id: string, edited: boolean) => {
    if (quick.current?.product === id) quick.current.edited = edited;
  }, []);
  const saveInProgress = useRef(false);
  const [user, setUser] = useState<{ name: string } | null>(null);
  const [catalog, setCatalog] = useState<Catalog>(createEmptyCatalog);
  const [saved, setSaved] = useState<Catalog>(createEmptyCatalog);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [failure, setError] = useState<string | { key: "errorSignIn" | "errorLoad" }>("");
  const [conflict, setConflict] = useState(false);
  const [notice, setNotice] = useState("");
  const [uiLanguage, setDashboardLanguage] = useLocale("admin");
  const t = adminCopy[uiLanguage];
  // Locale migration can finish after the request. Translate load failures at render time.
  const error = typeof failure === "string" ? failure : t[failure.key];
  const sessionError = typeof failure !== "string" && failure.key === "errorSignIn" ? error : "";
  const [priceDrafts, setPriceDrafts] = useState(() => new Map<string, string>());
  const [photoDrafts, setPhotoDrafts] = useState(() => new Map<string, PhotoDraft>());
  const currentPhotos = useRef(photoDrafts);
  const [saveUncertain, setSaveUncertain] = useState<AdminContextValue["saveUncertain"]>(null);
  const uncertainSave = useRef<{
    submitted: Catalog;
    expected: Catalog;
    photos: ReadonlyMap<string, PhotoDraft>;
  } | null>(null);
  const setPhotoDraft = useCallback((id: string, draft: PhotoDraft | undefined) => {
    const next = new Map(currentPhotos.current);
    if (draft) next.set(id, draft);
    else next.delete(id);
    currentPhotos.current = next;
    setPhotoDrafts(next);
    setNotice("");
  }, []);
  const restoreDishPrices = useCallback((id: string, drafts: ReadonlyMap<string, string>) => {
    setPriceDrafts((current) => {
      const next = new Map(current);
      for (const key of next.keys()) {
        if (key === id || key.startsWith(id + "/")) next.delete(key);
      }
      for (const [key, value] of drafts) next.set(key, value);
      return next;
    });
  }, []);
  const [showPriceErrors, setShowPriceErrors] = useState(false);
  const invalidPrice = useMemo(() => firstInvalidPrice(catalog, priceDrafts), [catalog, priceDrafts]);
  const priceError = showPriceErrors && invalidPrice
    ? t.priceDishError(pickText(invalidPrice.item.name, uiLanguage), t[invalidPrice.error])
    : "";
  const dirty = Boolean(invalidPrice) || photoDrafts.size > 0 || JSON.stringify(catalog) !== JSON.stringify(saved);

  const replaceCatalog = useCallback((next: Catalog) => {
    setCatalog(next);
    setSaved(next);
    currentPhotos.current = new Map();
    setPhotoDrafts(currentPhotos.current);
    uncertainSave.current = null;
    setSaveUncertain(null);
    setPriceDrafts(new Map());
    setShowPriceErrors(false);
    setNotice("");
  }, []);

  const reload = useCallback(async () => {
    if (saveInProgress.current) return;
    setLoading(true);
    setError("");
    setConflict(false);
    let key: "errorSignIn" | "errorLoad" = "errorSignIn";
    try {
      const session = await fetch("/api/me", { cache: "no-store" });
      if (!session.ok) return setError({ key });
      const sessionData = (await session.json()) as { user: { name: string } | null };
      if (!sessionData.user) ordering.clear();
      setUser(sessionData.user);
      key = "errorLoad";
      if (sessionData.user) {
        const response = await fetch("/api/admin/catalog", {
          cache: "no-store",
        });
        if (!response.ok) return setError({ key });
        const data = await response.json();
        const nextCatalog = data.revision === 0 ? createEmptyCatalog() : validateCatalog(data);
        replaceCatalog(nextCatalog);
      } else {
        replaceCatalog(createEmptyCatalog());
      }
    } catch {
      setError({ key });
    } finally {
      setLoading(false);
    }
  }, [ordering, replaceCatalog]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void reload();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [reload]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const updateCatalog = useCallback((updater: CatalogUpdater) => {
    setCatalog(updater);
  }, []);

  const setPriceText = useCallback((key: string, text: string | undefined) => {
    setPriceDrafts(current => {
      const next = new Map(current);
      if (text === undefined) next.delete(key);
      else next.set(key, text);
      return next;
    });
  }, []);

  const clearNotice = useCallback(() => setNotice(""), []);

  const quickAvailability = useCallback(async (product: string, available: boolean) => {
    if (!user || dirty || saveInProgress.current || uncertainSave.current) return;
    const body = JSON.stringify({ product, available, expectedRevision: String(saved.revision) });
    const pending = { product, edited: false };
    quick.current = pending;
    saveInProgress.current = true;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      if (quickRetry.current?.body !== body) quickRetry.current = { body, key: createDineInIdempotencyKey() };
      const response = await fetch("/api/admin/operations", {
        method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": quickRetry.current.key },
        body, signal: AbortSignal.timeout(10000),
      });
      setConflict(response.status === 409);
      if (!response.ok) throw new Error();
      const revision = Number((await response.json()).revision);
      if (revision !== saved.revision + 1) throw new Error();
      const patch = (value: Catalog) => ({ ...value, revision,
        items: value.items.map(item => item.id === product ? { ...item, available } : item) });
      setSaved(patch(saved));
      setCatalog(pending.edited ? current => ({ ...current, revision }) : patch);
      quickRetry.current = null;
      setNotice(t.menuWorkspace.success);
    } catch {
      setError(t.errorSave);
    } finally {
      quick.current = null;
      saveInProgress.current = false;
      setSaving(false);
    }
  }, [dirty, user, saved, t]);

  const saveCatalog = useCallback(async ({ checkOnly = false } = {}) => {
    if (saveInProgress.current || (checkOnly && !uncertainSave.current)) return;

    setError("");
    setConflict(false);
    setNotice("");
    saveInProgress.current = true;
    setSaving(true);
    let checkFailed = false;
    function acceptSave(submitted: Catalog, result: Catalog, photos: ReadonlyMap<string, PhotoDraft>) {
      const remaining = new Map(currentPhotos.current);
      const accepted = new Set<string>();
      for (const [id, draft] of photos) {
        // An open editor may still hold this exact draft in its Discard snapshot.
        const image = result.items.find((item) => item.id === id)?.image;
        if (image?.kind === "uploaded") draft.committedImageId = image.imageId;
        if (remaining.get(id) !== draft) continue;
        accepted.add(id);
        remaining.delete(id);
      }
      setCatalog((current) => reconcileCatalogSave(current, submitted, result, photos, accepted));
      currentPhotos.current = remaining;
      setPhotoDrafts(remaining);
      setSaved(result);
      setNotice(t.savedNotice);
      uncertainSave.current = null;
    }

    try {
      const previous = uncertainSave.current;
      if (previous) {
        const latestResponse = await fetch("/api/admin/catalog", { cache: "no-store" });
        if (!latestResponse.ok) throw new Error(t.errorSave);
        const latest = validateCatalog(await latestResponse.json());
        if (JSON.stringify(latest) === JSON.stringify(previous.expected)) {
          // Discard may have removed the staged file before we could verify its upload.
          if (!dirty) acceptSave(saved, latest, new Map());
          else acceptSave(previous.submitted, latest, previous.photos);
          return;
        }
        if (latest.revision !== previous.submitted.revision) {
          setConflict(true);
          throw new Error(t.errorSave);
        }
        uncertainSave.current = null;
        if (checkOnly || !dirty) {
          setNotice(t.menuWorkspace.unchanged);
          return;
        }
      }
      if (invalidPrice) {
        setShowPriceErrors(true);
        return;
      }
      setShowPriceErrors(false);
      const submittedDraft = structuredClone(catalog);
      const checked = validateCatalog({
        ...submittedDraft,
        items: submittedDraft.items.map((item) => photoDrafts.has(item.id) ? { ...item, image: null } : item),
      });
      const photos = new Map(checked.items.flatMap((item) => {
        const draft = photoDrafts.get(item.id);
        return draft ? [[item.id, draft] as const] : [];
      }));
      // Prepare every file before any upload, so an unreadable file blocks the whole save.
      for (const draft of photos.values()) {
        try {
          draft.jpeg ??= await resizePhoto(draft.file);
        } catch (cause) {
          throw new Error(cause instanceof PhotoTooDetailed ? t.photoTooDetailed : t.photoFailed);
        }
      }
      for (const item of checked.items) {
        const draft = photos.get(item.id);
        if (draft) item.image = { kind: "uploaded", imageId: await uploadPhotoDraft(draft, t.photoFailed) };
      }
      if (photos.size > 0) {
        uncertainSave.current = { submitted: submittedDraft, expected: { ...checked, revision: checked.revision + 1 }, photos };
      }
      // Keep explicit clears on the wire and the canonical catalog for recovery.
      const settings = { ...checked.settings };
      for (const key of contactKeys) settings[key] ??= "";
      const response = await fetch("/api/admin/catalog", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...checked, settings }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status < 500) uncertainSave.current = null;
        setConflict(response.status === 409);
        if (response.status === 400) {
          for (const draft of photos.values()) draft.uploaded = undefined;
        }
        throw new Error((data as { error?: string }).error || t.errorSave);
      }
      const result = validateCatalog(data);
      if (contactKeys.some(key => result.settings[key] !== checked.settings[key])) {
        setConflict(true);
        throw new Error(t.errorSave);
      }
      acceptSave(submittedDraft, result, photos);
      return true as const;
    } catch (cause) {
      checkFailed = checkOnly;
      setError(cause instanceof Error ? localizeError(cause.message, t) : t.errorSave);
    } finally {
      saveInProgress.current = false;
      setSaveUncertain(uncertainSave.current ? (checkFailed ? "checkFailed" : "pending") : null);
      setSaving(false);
    }
  }, [catalog, dirty, invalidPrice, photoDrafts, saved, t]);

  const signOut = useCallback(async () => {
    if (saveInProgress.current) return false;
    if (dirty && !window.confirm(t.confirmSignOut)) return false;
    sessionChanged();
    try {
      const response = await fetch("/api/auth/signout", { method: "POST" });
      sessionChanged(true);
      if (!response.ok) return;
      ordering.clear();
      quickRetry.current = null;
      setUser(null);
      replaceCatalog(createEmptyCatalog());
      setError("");
      setConflict(false);
      return true;
    } catch {
      return;
    }
  }, [dirty, ordering, replaceCatalog, t]);

  const value = useMemo(
    () => ({
      user,
      catalog,
      saved,
      loading,
      saving,
      saveUncertain,
      error: priceError || error,
      sessionError,
      catalogUnavailable: typeof failure !== "string",
      conflict,
      notice,
      dirty,
      priceDrafts,
      setPriceText,
      showPriceErrors,
      photoDrafts,
      setPhotoDraft,
      restoreDishPrices,
      uiLanguage,
      t,
      reload,
      updateCatalog,
      clearNotice,
      saveCatalog,
      operationalReads,
      ordering,
      editorExitRef,
      quickAvailability,
      pendingAvailability,
      markAvailabilityEdit,
      signOut,
      setDashboardLanguage,
    }),
    [
      user,
      catalog,
      saved,
      loading,
      saving,
      saveUncertain,
      priceError,
      error,
      sessionError,
      failure,
      conflict,
      notice,
      dirty,
      priceDrafts,
      setPriceText,
      showPriceErrors,
      photoDrafts,
      setPhotoDraft,
      restoreDishPrices,
      uiLanguage,
      t,
      reload,
      updateCatalog,
      clearNotice,
      saveCatalog,
      operationalReads,
      ordering,
      quickAvailability,
      pendingAvailability,
      markAvailabilityEdit,
      signOut,
      setDashboardLanguage,
    ],
  );

  return (
    <AdminCopyContext.Provider value={{ t, language: uiLanguage }}>
      <AdminContext.Provider value={value}>{children}</AdminContext.Provider>
    </AdminCopyContext.Provider>
  );
}

export function useAdmin() {
  const context = useContext(AdminContext);
  if (!context) throw new Error("useAdmin must be used within AdminProvider.");
  return context;
}
