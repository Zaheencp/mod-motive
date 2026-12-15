"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  Share2,
} from "lucide-react";
import { formatCurrency, formatDateTime } from "@/lib/format";
import type { Invoice, PnlRange, PnlSummary } from "@/lib/types";
import { ReceiptModal } from "./ReceiptModal";

const LAST_BACKUP_STORAGE_KEY = "mod_motive_last_backup_at";

function readLastBackupTimestamp(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(LAST_BACKUP_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveLastBackupTimestamp(iso: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LAST_BACKUP_STORAGE_KEY, iso);
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

function extractFilename(
  disposition: string | null,
  fallback: string
): string {
  if (!disposition) return fallback;
  const match = /filename="([^"]+)"/i.exec(disposition);
  return match?.[1] ?? fallback;
}

interface PnlTabProps {
  onUnauthorized: () => void;
}

const PERIOD_OPTIONS: Array<{ value: PnlRange; label: string }> = [
  { value: "today", label: "Today" },
  { value: "month", label: "This Month" },
  { value: "all", label: "All Time" },
];

export function PnlTab({ onUnauthorized }: PnlTabProps) {
  const [range, setRange] = useState<PnlRange>("today");
  const [summary, setSummary] = useState<PnlSummary | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<
    "csv" | "json" | null
  >(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() =>
    readLastBackupTimestamp()
  );

  const fetchPnlData = useCallback(
    async (selectedRange: PnlRange) => {
      const tz =
        Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
      const tzParam = encodeURIComponent(tz);

      const [pnlRes, invRes] = await Promise.all([
        fetch(`/api/pnl?range=${selectedRange}&tz=${tzParam}`, {
          cache: "no-store",
        }),
        fetch(`/api/invoices?range=${selectedRange}&limit=30&tz=${tzParam}`, {
          cache: "no-store",
        }),
      ]);

      if (pnlRes.status === 401 || invRes.status === 401) {
        onUnauthorized();
        return null;
      }

      const pnlData = (await pnlRes.json().catch(() => ({}))) as PnlSummary & {
        error?: string;
      };
      const invData = (await invRes.json().catch(() => ({}))) as {
        invoices?: Invoice[];
        error?: string;
      };

      if (!pnlRes.ok) {
        throw new Error(pnlData.error ?? "Failed to load P&L metrics.");
      }
      if (!invRes.ok) {
        throw new Error(invData.error ?? "Failed to load recent bills.");
      }

      return {
        summary: pnlData,
        invoices: invData.invoices ?? [],
      };
    },
    [onUnauthorized]
  );

  useEffect(() => {
    let cancelled = false;
    fetchPnlData(range)
      .then((data) => {
        if (!cancelled && data) {
          setError(null);
          setSummary(data.summary);
          setInvoices(data.invoices);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Network error while loading P&L."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchPnlData, range]);

  const handleSelectRange = (nextRange: PnlRange) => {
    setLoading(true);
    setRange(nextRange);
  };

  const toggleExpand = (invoiceId: string) => {
    setExpandedIds((prev) => ({ ...prev, [invoiceId]: !prev[invoiceId] }));
  };

  const handleExport = async (format: "csv" | "json") => {
    if (exportingFormat) return;
    setExportingFormat(format);
    setExportError(null);

    try {
      const res = await fetch(`/api/export?format=${format}`, {
        cache: "no-store",
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setExportError(data.error ?? "Failed to export shop data.");
        return;
      }

      const blob = await res.blob();
      const dateSlug = new Date().toISOString().slice(0, 10);
      const fallbackName =
        format === "csv"
          ? `shop-accounts-${dateSlug}.csv`
          : `shop-backup-${dateSlug}.json`;
      const filename = extractFilename(
        res.headers.get("content-disposition"),
        fallbackName
      );
      const mimeType =
        format === "csv" ? "text/csv;charset=utf-8" : "application/json";
      const file = new File([blob], filename, { type: mimeType });

      const isIos =
        /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

      let completed = false;
      if (
        isIos &&
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        try {
          await navigator.share({
            files: [file],
            title: filename,
          });
          completed = true;
        } catch (err) {
          if (err instanceof Error && err.name === "AbortError") {
            return;
          }
          // Fall back to anchor download if share fails
        }
      }

      if (!completed) {
        const objectUrl = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = objectUrl;
        anchor.download = filename;
        anchor.rel = "noopener";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      }

      const nowIso = new Date().toISOString();
      saveLastBackupTimestamp(nowIso);
      setLastBackupAt(nowIso);
    } catch {
      setExportError("Network error while downloading backup.");
    } finally {
      setExportingFormat(null);
    }
  };

  const netProfit = summary?.net_profit ?? 0;
  const netProfitColor =
    netProfit >= 0 ? "text-[#16A34A]" : "text-[#DC2626]";

  return (
    <div className="space-y-4 px-3 pt-3 pb-6">
      {/* Segmented Period Switcher */}
      <div className="grid grid-cols-3 border border-[#242429] bg-[#121215]">
        {PERIOD_OPTIONS.map((opt) => {
          const active = range === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => handleSelectRange(opt.value)}
              className={`min-h-[44px] text-xs font-semibold tracking-wide transition-colors ${
                active
                  ? "bg-[#DC2626] text-white"
                  : "text-[#9CA3AF] hover:text-[#F4F4F5]"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="border border-[#DC2626] bg-[#121215] p-3 text-xs text-[#DC2626]">
          {error}
        </div>
      )}

      {/* 2x2 Metric Grid */}
      <section className="grid grid-cols-2 gap-2">
        <div className="border border-[#242429] bg-[#121215] p-3">
          <p className="text-[11px] font-medium tracking-wider text-[#9CA3AF] uppercase">
            Total Sales
          </p>
          <p className="tabular-nums mt-1.5 text-lg font-bold text-[#F4F4F5]">
            {loading && !summary
              ? "—"
              : formatCurrency(summary?.total_revenue ?? 0)}
          </p>
          <p className="tabular-nums mt-1 text-[11px] text-[#9CA3AF]">
            {summary?.bill_count ?? 0}{" "}
            {summary?.bill_count === 1 ? "bill" : "bills"}
          </p>
        </div>

        <div className="border border-[#242429] bg-[#121215] p-3">
          <p className="text-[11px] font-medium tracking-wider text-[#9CA3AF] uppercase">
            Gross Profit
          </p>
          <p className="tabular-nums mt-1.5 text-lg font-bold text-[#F4F4F5]">
            {loading && !summary
              ? "—"
              : formatCurrency(summary?.gross_profit ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-[#9CA3AF]">
            Margin + Labor - Disc
          </p>
        </div>

        <div className="border border-[#242429] bg-[#121215] p-3">
          <p className="text-[11px] font-medium tracking-wider text-[#9CA3AF] uppercase">
            Shop Expenses
          </p>
          <p className="tabular-nums mt-1.5 text-lg font-bold text-[#DC2626]">
            {loading && !summary
              ? "—"
              : formatCurrency(summary?.total_expenses ?? 0)}
          </p>
          <p className="tabular-nums mt-1 text-[11px] text-[#9CA3AF]">
            {summary?.expense_breakdown.length ?? 0} categories
          </p>
        </div>

        <div className="border border-[#242429] bg-[#121215] p-3">
          <p className="text-[11px] font-medium tracking-wider text-[#9CA3AF] uppercase">
            Net Profit
          </p>
          <p className={`tabular-nums mt-1.5 text-lg font-bold ${netProfitColor}`}>
            {loading && !summary ? "—" : formatCurrency(netProfit)}
          </p>
          <p className="mt-1 text-[11px] text-[#9CA3AF]">
            {netProfit >= 0 ? "Net Surplus" : "Net Deficit"}
          </p>
        </div>
      </section>

      {/* Category-Wise Expense Breakdown */}
      {summary && summary.expense_breakdown.length > 0 && (
        <section className="border border-[#242429] bg-[#121215]">
          <div className="border-b border-[#242429] px-3 py-2">
            <h2 className="text-xs font-semibold tracking-wider text-[#9CA3AF] uppercase">
              Expense Breakdown
            </h2>
          </div>
          <div className="divide-y divide-[#242429]">
            {summary.expense_breakdown.map((row) => (
              <div
                key={row.category}
                className="flex items-center justify-between px-3 py-2 text-xs"
              >
                <span className="font-medium text-[#F4F4F5]">
                  {row.category}{" "}
                  <span className="tabular-nums text-[#9CA3AF]">
                    ({row.count})
                  </span>
                </span>
                <span className="tabular-nums font-semibold text-[#DC2626]">
                  {formatCurrency(row.total)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Expandable Recent Invoices */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold tracking-wider text-[#9CA3AF] uppercase">
            Recent Invoices ({invoices.length})
          </h2>
          {loading && (
            <span className="text-[11px] text-[#9CA3AF]">Refreshing...</span>
          )}
        </div>

        {invoices.length === 0 ? (
          <div className="border border-[#242429] bg-[#121215] p-6 text-center text-xs text-[#9CA3AF]">
            {loading
              ? "Loading invoices..."
              : "No bills generated in this period."}
          </div>
        ) : (
          <div className="space-y-1.5">
            {invoices.map((invoice) => {
              const expanded = Boolean(expandedIds[invoice.id]);
              const profitPositive = invoice.total_profit >= 0;

              return (
                <div
                  key={invoice.id}
                  className="border border-[#242429] bg-[#121215]"
                >
                  <button
                    type="button"
                    onClick={() => toggleExpand(invoice.id)}
                    className="flex min-h-[58px] w-full items-center justify-between gap-2 p-3 text-left hover:bg-[#1A1A1F]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums text-xs font-bold text-[#F4F4F5]">
                          #{invoice.invoice_no}
                        </span>
                        <span className="border border-[#242429] bg-[#09090B] px-1.5 py-0.5 text-[10px] font-semibold text-[#9CA3AF]">
                          {invoice.payment_mode}
                        </span>
                        {invoice.car_model && (
                          <span className="truncate text-xs text-[#9CA3AF]">
                            {invoice.car_model}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-[#9CA3AF]">
                        {invoice.customer_name || "Walk-in"} •{" "}
                        {formatDateTime(invoice.created_at)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <div className="text-right">
                        <p className="tabular-nums text-sm font-semibold text-[#F4F4F5]">
                          {formatCurrency(invoice.total_amount)}
                        </p>
                        <p
                          className={`tabular-nums text-[11px] font-semibold ${
                            profitPositive
                              ? "text-[#16A34A]"
                              : "text-[#DC2626]"
                          }`}
                        >
                          {profitPositive ? "+" : ""}
                          {formatCurrency(invoice.total_profit)} profit
                        </p>
                      </div>
                      {expanded ? (
                        <ChevronUp
                          className="h-4 w-4 text-[#9CA3AF]"
                          strokeWidth={1.75}
                        />
                      ) : (
                        <ChevronDown
                          className="h-4 w-4 text-[#9CA3AF]"
                          strokeWidth={1.75}
                        />
                      )}
                    </div>
                  </button>

                  {expanded && (
                    <div className="border-t border-[#242429] bg-[#09090B] px-3 py-2.5 text-xs">
                      <div className="space-y-1.5">
                        {(invoice.items ?? []).map((item) => {
                          const itemProfit =
                            (item.sell_price_snapshot -
                              item.cost_price_snapshot) *
                            item.qty;
                          return (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-medium text-[#F4F4F5]">
                                  {item.product_name}
                                </p>
                                <p className="tabular-nums text-[11px] text-[#9CA3AF]">
                                  {item.qty} x{" "}
                                  {formatCurrency(item.sell_price_snapshot)} (Cost{" "}
                                  {formatCurrency(item.cost_price_snapshot)})
                                </p>
                              </div>
                              <div className="text-right">
                                <p className="tabular-nums font-medium text-[#F4F4F5]">
                                  {formatCurrency(
                                    item.sell_price_snapshot * item.qty
                                  )}
                                </p>
                                <p className="tabular-nums text-[10px] text-[#16A34A]">
                                  +{formatCurrency(itemProfit)}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {(invoice.labor_charge > 0 || invoice.discount > 0) && (
                        <div className="mt-2 space-y-1 border-t border-[#242429] pt-2 text-[11px]">
                          {invoice.labor_charge > 0 && (
                            <div className="flex justify-between text-[#9CA3AF]">
                              <span>Fitting / Labor</span>
                              <span className="tabular-nums text-[#F4F4F5]">
                                +{formatCurrency(invoice.labor_charge)}
                              </span>
                            </div>
                          )}
                          {invoice.discount > 0 && (
                            <div className="flex justify-between text-[#9CA3AF]">
                              <span>Discount</span>
                              <span className="tabular-nums text-[#DC2626]">
                                -{formatCurrency(invoice.discount)}
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="mt-2.5 flex justify-end border-t border-[#242429] pt-2">
                        <button
                          type="button"
                          onClick={() => setSelectedInvoice(invoice)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 bg-[#16A34A] px-3 text-[11px] font-semibold text-white hover:bg-[#15803D]"
                        >
                          <Share2
                            className="h-3.5 w-3.5"
                            strokeWidth={1.75}
                          />
                          Share Bill Image
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Data Backup & Export Card */}
      <section className="space-y-3 border border-[#242429] bg-[#121215] p-3">
        <div className="flex items-start justify-between gap-2 border-b border-[#242429] pb-2.5">
          <div className="flex items-center gap-2">
            <DatabaseBackup
              className="h-4 w-4 shrink-0 text-[#DC2626]"
              strokeWidth={1.75}
            />
            <div>
              <h2 className="text-xs font-semibold tracking-wider text-[#F4F4F5] uppercase">
                Data Backup &amp; Export
              </h2>
              <p className="mt-0.5 text-[11px] text-[#9CA3AF]">
                Download full accounts spreadsheet or raw database backup
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => handleExport("csv")}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 border border-[#242429] bg-[#1A1A1F] px-3 text-xs font-semibold text-[#F4F4F5] transition-colors hover:border-[#9CA3AF] disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            {exportingFormat === "csv"
              ? "Preparing CSV..."
              : "Export CSV for Excel / Numbers"}
          </button>

          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => handleExport("json")}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 bg-[#DC2626] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#B91C1C] disabled:opacity-50"
          >
            <Download className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            {exportingFormat === "json"
              ? "Preparing Backup..."
              : "Download Full Backup (JSON)"}
          </button>
        </div>

        {exportError && (
          <p className="border border-[#DC2626] bg-[#09090B] p-2 text-xs text-[#DC2626]">
            {exportError}
          </p>
        )}

        <div className="flex items-center gap-1.5 border-t border-[#242429] pt-2 text-[11px] text-[#9CA3AF]">
          <CheckCircle2
            className={`h-3.5 w-3.5 shrink-0 ${
              lastBackupAt ? "text-[#16A34A]" : "text-[#9CA3AF]"
            }`}
            strokeWidth={1.75}
          />
          <span className="tabular-nums">
            {lastBackupAt
              ? `Last backup downloaded: ${formatDateTime(lastBackupAt)}`
              : "Last backup downloaded: Never"}
          </span>
        </div>
      </section>

      {selectedInvoice && (
        <ReceiptModal
          invoice={selectedInvoice}
          onClose={() => setSelectedInvoice(null)}
          closeLabel="Close"
        />
      )}
    </div>
  );
}
