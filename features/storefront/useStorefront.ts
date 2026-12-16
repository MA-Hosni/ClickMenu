"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CartItem, Catalog, Language, MenuItem } from "../../lib/types";
import { createEmptyCatalog } from "../catalog/menu-data";
import {
  addToCart as addCartItem,
  sanitizeCart,
  stepCartQuantity,
} from "../../lib/cart";
import { useLocale } from "../../lib/use-locale";
import { copy } from "./i18n/copy";
import { getDineInStorage, loadDineInCart, readCartSnapshot, saveDineInCart, tableCartStorageKey, withDineInTableLock } from "./dine-in-order";


const RESTAURANT_KEY = "the-hood";

interface ScopedCartState {
  scope: string;
  items: CartItem[];
  problem?: "changed" | "unsaved";
}

export function visibleCartForScope(state: ScopedCartState, scope: string): CartItem[] {
  return state.scope === scope ? state.items : [];
}

export function cartStateCanPersist(state: ScopedCartState, loadedScope: string, scope: string): boolean {
  return Boolean(scope) && state.scope === scope && loadedScope === scope;
}

export function useStorefront(
  tableContext = "",
  initialCatalog?: Catalog,
  dineInTableToken?: string,
  sessions = false,
) {
  const [catalog, setCatalog] = useState<Catalog>(
    () => initialCatalog ?? createEmptyCatalog(),
  );
  const [language, setLanguage] = useLocale("storefront");
  const [tableFromLink, setTableFromLink] = useState(tableContext);
  const cartScope = dineInTableToken
    ? `table:${dineInTableToken}`
    : `tabletap:cart:v1:${RESTAURANT_KEY}`;
  const [cartState, setCartState] = useState<ScopedCartState>({ scope: "", items: [] });
  const local = useRef<{
    scope: string;
    draft: { items: CartItem[]; base: string | null } | null;
  }>({ scope: cartScope, draft: null });
  useEffect(() => {
    local.current = { scope: cartScope, draft: null };
    return () => { local.current = { scope: "", draft: null }; };
  }, [cartScope]);
  const [loadedScope, setLoadedScope] = useState("");
  const cart = visibleCartForScope(cartState, cartScope);
  const scopeReady = loadedScope === cartScope;
  const [loading, setLoading] = useState(!initialCatalog);
  const [error, setError] = useState("");
  const [reloadCount, setReloadCount] = useState(0);
  const [notice, setNotice] = useState("");
  const t = copy[language];

  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    queueMicrotask(() => {
      if (!live) return;
      setTableFromLink(tableContext);
      if (!initialCatalog || reloadCount > 0) setLoading(true);
      setError("");
    });

    const catalogRequest = initialCatalog && reloadCount === 0
      ? Promise.resolve(initialCatalog)
      : fetch("/api/catalog", { signal: controller.signal }).then(
          async (response) => {
            if (!response.ok) throw new Error("Menu unavailable");
            return (await response.json()) as Catalog;
          },
        );

    catalogRequest
      .then(async (data) => {
        if (!live) return;
        setCatalog(data);
        const key = cartScope;
        const storage = getDineInStorage();
        if (dineInTableToken) {
          const items = storage ? await loadDineInCart(storage, dineInTableToken) : [];
          if (!live) return;
          if (!local.current.draft) setCartState({ scope: key, items });
        }
        else {
          try {
            setCartState({ scope: key, items: sanitizeCart(JSON.parse(storage?.getItem(key) || "[]"), data.items) });
          } catch {
            setCartState({ scope: key, items: [] });
          }
        }
        setLoadedScope(key);
        setLoading(false);
      })
      .catch((cause: unknown) => {
        if (
          live &&
          !(cause instanceof DOMException && cause.name === "AbortError")
        ) {
          setError("menu");
          setLoading(false);
        }
      });

    return () => {
      live = false;
      controller.abort();
    };
  }, [cartScope, dineInTableToken, initialCatalog, reloadCount, tableContext]);

  useEffect(() => {
    if (sessions || !cartStateCanPersist(cartState, loadedScope, cartScope)) return;
    const storage = getDineInStorage();
    if (storage) {
      if (dineInTableToken) void saveDineInCart(storage, dineInTableToken, cartState.items);
      else {
        try { storage.setItem(cartScope, JSON.stringify(cartState.items)); } catch {}
      }
    }
  }, [cartScope, cartState, dineInTableToken, loadedScope, sessions]);

  useEffect(() => {
    if (!sessions || !dineInTableToken) return;
    const storage = getDineInStorage();
    if (!storage) return;
    const sync = async (event: StorageEvent) => {
      if (event.key !== await tableCartStorageKey(dineInTableToken)) return;
      await withDineInTableLock(dineInTableToken, async () => {
        const snapshot = await readCartSnapshot(storage, dineInTableToken);
        if (local.current.scope !== cartScope) return;
        const draft = local.current.draft;
        setCartState(current => current.scope !== cartScope ? current : draft
          ? { ...current, problem: draft.base === snapshot.raw ? "unsaved" : "changed" }
          : { scope: cartScope, items: snapshot.items });
      }).catch(() => { /* Keep the visible cart if a sibling's write cannot be read. */ });
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [cartScope, dineInTableToken, sessions]);

  const editCart = useCallback((change: (items: CartItem[]) => CartItem[], action: "add" | "edit" | "restore" = "edit") => {
    if (!sessions || !dineInTableToken) {
      setCartState(current => current.scope === cartScope
        ? { scope: cartScope, items: change(current.items) } : current);
      if (action === "add") setNotice(t.saved);
      return;
    }

    // The next lock holder can run before React commits the preceding edit.
    // Keep only failed writes here and never replay them over another tab's cart.
    const apply = async (snapshot: Awaited<ReturnType<typeof readCartSnapshot>> | null) => {
      if (local.current.scope !== cartScope) return;
      const draft = local.current.draft;
      const conflict = !!draft && !!snapshot && draft.base !== snapshot.raw;
      const discard = action === "restore" && !!snapshot;
      const items = discard ? snapshot.items : change(draft?.items ?? snapshot?.items ?? cart);
      const saved = discard || (!!snapshot && !conflict && !!storage &&
        await saveDineInCart(storage, dineInTableToken, items));
      if (local.current.scope !== cartScope) return;
      local.current.draft = saved ? null : { items, base: draft ? draft.base : snapshot?.raw ?? null };
      setCartState(current => current.scope === cartScope
        ? { scope: cartScope, items, problem: saved ? undefined : conflict ? "changed" : "unsaved" }
        : current);
      if (action === "add") setNotice(saved ? t.saved : t.cartUnsaved);
    };
    const storage = getDineInStorage();
    let entered = false;
    void withDineInTableLock(dineInTableToken, async () => {
      entered = true;
      const snapshot = storage ? await readCartSnapshot(storage, dineInTableToken).catch(() => null) : null;
      await apply(snapshot);
    }).catch(() => { if (!entered) void apply(null); });
  }, [cart, cartScope, dineInTableToken, sessions, t]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  const addItem = useCallback(
    (item: MenuItem, optionIds: string[] = [], quantity = 1) => {
      editCart(items => addCartItem(items, item, optionIds, quantity), "add");
    },
    [editCart],
  );
  const changeQuantity = useCallback((key: string, step: -1 | 0 | 1) => {
    editCart(items => stepCartQuantity(items, key, step));
  }, [editCart]);
  const clearCart = useCallback(() => {
    setCartState((current) => current.scope === cartScope
      ? { scope: cartScope, items: [] }
      : current);
  }, [cartScope, setCartState]);
  const replaceCart = useCallback((next: CartItem[]) => {
    setCartState((current) => current.scope === cartScope && !current.problem
      ? { scope: cartScope, items: next }
      : current);
  }, [cartScope, setCartState]);
  const changeLanguage = useCallback((next: Language) => {
    setLanguage(next);
  }, [setLanguage]);
  const retry = useCallback(() => setReloadCount((count) => count + 1), []);
  const clearNotice = useCallback(() => setNotice(""), []);

  return {
    catalog,
    cartProblem: cartState.scope === cartScope ? cartState.problem : undefined,
    recoverCart: () => editCart(items => items, cartState.problem === "changed" ? "restore" : "edit"),
    language,
    tableFromLink,
    cart,
    loading: loading || (!scopeReady && !error),
    catalogLoading: loading,
    error,
    notice,
    t,
    addItem,
    changeQuantity,
    clearCart,
    replaceCart,
    changeLanguage,
    retry,
    clearNotice,
  };
}
