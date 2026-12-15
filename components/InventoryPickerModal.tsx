"use client";

import { useMemo, useState } from "react";
import { Check, Minus, Plus, Search, X } from "lucide-react";
import { formatCurrency } from "@/lib/format";
import type { Product } from "@/lib/types";

export interface CartEntry {
  product: Product;
  qty: number;
}

interface InventoryPickerModalProps {
  products: Product[];
  categories: string[];
  loading: boolean;
  error: string | null;
  cart: Record<string, CartEntry>;
  onAdd: (product: Product) => void;
  onUpdateQty: (productId: string, delta: number) => void;
  onClose: () => void;
}

export function InventoryPickerModal({
  products,
  categories,
  loading,
  error,
  cart,
  onAdd,
  onUpdateQty,
  onClose,
}: InventoryPickerModalProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== "ALL" && p.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku?.toLowerCase().includes(q) ?? false) ||
        (p.category?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [products, searchQuery, selectedCategory]);

  const cartEntries = useMemo(() => Object.values(cart), [cart]);
  const totalSelected = useMemo(
    () => cartEntries.reduce((sum, entry) => sum + entry.qty, 0),
    [cartEntries]
  );
  const selectedSubtotal = useMemo(
    () =>
      cartEntries.reduce(
        (sum, entry) => sum + entry.product.sell_price * entry.qty,
        0
      ),
    [cartEntries]
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-center bg-black/85"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inventory-picker-title"
    >
      <div className="flex h-full w-full max-w-md flex-col border-x border-[#242429] bg-[#09090B]">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#242429] bg-[#121215] px-3 py-2.5 pt-safe">
          <div>
            <h2
              id="inventory-picker-title"
              className="text-sm font-semibold text-[#F4F4F5]"
            >
              Select from Inventory
            </h2>
            <p className="text-[11px] text-[#9CA3AF]">
              Tap accessories one by one to add to bill
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inventory picker"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center border border-[#242429] bg-[#1A1A1F] text-[#9CA3AF] hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Search & Category Filters */}
        <div className="border-b border-[#242429] bg-[#09090B] px-3 pt-3 pb-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]"
              strokeWidth={1.75}
            />
            <input
              type="search"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search accessory, SKU, or category..."
              className="min-h-[44px] w-full border border-[#242429] bg-[#1A1A1F] pr-10 pl-9 text-sm text-[#F4F4F5] placeholder-[#9CA3AF] focus:border-[#DC2626] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute top-1/2 right-1 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-[#9CA3AF] hover:text-[#F4F4F5]"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            )}
          </div>

          <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory("ALL")}
              className={`min-h-[34px] shrink-0 border px-3 text-xs font-medium tracking-wide uppercase transition-colors ${
                selectedCategory === "ALL"
                  ? "border-[#DC2626] bg-[#DC2626] text-white"
                  : "border-[#242429] bg-[#121215] text-[#9CA3AF] hover:text-[#F4F4F5]"
              }`}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[34px] shrink-0 border px-3 text-xs font-medium tracking-wide transition-colors ${
                  selectedCategory === cat
                    ? "border-[#DC2626] bg-[#DC2626] text-white"
                    : "border-[#242429] bg-[#121215] text-[#9CA3AF] hover:text-[#F4F4F5]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Inventory Items List */}
        <div className="flex-1 space-y-2 overflow-y-auto px-3 py-3">
          {error ? (
            <div className="border border-[#DC2626] bg-[#121215] p-3 text-xs text-[#DC2626]">
              {error}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="border border-[#242429] bg-[#121215] p-6 text-center text-xs text-[#9CA3AF]">
              {loading
                ? "Loading inventory..."
                : "No accessories match your filter. Add items in the Inventory tab."}
            </div>
          ) : (
            filteredProducts.map((product) => {
              const inCartQty = cart[product.id]?.qty ?? 0;
              const isOut = product.stock_qty <= 0;
              const isLow = product.stock_qty <= product.low_stock_limit;
              const atLimit = inCartQty >= product.stock_qty;

              return (
                <div
                  key={product.id}
                  className={`flex min-h-[60px] items-center justify-between gap-2 border bg-[#121215] p-2.5 transition-colors ${
                    inCartQty > 0 ? "border-[#DC2626]" : "border-[#242429]"
                  }`}
                >
                  <button
                    type="button"
                    disabled={isOut || atLimit}
                    onClick={() => onAdd(product)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left disabled:opacity-50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[#F4F4F5]">
                        {product.name}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#9CA3AF]">
                        {product.category && (
                          <span className="border border-[#242429] bg-[#1A1A1F] px-1.5 py-0.5">
                            {product.category}
                          </span>
                        )}
                        <span
                          className={`tabular-nums px-1.5 py-0.5 font-medium ${
                            isOut || isLow
                              ? "bg-[#DC2626] text-white"
                              : "border border-[#16A34A] text-[#16A34A]"
                          }`}
                        >
                          {isOut ? "OUT" : `${product.stock_qty} left`}
                        </span>
                      </div>
                    </div>
                    <span className="tabular-nums shrink-0 text-sm font-semibold text-[#F4F4F5]">
                      {formatCurrency(product.sell_price)}
                    </span>
                  </button>

                  {inCartQty > 0 ? (
                    <div className="flex shrink-0 items-center border border-[#242429] bg-[#1A1A1F]">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(product.id, -1)}
                        aria-label={`Decrease ${product.name}`}
                        className="flex h-10 w-10 items-center justify-center text-[#F4F4F5] hover:bg-[#242429]"
                      >
                        <Minus className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                      <span className="tabular-nums min-w-[28px] text-center text-xs font-semibold text-[#F4F4F5]">
                        {inCartQty}
                      </span>
                      <button
                        type="button"
                        disabled={atLimit}
                        onClick={() => onUpdateQty(product.id, 1)}
                        aria-label={`Increase ${product.name}`}
                        className="flex h-10 w-10 items-center justify-center text-[#F4F4F5] hover:bg-[#242429] disabled:opacity-30"
                      >
                        <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isOut}
                      onClick={() => onAdd(product)}
                      aria-label={`Add ${product.name}`}
                      className="flex min-h-[40px] shrink-0 items-center gap-1 border border-[#242429] bg-[#1A1A1F] px-3 text-xs font-semibold text-[#F4F4F5] hover:border-[#DC2626] disabled:opacity-30"
                    >
                      <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Add
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Sticky Modal Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[#242429] bg-[#121215] px-3 py-2.5 pb-safe">
          <div className="min-w-0">
            <p className="tabular-nums text-[11px] text-[#9CA3AF]">
              {totalSelected} {totalSelected === 1 ? "item" : "items"} selected
            </p>
            <p className="tabular-nums text-base font-bold text-[#F4F4F5]">
              {formatCurrency(selectedSubtotal)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[46px] shrink-0 items-center gap-1.5 bg-[#DC2626] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#B91C1C]"
          >
            <Check className="h-4 w-4" strokeWidth={1.75} />
            Done ({totalSelected})
          </button>
        </div>
      </div>
    </div>
  );
}
