"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  CartError, createCart, fetchCart, readCartCredential, saveCartCredential, updateCart, withCartLock,
} from "@/lib/cart";
import type { CartErrorKind, CartSnapshot } from "@/lib/cart";

type CartState = {
  enabled: boolean;
  loading: boolean;
  busy: boolean;
  cart: CartSnapshot | null;
  error: CartErrorKind | null;
  refresh: () => Promise<void>;
  add: (slug: string) => Promise<boolean>;
  changeQuantity: (slug: string, delta: -1 | 1 | null) => Promise<boolean>;
};

const disabled: CartState = {
  enabled: false, loading: false, busy: false, cart: null, error: null,
  refresh: async () => {}, add: async () => false, changeQuantity: async () => false,
};
const CartContext = createContext<CartState>(disabled);
const enabled = process.env.NEXT_PUBLIC_ENABLE_GUEST_CART === "true";
const base = process.env.NEXT_PUBLIC_API_BASE_URL;

export function cartErrorMessage(error: CartErrorKind): string {
  switch (error) {
    case "config": return "The cart is not configured yet.";
    case "storage": return "Cart storage is unavailable or invalid. Check your browser storage settings.";
    case "expired": return "Your guest cart has expired. Add products again to start a new cart.";
    case "conflict": return "The product or quantity is no longer available. Refresh your cart and try again.";
    case "unsupported": return "This browser cannot safely synchronize a guest cart. Please use a supported browser.";
    case "unavailable": return "The cart is unavailable right now. Please try again.";
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<CartSnapshot | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<CartErrorKind | null>(null);
  const pending = useRef(false);

  const report = useCallback((cause: unknown) => {
    const kind: CartErrorKind = cause instanceof CartError ? cause.kind : "unavailable";
    if (kind === "expired") setCart(null);
    setError(kind);
  }, []);

  const refresh = useCallback(async () => {
    if (!enabled || pending.current) return;
    pending.current = true;
    setLoading(true);
    try {
      const value = await withCartLock(async () => {
        const current = readCartCredential(window.localStorage);
        return current ? fetchCart(base, current.token) : null;
      });
      setCart(value);
      setError(null);
    } catch (cause) {
      report(cause);
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }, [report]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    pending.current = true;
    Promise.resolve()
      .then(() => withCartLock(async () => {
        const current = readCartCredential(window.localStorage);
        return current ? fetchCart(base, current.token) : null;
      }))
      .then((value) => { if (active) { setCart(value); setError(null); } })
      .catch((cause: unknown) => { if (active) report(cause); })
      .finally(() => { if (active) { pending.current = false; setLoading(false); } });
    return () => { active = false; pending.current = false; };
  }, [report]);

  useEffect(() => {
    if (!enabled) return;
    const onFocus = () => { void refresh(); };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  async function mutate(slug: string, change: "add" | -1 | 1 | null): Promise<boolean> {
    if (!enabled || pending.current) return false;
    pending.current = true;
    setBusy(true);
    try {
      const result = await withCartLock(async () => {
        let current = readCartCredential(window.localStorage);
        if (!current) {
          if (change !== "add") throw new CartError("expired");
          current = await createCart(base);
          saveCartCredential(window.localStorage, current);
        }
        let nextQuantity: number | null = null;
        if (change !== null) {
          const fresh = await fetchCart(base, current.token);
          const existing = fresh.items.find((item) => item.slug === slug)?.quantity ?? 0;
          if (change !== "add" && existing === 0) throw new CartError("conflict");
          nextQuantity = existing + (change === "add" ? 1 : change);
          if (nextQuantity < 1 || nextQuantity > 99) throw new CartError("conflict");
        }
        return updateCart(base, current.token, slug, nextQuantity);
      });
      setCart(result);
      setError(null);
      return true;
    } catch (cause) {
      report(cause);
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <CartContext.Provider value={{
      enabled, loading, busy, cart, error, refresh,
      add: (slug) => mutate(slug, "add"),
      changeQuantity: (slug, delta) => mutate(slug, delta),
    }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartState {
  return useContext(CartContext);
}

export function CartLink() {
  const { enabled: visible, cart } = useCart();
  if (!visible) return null;
  const count = cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  return <a href="/cart" aria-label={`Cart, ${count} ${count === 1 ? "item" : "items"}`}>Cart ({count})</a>;
}
