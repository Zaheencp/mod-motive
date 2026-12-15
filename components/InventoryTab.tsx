"use client";

import { useMemo, useState } from "react";
import {
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { formatCurrency } from "@/lib/format";
import type { Product } from "@/lib/types";
import type { CatalogStore } from "@/lib/use-catalog";

interface InventoryTabProps {
  catalog: CatalogStore;
  onUnauthorized: () => void;
}

interface ProductFormState {
  name: string;
  sku: string;
  category: string;
  cost_price: string;
  sell_price: string;
  stock_qty: string;
  low_stock_limit: string;
}

const EMPTY_FORM: ProductFormState = {
  name: "",
  sku: "",
  category: "",
  cost_price: "",
  sell_price: "",
  stock_qty: "0",
  low_stock_limit: "3",
};

export function InventoryTab({ catalog, onUnauthorized }: InventoryTabProps) {
  const {
    products,
    categories,
    loading,
    error: catalogError,
    refreshCatalog,
    upsertProduct,
    removeProduct,
  } = catalog;
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

  const error = actionError ?? catalogError;

  const handleManualRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setActionError(null);
    try {
      await refreshCatalog();
    } finally {
      setRefreshing(false);
    }
  };

  const lowStockCount = useMemo(
    () => products.filter((p) => p.stock_qty <= p.low_stock_limit).length,
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== "ALL" && p.category !== selectedCategory) {
        return false;
      }
      if (lowStockOnly && p.stock_qty > p.low_stock_limit) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku?.toLowerCase().includes(q) ?? false) ||
        (p.category?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [products, searchQuery, selectedCategory, lowStockOnly]);

  const availableCategories = useMemo(() => {
    const merged = new Set<string>(categories);
    for (const cat of customCategories) {
      if (cat.trim()) merged.add(cat.trim());
    }
    if (form.category.trim()) {
      merged.add(form.category.trim());
    }
    return Array.from(merged).sort((a, b) => a.localeCompare(b));
  }, [categories, customCategories, form.category]);

  const openAddModal = () => {
    setEditingProduct(null);
    setForm(EMPTY_FORM);
    setCreatingCategory(false);
    setNewCategoryName("");
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setForm({
      name: product.name,
      sku: product.sku ?? "",
      category: product.category ?? "",
      cost_price: String(product.cost_price),
      sell_price: String(product.sell_price),
      stock_qty: String(product.stock_qty),
      low_stock_limit: String(product.low_stock_limit),
    });
    setCreatingCategory(false);
    setNewCategoryName("");
    setFormError(null);
    setModalOpen(true);
  };

  const handleConfirmNewCategory = () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      setCreatingCategory(false);
      return;
    }
    const existingMatch = availableCategories.find(
      (c) => c.toLowerCase() === trimmed.toLowerCase()
    );
    const chosen = existingMatch ?? trimmed;
    if (!existingMatch) {
      setCustomCategories((prev) => [...prev, chosen]);
    }
    setForm((prev) => ({ ...prev, category: chosen }));
    setNewCategoryName("");
    setCreatingCategory(false);
  };

  const handleQuickRestock = async (product: Product, delta = 1) => {
    setBusyId(product.id);
    setActionError(null);
    // Optimistically update stock so +1 feels instant
    upsertProduct({ ...product, stock_qty: product.stock_qty + delta });

    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restock_delta: delta }),
      });
      if (res.status === 401) {
        upsertProduct(product);
        onUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        product?: Product;
        error?: string;
      };
      if (!res.ok || !data.product) {
        upsertProduct(product);
        setActionError(data.error ?? "Failed to update stock.");
        return;
      }
      upsertProduct(data.product);
    } catch {
      upsertProduct(product);
      setActionError("Network error while updating stock.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.name.trim()) {
      setFormError("Product name is required.");
      return;
    }

    const costPrice = Number(form.cost_price);
    const sellPrice = Number(form.sell_price);
    const stockQty = Number(form.stock_qty);
    const lowStockLimit = Number(form.low_stock_limit);

    if (!Number.isFinite(costPrice) || costPrice < 0) {
      setFormError("Enter a valid non-negative buy cost.");
      return;
    }
    if (!Number.isFinite(sellPrice) || sellPrice < 0) {
      setFormError("Enter a valid non-negative sell price.");
      return;
    }
    if (!Number.isInteger(stockQty) || stockQty < 0) {
      setFormError("Stock quantity must be a whole number.");
      return;
    }
    if (!Number.isInteger(lowStockLimit) || lowStockLimit < 0) {
      setFormError("Low stock limit must be a whole number.");
      return;
    }

    setSaving(true);
    try {
      const resolvedCategory =
        creatingCategory && newCategoryName.trim()
          ? newCategoryName.trim()
          : form.category.trim();

      const payload = {
        name: form.name.trim(),
        sku: form.sku.trim() || null,
        category: resolvedCategory || null,
        cost_price: costPrice,
        sell_price: sellPrice,
        stock_qty: stockQty,
        low_stock_limit: lowStockLimit,
      };

      const url = editingProduct
        ? `/api/products/${editingProduct.id}`
        : "/api/products";
      const method = editingProduct ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.status === 401) {
        onUnauthorized();
        return;
      }

      const data = (await res.json().catch(() => ({}))) as {
        product?: Product;
        error?: string;
      };
      if (!res.ok || !data.product) {
        setFormError(data.error ?? "Failed to save accessory.");
        return;
      }

      upsertProduct(data.product);
      setModalOpen(false);
    } catch {
      setFormError("Network error while saving accessory.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/products/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!res.ok) {
        setActionError(data.error ?? "Failed to delete accessory.");
        return;
      }
      removeProduct(deleteTarget.id);
      setDeleteTarget(null);
      setModalOpen(false);
    } catch {
      setActionError("Network error while deleting accessory.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col pb-6">
      {/* Top Action & Filter Bar */}
      <div className="border-b border-[#242429] bg-[#09090B] px-3 pt-3 pb-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]"
              strokeWidth={1.75}
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search stock or SKU..."
              className="min-h-[44px] w-full border border-[#242429] bg-[#1A1A1F] pr-3 pl-9 text-sm text-[#F4F4F5] placeholder-[#9CA3AF] focus:border-[#DC2626] focus:outline-none"
            />
          </div>
          <button
            type="button"
            disabled={refreshing}
            onClick={handleManualRefresh}
            aria-label="Refresh inventory"
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center border border-[#242429] bg-[#1A1A1F] text-[#9CA3AF] hover:border-[#9CA3AF] hover:text-[#F4F4F5] disabled:opacity-40"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
              strokeWidth={1.75}
            />
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="flex min-h-[44px] shrink-0 items-center gap-1.5 bg-[#DC2626] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#B91C1C]"
          >
            <Plus className="h-4 w-4" strokeWidth={1.75} />
            Add Accessory
          </button>
        </div>

        <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setLowStockOnly((prev) => !prev)}
            className={`tabular-nums min-h-[34px] shrink-0 border px-3 text-xs font-semibold transition-colors ${
              lowStockOnly
                ? "border-[#DC2626] bg-[#DC2626] text-white"
                : "border-[#242429] bg-[#121215] text-[#DC2626]"
            }`}
          >
            Low Stock ({lowStockCount})
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory("ALL")}
            className={`min-h-[34px] shrink-0 border px-3 text-xs font-medium uppercase ${
              selectedCategory === "ALL"
                ? "border-[#F4F4F5] bg-[#1A1A1F] text-[#F4F4F5]"
                : "border-[#242429] bg-[#121215] text-[#9CA3AF]"
            }`}
          >
            All
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`min-h-[34px] shrink-0 border px-3 text-xs font-medium ${
                selectedCategory === cat
                  ? "border-[#F4F4F5] bg-[#1A1A1F] text-[#F4F4F5]"
                  : "border-[#242429] bg-[#121215] text-[#9CA3AF]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Inventory Rows */}
      <div className="space-y-2 px-3 pt-3">
        {error && (
          <div className="border border-[#DC2626] bg-[#121215] p-3 text-xs text-[#DC2626]">
            {error}
          </div>
        )}

        {filteredProducts.length === 0 ? (
          <div className="border border-[#242429] bg-[#121215] p-6 text-center text-xs text-[#9CA3AF]">
            {loading ? "Loading inventory..." : "No accessories found."}
          </div>
        ) : (
          filteredProducts.map((product) => {
            const isLow = product.stock_qty <= product.low_stock_limit;
            const marginPct =
              product.sell_price > 0
                ? ((product.sell_price - product.cost_price) /
                    product.sell_price) *
                  100
                : 0;
            const isBusy = busyId === product.id;

            return (
              <div
                key={product.id}
                className="border border-[#242429] bg-[#121215] p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#F4F4F5]">
                      {product.name}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#9CA3AF]">
                      {product.category && (
                        <span className="border border-[#242429] bg-[#1A1A1F] px-1.5 py-0.5 text-[#F4F4F5]">
                          {product.category}
                        </span>
                      )}
                      {product.sku && (
                        <span className="tabular-nums">SKU: {product.sku}</span>
                      )}
                    </div>
                  </div>

                  <span
                    className={`tabular-nums shrink-0 px-2 py-1 text-xs font-semibold ${
                      isLow
                        ? "bg-[#DC2626] text-white"
                        : "border border-[#16A34A] bg-[#09090B] text-[#16A34A]"
                    }`}
                  >
                    QTY {product.stock_qty}
                  </span>
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#242429] pt-2.5">
                  <div className="grid grid-cols-3 gap-3 text-[11px]">
                    <div>
                      <span className="block text-[#9CA3AF]">Buy</span>
                      <span className="tabular-nums font-medium text-[#F4F4F5]">
                        {formatCurrency(product.cost_price)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[#9CA3AF]">Sell</span>
                      <span className="tabular-nums font-semibold text-[#F4F4F5]">
                        {formatCurrency(product.sell_price)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[#9CA3AF]">Margin</span>
                      <span
                        className={`tabular-nums font-semibold ${
                          marginPct >= 0 ? "text-[#16A34A]" : "text-[#DC2626]"
                        }`}
                      >
                        {marginPct.toFixed(1)}%
                      </span>
                    </div>
                  </div>

                  <div className="relative flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleQuickRestock(product, 1)}
                      className="tabular-nums flex min-h-[38px] items-center gap-1 border border-[#242429] bg-[#1A1A1F] px-2.5 text-xs font-semibold text-[#F4F4F5] hover:border-[#16A34A] hover:text-[#16A34A] disabled:opacity-40"
                    >
                      +1
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMenuId((prev) =>
                          prev === product.id ? null : product.id
                        )
                      }
                      aria-label={`Actions for ${product.name}`}
                      aria-expanded={openMenuId === product.id}
                      className="flex min-h-[38px] min-w-[38px] items-center justify-center border border-[#242429] bg-[#1A1A1F] text-[#9CA3AF] hover:border-[#9CA3AF] hover:text-[#F4F4F5]"
                    >
                      <MoreVertical className="h-4 w-4" strokeWidth={1.75} />
                    </button>

                    {openMenuId === product.id && (
                      <>
                        <div
                          className="fixed inset-0 z-10"
                          onClick={() => setOpenMenuId(null)}
                        />
                        <div
                          role="menu"
                          className="absolute top-full right-0 z-20 mt-1 w-40 border border-[#242429] bg-[#1A1A1F]"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              openEditModal(product);
                            }}
                            className="flex min-h-[42px] w-full items-center gap-2 px-3 text-left text-xs font-medium text-[#F4F4F5] hover:bg-[#242429]"
                          >
                            <Pencil
                              className="h-3.5 w-3.5 text-[#9CA3AF]"
                              strokeWidth={1.75}
                            />
                            Edit / Restock
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              setDeleteTarget(product);
                            }}
                            className="flex min-h-[42px] w-full items-center gap-2 border-t border-[#242429] px-3 text-left text-xs font-semibold text-[#DC2626] hover:bg-[#242429]"
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                            Delete Item
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add / Edit Accessory Sheet */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 sm:items-center"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveProduct}
            className="w-full max-w-md border border-[#242429] bg-[#121215] p-4 pb-6"
          >
            <div className="flex items-center justify-between border-b border-[#242429] pb-3">
              <h2 className="text-base font-semibold text-[#F4F4F5]">
                {editingProduct ? "Edit / Restock Accessory" : "Add Accessory"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center border border-[#242429] bg-[#1A1A1F] text-[#9CA3AF]"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="mt-3 space-y-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">
                  Accessory Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. H4 LED Headlight Pair 120W"
                  className="min-h-[44px] w-full border border-[#242429] bg-[#1A1A1F] px-3 text-sm text-[#F4F4F5] placeholder-[#9CA3AF]/60 focus:border-[#DC2626] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">
                  Category
                </label>
                {creatingCategory ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      autoFocus
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleConfirmNewCategory();
                        }
                      }}
                      placeholder="New category name (e.g. Lighting)"
                      className="min-h-[44px] flex-1 border border-[#DC2626] bg-[#1A1A1F] px-3 text-sm text-[#F4F4F5] placeholder-[#9CA3AF]/60 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleConfirmNewCategory}
                      className="min-h-[44px] shrink-0 bg-[#DC2626] px-3 text-xs font-semibold text-white hover:bg-[#B91C1C]"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingCategory(false);
                        setNewCategoryName("");
                      }}
                      aria-label="Cancel new category"
                      className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center border border-[#242429] bg-[#1A1A1F] text-[#9CA3AF] hover:text-[#F4F4F5]"
                    >
                      <X className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <select
                      value={form.category}
                      onChange={(e) =>
                        setForm({ ...form, category: e.target.value })
                      }
                      className="min-h-[44px] flex-1 border border-[#242429] bg-[#1A1A1F] px-3 text-sm text-[#F4F4F5] focus:border-[#DC2626] focus:outline-none"
                    >
                      <option value="">No Category</option>
                      {availableCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        setNewCategoryName("");
                        setCreatingCategory(true);
                      }}
                      className="flex min-h-[44px] shrink-0 items-center gap-1 border border-[#242429] bg-[#1A1A1F] px-3 text-xs font-semibold text-[#F4F4F5] hover:border-[#DC2626]"
                    >
                      <Plus className="h-3.5 w-3.5 text-[#DC2626]" strokeWidth={1.75} />
                      New
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">
                  SKU (Optional)
                </label>
                <input
                  type="text"
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  placeholder="LED-H4-120"
                  className="min-h-[44px] w-full border border-[#242429] bg-[#1A1A1F] px-3 text-sm text-[#F4F4F5] placeholder-[#9CA3AF]/60 focus:border-[#DC2626] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">
                    Buy Cost (₹) *
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    required
                    value={form.cost_price}
                    onChange={(e) =>
                      setForm({ ...form, cost_price: e.target.value })
                    }
                    className="tabular-nums min-h-[44px] w-full border border-[#242429] bg-[#1A1A1F] px-3 text-sm text-[#F4F4F5] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">
                    Sell Price (₹) *
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    required
                    value={form.sell_price}
                    onChange={(e) =>
                      setForm({ ...form, sell_price: e.target.value })
                    }
                    className="tabular-nums min-h-[44px] w-full border border-[#242429] bg-[#1A1A1F] px-3 text-sm text-[#F4F4F5] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">
                    Stock Qty *
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    step="1"
                    required
                    value={form.stock_qty}
                    onChange={(e) =>
                      setForm({ ...form, stock_qty: e.target.value })
                    }
                    className="tabular-nums min-h-[44px] w-full border border-[#242429] bg-[#1A1A1F] px-3 text-sm text-[#F4F4F5] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">
                    Low Stock Limit
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    step="1"
                    required
                    value={form.low_stock_limit}
                    onChange={(e) =>
                      setForm({ ...form, low_stock_limit: e.target.value })
                    }
                    className="tabular-nums min-h-[44px] w-full border border-[#242429] bg-[#1A1A1F] px-3 text-sm text-[#F4F4F5] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>
              </div>

              {editingProduct && (
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-[11px] text-[#9CA3AF]">
                    Quick Add Stock:
                  </span>
                  {[5, 10, 20].map((addQty) => (
                    <button
                      key={addQty}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          stock_qty: String(
                            (Number(prev.stock_qty) || 0) + addQty
                          ),
                        }))
                      }
                      className="tabular-nums min-h-[34px] border border-[#242429] bg-[#1A1A1F] px-2.5 text-xs font-medium text-[#F4F4F5] hover:border-[#16A34A]"
                    >
                      +{addQty}
                    </button>
                  ))}
                </div>
              )}

              {formError && (
                <p className="border border-[#DC2626] bg-[#09090B] p-2 text-xs text-[#DC2626]">
                  {formError}
                </p>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[46px] border border-[#242429] bg-[#1A1A1F] text-xs font-semibold text-[#9CA3AF]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[46px] bg-[#DC2626] text-xs font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingProduct
                    ? "Save Changes"
                    : "Save Accessory"}
              </button>
            </div>

            {editingProduct && (
              <button
                type="button"
                onClick={() => setDeleteTarget(editingProduct)}
                className="mt-2 flex min-h-[42px] w-full items-center justify-center gap-1.5 border border-[#242429] bg-[#09090B] text-xs font-semibold text-[#DC2626] hover:border-[#DC2626]"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                Delete Item from Inventory
              </button>
            )}
          </form>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/85 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-product-title"
        >
          <div className="w-full max-w-md border border-[#242429] bg-[#121215] p-4 pb-6">
            <h2
              id="delete-product-title"
              className="text-base font-semibold text-[#F4F4F5]"
            >
              Delete Inventory Item?
            </h2>
            <p className="mt-1.5 text-xs text-[#9CA3AF]">
              Remove{" "}
              <span className="font-semibold text-[#F4F4F5]">
                {deleteTarget.name}
              </span>{" "}
              from inventory. Past invoices and P&amp;L history will remain intact.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="min-h-[46px] border border-[#242429] bg-[#1A1A1F] text-xs font-semibold text-[#F4F4F5] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteProduct}
                className="min-h-[46px] bg-[#DC2626] text-xs font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
