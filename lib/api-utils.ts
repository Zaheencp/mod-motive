import { NextResponse } from "next/server";
import type {
  Expense,
  Invoice,
  InvoiceItem,
  PaymentMode,
  PnlRange,
  Product,
} from "./types";

const VALID_PNL_RANGES: ReadonlySet<PnlRange> = new Set([
  "today",
  "month",
  "all",
]);

export const DEFAULT_BUSINESS_TIMEZONE =
  process.env.BUSINESS_TIMEZONE?.trim() || "Asia/Kolkata";

export function isValidIanaTimeZone(timeZone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function parseRangeAndTimeZone(
  searchParams: URLSearchParams,
  defaultRange: PnlRange
): { range: PnlRange; timeZone: string } | { error: string } {
  const rangeParam = (searchParams.get("range") ?? defaultRange).trim() as PnlRange;
  if (!VALID_PNL_RANGES.has(rangeParam)) {
    return { error: "range must be today, month, or all." };
  }

  const tzParam = searchParams.get("tz")?.trim();
  const timeZone = tzParam || DEFAULT_BUSINESS_TIMEZONE;
  if (!isValidIanaTimeZone(timeZone)) {
    return { error: "tz must be a valid IANA timezone." };
  }

  return { range: rangeParam, timeZone };
}

export function buildInvoiceCreatedAtWhereClause(
  range: PnlRange,
  paramIndex: number
): string {
  if (range === "today") {
    return `WHERE created_at >= (date_trunc('day', NOW() AT TIME ZONE $${paramIndex}) AT TIME ZONE $${paramIndex})
       AND created_at < ((date_trunc('day', NOW() AT TIME ZONE $${paramIndex}) + INTERVAL '1 day') AT TIME ZONE $${paramIndex})`;
  }
  if (range === "month") {
    return `WHERE created_at >= (date_trunc('month', NOW() AT TIME ZONE $${paramIndex}) AT TIME ZONE $${paramIndex})
       AND created_at < ((date_trunc('month', NOW() AT TIME ZONE $${paramIndex}) + INTERVAL '1 month') AT TIME ZONE $${paramIndex})`;
  }
  return "";
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export function unauthorizedResponse() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export function badRequestResponse(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

export function serverErrorResponse(error: unknown, fallback: string) {
  console.error(fallback, error);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

export function parseNumber(
  value: unknown,
  opts: { min?: number; integer?: boolean } = {}
): number | null {
  if (
    value === null ||
    value === undefined ||
    typeof value === "boolean"
  ) {
    return null;
  }
  if (typeof value === "string" && value.trim() === "") return null;
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return null;
  if (opts.integer && !Number.isInteger(num)) return null;
  if (opts.min !== undefined && num < opts.min) return null;
  return num;
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Number(value.toFixed(2));
  return rounded === 0 ? 0 : rounded;
}

export function mapProductRow(row: Record<string, unknown>): Product {
  return {
    id: String(row.id),
    sku: row.sku ? String(row.sku) : null,
    name: String(row.name),
    category: row.category ? String(row.category) : null,
    cost_price: Number(row.cost_price),
    sell_price: Number(row.sell_price),
    stock_qty: Number(row.stock_qty),
    low_stock_limit: Number(row.low_stock_limit),
    created_at: new Date(String(row.created_at)).toISOString(),
  };
}

export function mapInvoiceItemRow(row: Record<string, unknown>): InvoiceItem {
  return {
    id: String(row.id),
    invoice_id: String(row.invoice_id),
    product_id: row.product_id ? String(row.product_id) : null,
    product_name: String(row.product_name),
    qty: Number(row.qty),
    cost_price_snapshot: Number(row.cost_price_snapshot),
    sell_price_snapshot: Number(row.sell_price_snapshot),
  };
}

export function mapInvoiceRow(
  row: Record<string, unknown>,
  items?: InvoiceItem[]
): Invoice {
  return {
    id: String(row.id),
    invoice_no: Number(row.invoice_no),
    customer_name: row.customer_name ? String(row.customer_name) : null,
    customer_phone: row.customer_phone ? String(row.customer_phone) : null,
    car_model: row.car_model ? String(row.car_model) : null,
    labor_charge: Number(row.labor_charge),
    discount: Number(row.discount),
    total_amount: Number(row.total_amount),
    total_profit: Number(row.total_profit),
    payment_mode: String(row.payment_mode) as PaymentMode,
    created_at: new Date(String(row.created_at)).toISOString(),
    items,
  };
}

export function mapExpenseRow(row: Record<string, unknown>): Expense {
  const rawDate = row.expense_date;
  const formattedDate =
    rawDate instanceof Date
      ? rawDate.toISOString().slice(0, 10)
      : String(rawDate).slice(0, 10);

  return {
    id: String(row.id),
    title: String(row.title),
    category: String(row.category),
    amount: Number(row.amount),
    expense_date: formattedDate,
    notes: row.notes ? String(row.notes) : null,
    created_at: new Date(String(row.created_at)).toISOString(),
  };
}
