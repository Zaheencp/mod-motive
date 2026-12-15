"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Product } from "./types";

const CATALOG_CACHE_KEY = "mod_motive_catalog_cache_v1";

export interface CatalogStore {
  products: Product[];
  categories: string[];
  loading: boolean;
  error: string | null;
  refreshCatalog: () => Promise<void>;
  upsertProduct: (product: Product) => void;
  removeProduct: (productId: string) => void;
  deductStock: (
    items: Array<{ product_id: string | null; qty: number }>
  ) => void;
}

function sortProducts(list: Product[]): Product[] {
  return [...list].sort((a, b) => a.name.localeCompare(b.name));
}

function readCachedCatalog(): Product[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CATALOG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? sortProducts(parsed as Product[]) : null;
  } catch {
    return null;
  }
}

function writeCachedCatalog(products: Product[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(products));
  } catch {
    // Ignore storage quota errors in private mode
  }
}

function clearCachedCatalog(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(CATALOG_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function useProductCatalog(
  authenticated: boolean,
  onUnauthorized: () => void
): CatalogStore {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState<boolean>(authenticated);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const hasDataRef = useRef(false);

  const commitProducts = useCallback((next: Product[]) => {
    const sorted = sortProducts(next);
    setProducts(sorted);
    writeCachedCatalog(sorted);
    hasDataRef.current = true;
  }, []);

  const refreshCatalog = useCallback(async () => {
    if (!authenticated) return;
    if (inFlightRef.current) {
      return inFlightRef.current;
    }

    const task = (async () => {
      try {
        const res = await fetch("/api/products", { cache: "no-store" });
        if (res.status === 401) {
          clearCachedCatalog();
          onUnauthorized();
          return;
        }
        const data = (await res.json().catch(() => ({}))) as {
          products?: Product[];
          error?: string;
        };
        if (!res.ok) {
          setError(data.error ?? "Failed to load inventory.");
          return;
        }
        setError(null);
        commitProducts(data.products ?? []);
      } catch {
        if (!hasDataRef.current) {
          setError("Network error while loading inventory.");
        }
      } finally {
        setLoading(false);
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = task;
    return task;
  }, [authenticated, commitProducts, onUnauthorized]);

  useEffect(() => {
    if (!authenticated) {
      hasDataRef.current = false;
      clearCachedCatalog();
      return;
    }

    let cancelled = false;

    // Hydrate last cached inventory immediately so UI renders in 0ms while Neon syncs
    Promise.resolve().then(() => {
      if (cancelled) return;
      const cached = readCachedCatalog();
      if (cached) {
        setProducts(cached);
        setLoading(false);
        hasDataRef.current = true;
      }
    });

    fetch("/api/products", { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401) {
          clearCachedCatalog();
          onUnauthorized();
          return;
        }
        const data = (await res.json().catch(() => ({}))) as {
          products?: Product[];
          error?: string;
        };
        if (!res.ok) {
          setError(data.error ?? "Failed to load inventory.");
          return;
        }
        setError(null);
        commitProducts(data.products ?? []);
      })
      .catch(() => {
        if (!cancelled && !hasDataRef.current) {
          setError("Network error while loading inventory.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authenticated, commitProducts, onUnauthorized]);

  const categories = useMemo(
    () =>
      Array.from(
        new Set(
          products
            .map((p) => p.category?.trim() ?? "")
            .filter((c) => c.length > 0)
        )
      ).sort((a, b) => a.localeCompare(b)),
    [products]
  );

  const upsertProduct = useCallback((product: Product) => {
    setError(null);
    setProducts((prev) => {
      const idx = prev.findIndex((p) => p.id === product.id);
      const next =
        idx === -1
          ? sortProducts([...prev, product])
          : sortProducts(prev.map((p, i) => (i === idx ? product : p)));
      writeCachedCatalog(next);
      return next;
    });
    hasDataRef.current = true;
  }, []);

  const removeProduct = useCallback((productId: string) => {
    setError(null);
    setProducts((prev) => {
      const next = prev.filter((p) => p.id !== productId);
      writeCachedCatalog(next);
      return next;
    });
  }, []);

  const deductStock = useCallback(
    (items: Array<{ product_id: string | null; qty: number }>) => {
      const qtyById = new Map<string, number>();
      for (const item of items) {
        if (!item.product_id) continue;
        qtyById.set(
          item.product_id,
          (qtyById.get(item.product_id) ?? 0) + item.qty
        );
      }
      if (qtyById.size === 0) return;

      setProducts((prev) => {
        const next = prev.map((product) => {
          const used = qtyById.get(product.id);
          if (!used) return product;
          return {
            ...product,
            stock_qty: Math.max(0, product.stock_qty - used),
          };
        });
        writeCachedCatalog(next);
        return next;
      });
    },
    []
  );

  return {
    products,
    categories,
    loading,
    error,
    refreshCatalog,
    upsertProduct,
    removeProduct,
    deductStock,
  };
}
