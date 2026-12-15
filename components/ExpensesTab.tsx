"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { formatCurrency, formatDateOnly } from "@/lib/format";
import { EXPENSE_CATEGORIES, type Expense } from "@/lib/types";

interface ExpensesTabProps {
  onUnauthorized: () => void;
}

function getTodayIsoDate(): string {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
}

export function ExpensesTab({ onUnauthorized }: ExpensesTabProps) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState(getTodayIsoDate);
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchExpensesList = useCallback(async () => {
    const res = await fetch("/api/expenses", { cache: "no-store" });
    if (res.status === 401) {
      onUnauthorized();
      return null;
    }
    const data = (await res.json().catch(() => ({}))) as {
      expenses?: Expense[];
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error ?? "Failed to load expenses.");
    }
    return data.expenses ?? [];
  }, [onUnauthorized]);

  const loadExpenses = useCallback(async () => {
    try {
      const list = await fetchExpensesList();
      if (list) {
        setError(null);
        setExpenses(list);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Network error while loading expenses."
      );
    } finally {
      setLoading(false);
    }
  }, [fetchExpensesList]);

  useEffect(() => {
    let cancelled = false;
    fetchExpensesList()
      .then((list) => {
        if (!cancelled && list) {
          setError(null);
          setExpenses(list);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Network error while loading expenses."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchExpensesList]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError("Enter an expense title.");
      return;
    }

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setFormError("Enter a valid amount greater than zero.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          category,
          amount: numAmount,
          expense_date: expenseDate,
          notes: notes.trim() || null,
        }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        expense?: Expense;
        error?: string;
      };
      if (!res.ok || !data.expense) {
        setFormError(data.error ?? "Failed to record expense.");
        return;
      }

      setTitle("");
      setAmount("");
      setNotes("");
      await loadExpenses();
    } catch {
      setFormError("Network error while saving expense.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/expenses/${id}`, { method: "DELETE" });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(data.error ?? "Failed to delete expense.");
        return;
      }
      setExpenses((prev) => prev.filter((item) => item.id !== id));
      setConfirmDeleteId(null);
    } catch {
      setError("Network error while deleting expense.");
    } finally {
      setDeletingId(null);
    }
  };

  const totalShown = expenses.reduce((sum, item) => sum + item.amount, 0);

  return (
    <div className="space-y-4 px-3 pt-3 pb-6">
      {/* Quick-Entry Form */}
      <form
        onSubmit={handleAddExpense}
        className="space-y-3 border border-[#242429] bg-[#121215] p-3"
      >
        <h2 className="text-xs font-semibold tracking-wider text-[#9CA3AF] uppercase">
          Record Shop Expense
        </h2>

        <div>
          <label className="mb-1.5 block text-[11px] font-medium text-[#9CA3AF]">
            Category
          </label>
          <div className="flex flex-wrap gap-1.5">
            {EXPENSE_CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[36px] border px-2.5 text-xs font-medium transition-colors ${
                    active
                      ? "border-[#DC2626] bg-[#DC2626] text-white"
                      : "border-[#242429] bg-[#1A1A1F] text-[#9CA3AF] hover:text-[#F4F4F5]"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">
            Title *
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Shop Electricity Bill, Staff Tea"
            className="min-h-[44px] w-full border border-[#242429] bg-[#1A1A1F] px-3 text-sm text-[#F4F4F5] placeholder-[#9CA3AF]/60 focus:border-[#DC2626] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">
              Amount (₹) *
            </label>
            <input
              type="number"
              inputMode="decimal"
              min="0.01"
              step="any"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="tabular-nums min-h-[44px] w-full border border-[#242429] bg-[#1A1A1F] px-3 text-sm text-[#F4F4F5] placeholder-[#9CA3AF]/60 focus:border-[#DC2626] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">
              Date *
            </label>
            <input
              type="date"
              required
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="tabular-nums min-h-[44px] w-full border border-[#242429] bg-[#1A1A1F] px-2.5 text-sm text-[#F4F4F5] focus:border-[#DC2626] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">
            Notes (Optional)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Vendor or payment reference..."
            className="min-h-[44px] w-full border border-[#242429] bg-[#1A1A1F] px-3 text-sm text-[#F4F4F5] placeholder-[#9CA3AF]/60 focus:border-[#DC2626] focus:outline-none"
          />
        </div>

        {formError && (
          <p className="border border-[#DC2626] bg-[#09090B] p-2 text-xs text-[#DC2626]">
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="flex min-h-[46px] w-full items-center justify-center gap-1.5 bg-[#DC2626] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#B91C1C] disabled:opacity-50"
        >
          <Plus className="h-4 w-4" strokeWidth={1.75} />
          {submitting ? "Recording..." : "Add Expense"}
        </button>
      </form>

      {/* Expense Ledger */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold tracking-wider text-[#9CA3AF] uppercase">
            Expense Ledger ({expenses.length})
          </h2>
          <span className="tabular-nums text-xs font-semibold text-[#DC2626]">
            Total: {formatCurrency(totalShown)}
          </span>
        </div>

        {error && (
          <div className="mb-2 border border-[#DC2626] bg-[#121215] p-3 text-xs text-[#DC2626]">
            {error}
          </div>
        )}

        {expenses.length === 0 ? (
          <div className="border border-[#242429] bg-[#121215] p-6 text-center text-xs text-[#9CA3AF]">
            {loading ? "Loading expenses..." : "No expenses recorded yet."}
          </div>
        ) : (
          <div className="space-y-1.5">
            {expenses.map((expense) => {
              const confirming = confirmDeleteId === expense.id;
              const deleting = deletingId === expense.id;

              return (
                <div
                  key={expense.id}
                  className="border border-[#242429] bg-[#121215] p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="border border-[#242429] bg-[#1A1A1F] px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-[#9CA3AF] uppercase">
                          {expense.category}
                        </span>
                        <span className="tabular-nums text-[11px] text-[#9CA3AF]">
                          {formatDateOnly(expense.expense_date)}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm font-medium text-[#F4F4F5]">
                        {expense.title}
                      </p>
                      {expense.notes && (
                        <p className="mt-0.5 text-xs text-[#9CA3AF]">
                          {expense.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <span className="tabular-nums text-sm font-semibold text-[#DC2626]">
                        -{formatCurrency(expense.amount)}
                      </span>

                      {confirming ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={deleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[34px] border border-[#242429] bg-[#1A1A1F] px-2.5 text-[11px] font-medium text-[#9CA3AF]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={deleting}
                            onClick={() => handleDelete(expense.id)}
                            className="min-h-[34px] bg-[#DC2626] px-2.5 text-[11px] font-semibold text-white"
                          >
                            {deleting ? "..." : "Delete"}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(expense.id)}
                          aria-label={`Delete ${expense.title}`}
                          className="flex min-h-[36px] min-w-[36px] items-center justify-center border border-[#242429] bg-[#1A1A1F] text-[#9CA3AF] hover:border-[#DC2626] hover:text-[#DC2626]"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
