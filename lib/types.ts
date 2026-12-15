export type PaymentMode = "CASH" | "UPI" | "CARD";

export type PnlRange = "today" | "month" | "all";

export const EXPENSE_CATEGORIES = [
  "Rent",
  "Salary",
  "Electricity",
  "Tea/Snacks",
  "Courier",
  "Other",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface Product {
  id: string;
  sku: string | null;
  name: string;
  category: string | null;
  cost_price: number;
  sell_price: number;
  stock_qty: number;
  low_stock_limit: number;
  created_at: string;
}

export interface InvoiceItem {
  id: string;
  invoice_id: string;
  product_id: string | null;
  product_name: string;
  qty: number;
  cost_price_snapshot: number;
  sell_price_snapshot: number;
}

export interface Invoice {
  id: string;
  invoice_no: number;
  customer_name: string | null;
  customer_phone: string | null;
  car_model: string | null;
  labor_charge: number;
  discount: number;
  total_amount: number;
  total_profit: number;
  payment_mode: PaymentMode;
  created_at: string;
  items?: InvoiceItem[];
}

export interface Expense {
  id: string;
  title: string;
  category: string;
  amount: number;
  expense_date: string;
  notes: string | null;
  created_at: string;
}

export interface ExpenseCategoryBreakdown {
  category: string;
  total: number;
  count: number;
}

export interface PnlSummary {
  range: PnlRange;
  total_revenue: number;
  gross_profit: number;
  total_expenses: number;
  net_profit: number;
  bill_count: number;
  expense_breakdown: ExpenseCategoryBreakdown[];
}
