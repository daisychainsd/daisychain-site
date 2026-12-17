"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export interface CartItem {
  variantId: string;
  productId: string;
  handle: string;
  title: string;
  variantTitle: string;
  price: number;
  currency: string;
  imageUrl: string;
  quantity: number;
  type?: "physical" | "digital";
  slug?: string;
  trackKey?: string;
  releaseTitle?: string;
}

interface CartContextValue {
  items: CartItem[];
  hydrated: boolean;
  itemCount: number;
  subtotal: number;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  addItem: (item: Omit<CartItem, "quantity">, quantity?: number, openDrawer?: boolean) => void;
  removeItem: (variantId: string) => void;
  updateQuantity: (variantId: string, quantity: number) => void;
  clearCart: () => void;
  clearPhysicalItems: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

const STORAGE_KEY = "dc-cart";

function loadCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveCart(items: CartItem[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // storage full or unavailable
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  // undefined = still checking, null = signed out
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const hadItems = useRef(false);
  const pathname = usePathname();

  useEffect(() => {
    // The server cannot read localStorage; hydrate the persisted cart after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItems(loadCart());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) saveCart(items);
  }, [items, hydrated]);

  useEffect(() => {
    const { data } = createClient()?.auth.onAuthStateChange(
      (_event: string, session: { user?: { id: string } } | null) => setUserId(session?.user?.id ?? null),
    ) ?? {};
    return () => data?.subscription.unsubscribe();
  }, []);

  // Signed-in carts are mirrored to the server for cart reminders. An empty cart
  // is only sent if it had items on this page, so opening the site on a second
  // device doesn't wipe the cart saved from the first.
  useEffect(() => {
    if (!hydrated) return;
    if (items.length > 0) hadItems.current = true;
    if (!userId || !hadItems.current) return;
    const timer = setTimeout(() => {
      fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
        keepalive: true,
      }).catch(() => {}); // best effort: the local cart is what checkout uses
    }, 1000);
    return () => clearTimeout(timer);
  }, [items, hydrated, userId]);

  // Reminder emails link to ?cart=open. Use this browser's cart if it has one,
  // otherwise restore the saved cart, signing in first if needed.
  useEffect(() => {
    if (!hydrated || userId === undefined) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("cart") !== "open") return;
    if (items.length === 0 && !userId) {
      window.location.replace(`/login?redirect=${encodeURIComponent("/shop?cart=open")}`);
      return;
    }
    url.searchParams.delete("cart");
    window.history.replaceState(null, "", url);
    if (items.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIsOpen(true);
      return;
    }
    fetch("/api/cart")
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((saved: { items: CartItem[] }) => {
        setItems((current) => (current.length ? current : saved.items));
        setIsOpen(true);
      })
      .catch(() => setIsOpen(true));
  }, [items, hydrated, userId, pathname]);

  const addItem = useCallback(
    (item: Omit<CartItem, "quantity">, quantity = 1, openDrawer = true) => {
      setItems((prev) => {
        const existing = prev.find((i) => i.variantId === item.variantId);
        if (existing) {
          // Digital items are always qty 1 — don't increment
          if (item.type === "digital") return prev;
          return prev.map((i) =>
            i.variantId === item.variantId
              ? { ...i, quantity: i.quantity + quantity }
              : i,
          );
        }
        return [...prev, { ...item, quantity }];
      });
      if (openDrawer) setIsOpen(true);
    },
    [],
  );

  const removeItem = useCallback((variantId: string) => {
    setItems((prev) => prev.filter((i) => i.variantId !== variantId));
  }, []);

  const updateQuantity = useCallback((variantId: string, quantity: number) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((i) => i.variantId !== variantId));
    } else {
      setItems((prev) =>
        prev.map((i) => (i.variantId === variantId ? { ...i, quantity } : i)),
      );
    }
  }, []);

  const clearCart = useCallback(() => setItems([]), []);

  const clearPhysicalItems = useCallback(() => setItems((prev) => prev.filter((i) => i.type === "digital")), []);

  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        hydrated,
        itemCount,
        subtotal,
        isOpen,
        setIsOpen,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        clearPhysicalItems,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
