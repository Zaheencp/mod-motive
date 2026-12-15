"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { formatCurrency } from "@/lib/format";
import type { Invoice, PaymentMode, Product } from "@/lib/types";
import type { CatalogStore } from "@/lib/use-catalog";
import {
  InventoryPickerModal,
  type CartEntry,
} from "./InventoryPickerModal";
import { ReceiptModal } from "./ReceiptModal";

interface BillingTabProps {
  catalog: CatalogStore;
  onUnauthorized: () => void;
}

const PAYMENT_MODES: PaymentMode[] = ["CASH", "UPI", "CARD"];

export function BillingTab({ catalog, onUnauthorized }: BillingTabProps) {
  const { products, categories, loading, error, refreshCatalog, deductStock } =
    catalog;

  const [pickerOpen, setPickerOpen] = useState(false);

  const [cartQtyById, setCartQtyById] = useState<Record<string, number>>({});
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [carModel, setCarModel] = useState("");
  const [laborCharge, setLaborCharge] = useState("");
  const [discount, setDiscount] = useState("");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("CASH");

  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [billError, setBillError] = useState<string | null>(null);
  const [completedInvoice, setCompletedInvoice] = useState<Invoice | null>(
    null
  );

  const cart = useMemo(() => {
    const byId = new Map(products.map((p) => [p.id, p]));
    const resolved: Record<string, CartEntry> = {};
    for (const [productId, rawQty] of Object.entries(cartQtyById)) {
      const normalizedQty = Math.trunc(rawQty);
      const product = byId.get(productId);
      if (
        product &&
        product.stock_qty > 0 &&
        Number.isFinite(normalizedQty) &&
        normalizedQty >= 1
      ) {
        resolved[productId] = {
          product,
          qty: Math.min(normalizedQty, product.stock_qty),
        };
      }
    }
    return resolved;
  }, [cartQtyById, products]);

  const cartItems = useMemo(() => Object.values(cart), [cart]);

  const totalItemCount = useMemo(
    () => cartItems.reduce((sum, entry) => sum + entry.qty, 0),
    [cartItems]
  );

  const itemsSubtotal = useMemo(
    () =>
      cartItems.reduce(
        (sum, entry) => sum + entry.product.sell_price * entry.qty,
        0
      ),
    [cartItems]
  );

  const laborNum = Math.max(0, Number(laborCharge) || 0);
  const discountNum = Math.max(0, Number(discount) || 0);
  const grandTotal =
    Math.round((itemsSubtotal + laborNum - discountNum) * 100) / 100;

  const openInventoryPicker = () => {
    setPickerOpen(true);
    if (products.length === 0 && !loading) {
      void refreshCatalog();
    }
  };

  const addToCart = (product: Product) => {
    if (product.stock_qty <= 0) return;
    setBillError(null);
    setCartQtyById((prev) => {
      const currentQty = Math.max(0, Math.trunc(prev[product.id] ?? 0));
      if (currentQty >= product.stock_qty) return prev;
      return {
        ...prev,
        [product.id]: currentQty + 1,
      };
    });
  };

  const updateCartQty = (productId: string, delta: number) => {
    setBillError(null);
    const product = products.find((p) => p.id === productId);
    if (!product || !Number.isInteger(delta) || delta === 0) return;

    setCartQtyById((prev) => {
      const currentQty = Math.max(0, Math.trunc(prev[productId] ?? 0));
      const nextQty = currentQty + delta;
      if (nextQty <= 0) {
        const rest = { ...prev };
        delete rest[productId];
        return rest;
      }
      if (nextQty > product.stock_qty) {
        return prev;
      }
      return {
        ...prev,
        [productId]: nextQty,
      };
    });
  };

  const removeFromCart = (productId: string) => {
    setBillError(null);
    setCartQtyById((prev) => {
      const rest = { ...prev };
      delete rest[productId];
      return rest;
    });
  };

  const clearBillForm = () => {
    setCartQtyById({});
    setCustomerName("");
    setCustomerPhone("");
    setCarModel("");
    setLaborCharge("");
    setDiscount("");
    setPaymentMode("CASH");
    setBillError(null);
  };

  const handleGenerateBill = async () => {
    if (submittingRef.current || submitting) {
      return;
    }

    if (cartItems.length === 0) {
      setBillError("Tap Add Item to select accessories from inventory.");
      return;
    }

    const normalizedItems = cartItems.map((entry) => ({
      product_id: entry.product.id,
      qty: Math.trunc(entry.qty),
    }));

    if (
      normalizedItems.some(
        (item) => !Number.isInteger(item.qty) || item.qty < 1
      )
    ) {
      setBillError("Each item quantity must be a positive whole number.");
      return;
    }

    if (!PAYMENT_MODES.includes(paymentMode)) {
      setBillError("Select a valid payment mode (CASH, UPI, or CARD).");
      return;
    }

    if (grandTotal < 0) {
      setBillError("Discount cannot exceed items subtotal plus labor charge.");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setBillError(null);
    try {
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: customerName.trim() || null,
          customer_phone: customerPhone.trim() || null,
          car_model: carModel.trim() || null,
          labor_charge: Math.round(laborNum * 100) / 100,
          discount: Math.round(discountNum * 100) / 100,
          payment_mode: paymentMode,
          items: normalizedItems,
        }),
      });

      if (res.status === 401) {
        onUnauthorized();
        return;
      }

      const data = (await res.json().catch(() => ({}))) as {
        invoice?: Invoice;
        error?: string;
      };

      if (!res.ok || !data.invoice) {
        if (res.status === 409) {
          setBillError(
            data.error ?? "Insufficient stock for one or more items."
          );
          void refreshCatalog();
          return;
        }
        if (res.status === 404) {
          setBillError(
            data.error ?? "One or more selected items are no longer in inventory."
          );
          void refreshCatalog();
          return;
        }
        if (res.status === 400) {
          setBillError(data.error ?? "Invalid bill details.");
          return;
        }
        setBillError(data.error ?? "Failed to generate bill.");
        return;
      }

      setCompletedInvoice(data.invoice);
      deductStock(data.invoice.items ?? []);
      clearBillForm();
      void refreshCatalog();
    } catch {
      setBillError("Network error while generating bill.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3 px-3 pt-3 pb-24">
      {/* Bill Items Card */}
      <section className="border border-[#242429] bg-[#121215]">
        <div className="flex items-center justify-between border-b border-[#242429] px-3 py-2.5">
          <div className="flex items-center gap-2">
            <ShoppingBag
              className="h-4 w-4 text-[#DC2626]"
              strokeWidth={1.75}
            />
            <h2 className="text-xs font-semibold tracking-wider text-[#F4F4F5] uppercase">
              Bill Items ({totalItemCount})
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {cartItems.length > 0 && (
              <button
                type="button"
                onClick={clearBillForm}
                className="min-h-[34px] px-2 text-xs font-medium text-[#9CA3AF] hover:text-[#DC2626]"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={openInventoryPicker}
              className="flex min-h-[36px] items-center gap-1 bg-[#DC2626] px-3 text-xs font-semibold text-white hover:bg-[#B91C1C]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
              Add Item
            </button>
          </div>
        </div>

        {cartItems.length === 0 ? (
          <div className="p-5 text-center">
            <p className="text-xs text-[#9CA3AF]">
              No accessories added to this bill yet.
            </p>
            <button
              type="button"
              onClick={openInventoryPicker}
              className="mt-3 inline-flex min-h-[46px] items-center justify-center gap-2 bg-[#DC2626] px-5 text-sm font-semibold text-white hover:bg-[#B91C1C]"
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              Add from Inventory
            </button>
          </div>
        ) : (
          <>
            <div className="divide-y divide-[#242429]">
              {cartItems.map(({ product, qty }) => (
                <div
                  key={product.id}
                  className="flex items-center justify-between gap-2 px-3 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[#F4F4F5]">
                      {product.name}
                    </p>
                    <p className="tabular-nums mt-0.5 text-xs text-[#9CA3AF]">
                      {formatCurrency(product.sell_price)} x {qty} ={" "}
                      <span className="font-semibold text-[#F4F4F5]">
                        {formatCurrency(product.sell_price * qty)}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <div className="flex items-center border border-[#242429] bg-[#1A1A1F]">
                      <button
                        type="button"
                        onClick={() => updateCartQty(product.id, -1)}
                        aria-label={`Decrease ${product.name}`}
                        className="flex h-9 w-9 items-center justify-center text-[#F4F4F5] hover:bg-[#242429]"
                      >
                        <Minus className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                      <span className="tabular-nums min-w-[26px] text-center text-xs font-semibold">
                        {qty}
                      </span>
                      <button
                        type="button"
                        disabled={qty >= product.stock_qty}
                        onClick={() => updateCartQty(product.id, 1)}
                        aria-label={`Increase ${product.name}`}
                        className="flex h-9 w-9 items-center justify-center text-[#F4F4F5] hover:bg-[#242429] disabled:opacity-30"
                      >
                        <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(product.id)}
                      aria-label={`Remove ${product.name}`}
                      className="flex h-9 w-9 items-center justify-center border border-[#242429] bg-[#1A1A1F] text-[#9CA3AF] hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-[#242429] p-2.5">
              <button
                type="button"
                onClick={openInventoryPicker}
                className="flex min-h-[42px] w-full items-center justify-center gap-1.5 border border-[#242429] bg-[#1A1A1F] text-xs font-semibold text-[#F4F4F5] hover:border-[#DC2626]"
              >
                <Plus className="h-4 w-4 text-[#DC2626]" strokeWidth={1.75} />
                Add More Items
              </button>
            </div>
          </>
        )}
      </section>

      {/* Customer, Vehicle, Labor, Discount & Payment */}
      <section className="space-y-3 border border-[#242429] bg-[#121215] p-3">
        <h3 className="text-xs font-semibold tracking-wider text-[#9CA3AF] uppercase">
          Customer & Billing Details
        </h3>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">
              Customer Name
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Walk-in"
              className="min-h-[44px] w-full border border-[#242429] bg-[#1A1A1F] px-2.5 text-sm text-[#F4F4F5] placeholder-[#9CA3AF]/60 focus:border-[#DC2626] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">
              Phone (WhatsApp)
            </label>
            <input
              type="tel"
              inputMode="numeric"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="98XXXXXXXX"
              className="tabular-nums min-h-[44px] w-full border border-[#242429] bg-[#1A1A1F] px-2.5 text-sm text-[#F4F4F5] placeholder-[#9CA3AF]/60 focus:border-[#DC2626] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">
            Car Model
          </label>
          <input
            type="text"
            value={carModel}
            onChange={(e) => setCarModel(e.target.value)}
            placeholder="e.g. Swift, Creta, Nexon"
            className="min-h-[44px] w-full border border-[#242429] bg-[#1A1A1F] px-2.5 text-sm text-[#F4F4F5] placeholder-[#9CA3AF]/60 focus:border-[#DC2626] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">
              Fitting / Labor (₹)
            </label>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={laborCharge}
              onChange={(e) => setLaborCharge(e.target.value)}
              placeholder="0"
              className="tabular-nums min-h-[44px] w-full border border-[#242429] bg-[#1A1A1F] px-2.5 text-sm text-[#F4F4F5] placeholder-[#9CA3AF]/60 focus:border-[#DC2626] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">
              Discount (₹)
            </label>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
              placeholder="0"
              className="tabular-nums min-h-[44px] w-full border border-[#242429] bg-[#1A1A1F] px-2.5 text-sm text-[#F4F4F5] placeholder-[#9CA3AF]/60 focus:border-[#DC2626] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[11px] font-medium text-[#9CA3AF]">
            Payment Mode
          </label>
          <div className="grid grid-cols-3 border border-[#242429] bg-[#09090B]">
            {PAYMENT_MODES.map((mode) => {
              const active = paymentMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPaymentMode(mode)}
                  className={`min-h-[44px] text-xs font-semibold tracking-wider transition-colors ${
                    active
                      ? "bg-[#DC2626] text-white"
                      : "text-[#9CA3AF] hover:text-[#F4F4F5]"
                  }`}
                >
                  {mode}
                </button>
              );
            })}
          </div>
        </div>

        {billError && (
          <div className="flex items-start gap-2 border border-[#DC2626] bg-[#09090B] p-2.5 text-xs text-[#DC2626]">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              strokeWidth={1.75}
            />
            <span>{billError}</span>
          </div>
        )}
      </section>

      {/* Sticky Bottom Checkout Bar */}
      <div className="fixed bottom-[57px] left-1/2 z-20 w-full max-w-md -translate-x-1/2 border-t border-x border-[#242429] bg-[#121215] px-3 py-2">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="tabular-nums text-[11px] font-medium text-[#9CA3AF]">
              {totalItemCount} {totalItemCount === 1 ? "item" : "items"} •{" "}
              {paymentMode}
            </p>
            <p className="tabular-nums text-lg font-bold tracking-tight text-[#F4F4F5]">
              {formatCurrency(Math.max(0, grandTotal))}
            </p>
          </div>

          <button
            type="button"
            disabled={submitting || cartItems.length === 0}
            onClick={handleGenerateBill}
            className="min-h-[46px] shrink-0 bg-[#DC2626] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#B91C1C] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {submitting ? "Saving..." : "Generate Bill"}
          </button>
        </div>
      </div>

      {pickerOpen && (
        <InventoryPickerModal
          products={products}
          categories={categories}
          loading={loading}
          error={error}
          cart={cart}
          onAdd={addToCart}
          onUpdateQty={updateCartQty}
          onClose={() => setPickerOpen(false)}
        />
      )}

      {completedInvoice && (
        <ReceiptModal
          invoice={completedInvoice}
          onClose={() => setCompletedInvoice(null)}
        />
      )}
    </div>
  );
}
