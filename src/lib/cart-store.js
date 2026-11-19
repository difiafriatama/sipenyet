"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

const STORAGE_KEY = "sipenyet_cart";
const CHANGE_EVENT = "sipenyet_cart_updated";
const EMPTY_CART = "{}";

function readCart() {
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) || EMPTY_CART);
  } catch {
    return {};
  }
}

function getSnapshot() {
  return JSON.stringify(readCart());
}

function getServerSnapshot() {
  return EMPTY_CART;
}

function subscribe(callback) {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

export function useCart() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const cart = useMemo(() => JSON.parse(snapshot), [snapshot]);
  const setCart = useCallback((update) => {
    const current = readCart();
    const next = typeof update === "function" ? update(current) : update;
    if (Object.keys(next).length) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    else window.localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  return [cart, setCart];
}
