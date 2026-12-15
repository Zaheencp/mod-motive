import { NextRequest, NextResponse } from "next/server";
import { isAuthenticatedRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import {
  badRequestResponse,
  mapExpenseRow,
  mapInvoiceItemRow,
  mapInvoiceRow,
  mapProductRow,
  serverErrorResponse,
  unauthorizedResponse,
} from "@/lib/api-utils";
import { formatDateTime } from "@/lib/format";
import type { InvoiceItem } from "@/lib/types";

function csvEscape(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function csvRow(cells: Array<string | number | null | undefined>): string {
  return cells.map(csvEscape).join(",");
}

function formatMoneyCell(value: number): string {
  return Number.isFinite(value) ? value.toFixed(2) : "0.00";
}

export async function GET(request: NextRequest) {
  if (!(await isAuthenticatedRequest())) {
    return unauthorizedResponse();
  }

  try {
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format")?.trim().toLowerCase();

    if (format !== "csv" && format !== "json") {
      return badRequestResponse("Query parameter format must be csv or json.");
    }

    const [productsResult, invoicesResult, invoiceItemsResult, expensesResult] =
      await Promise.all([
        query(
          `SELECT id, sku, name, category, cost_price, sell_price, stock_qty, low_stock_limit, created_at
           FROM products
           ORDER BY created_at ASC, name ASC`
        ),
        query(
          `SELECT id, invoice_no, customer_name, customer_phone, car_model,
                  labor_charge, discount, total_amount, total_profit, payment_mode, created_at
           FROM invoices
           ORDER BY created_at ASC, invoice_no ASC`
        ),
        query(
          `SELECT id, invoice_id, product_id, product_name, qty,
                  cost_price_snapshot, sell_price_snapshot
           FROM invoice_items
           ORDER BY invoice_id ASC, id ASC`
        ),
        query(
          `SELECT id, title, category, amount, expense_date, notes, created_at
           FROM expenses
           ORDER BY expense_date ASC, created_at ASC`
        ),
      ]);

    const products = productsResult.rows.map((r) => mapProductRow(r));
    const invoices = invoicesResult.rows.map((r) => mapInvoiceRow(r));
    const invoiceItems = invoiceItemsResult.rows.map((r) =>
      mapInvoiceItemRow(r)
    );
    const expenses = expensesResult.rows.map((r) => mapExpenseRow(r));

    const now = new Date();
    const dateSlug = now.toISOString().slice(0, 10);

    if (format === "json") {
      const payload = {
        exportedAt: now.toISOString(),
        version: "1.0",
        products,
        invoices,
        invoice_items: invoiceItems,
        expenses,
      };

      return new NextResponse(JSON.stringify(payload, null, 2), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="shop-backup-${dateSlug}.json"`,
          "Cache-Control": "no-store",
        },
      });
    }

    // Group line items by invoice_id for the Sales & Invoices summary column
    const itemsByInvoice = new Map<string, InvoiceItem[]>();
    for (const item of invoiceItems) {
      const list = itemsByInvoice.get(item.invoice_id);
      if (list) {
        list.push(item);
      } else {
        itemsByInvoice.set(item.invoice_id, [item]);
      }
    }

    const inventorySection = [
      csvRow(["=== INVENTORY ==="]),
      csvRow([
        "SKU",
        "Name",
        "Category",
        "Buy Cost",
        "Sell Price",
        "Stock Qty",
        "Low Stock Limit",
      ]),
      ...products.map((p) =>
        csvRow([
          p.sku ?? "",
          p.name,
          p.category ?? "",
          formatMoneyCell(p.cost_price),
          formatMoneyCell(p.sell_price),
          p.stock_qty,
          p.low_stock_limit,
        ])
      ),
    ].join("\r\n");

    const invoicesSection = [
      csvRow(["=== SALES & INVOICES ==="]),
      csvRow([
        "Invoice No",
        "Date",
        "Customer Name",
        "Customer Phone",
        "Car Model",
        "Items Summary",
        "Labor Charge",
        "Discount",
        "Total Amount",
        "Net Profit",
        "Payment Mode",
      ]),
      ...invoices.map((inv) => {
        const items = itemsByInvoice.get(inv.id) ?? [];
        const summary = items
          .map(
            (item) =>
              `${item.product_name} x${item.qty} (₹${item.sell_price_snapshot})`
          )
          .join("; ");

        return csvRow([
          inv.invoice_no,
          formatDateTime(inv.created_at),
          inv.customer_name ?? "Walk-in",
          inv.customer_phone ?? "",
          inv.car_model ?? "",
          summary,
          formatMoneyCell(inv.labor_charge),
          formatMoneyCell(inv.discount),
          formatMoneyCell(inv.total_amount),
          formatMoneyCell(inv.total_profit),
          inv.payment_mode,
        ]);
      }),
    ].join("\r\n");

    const expensesSection = [
      csvRow(["=== EXPENSES ==="]),
      csvRow(["Date", "Title", "Category", "Amount", "Notes"]),
      ...expenses.map((exp) =>
        csvRow([
          exp.expense_date,
          exp.title,
          exp.category,
          formatMoneyCell(exp.amount),
          exp.notes ?? "",
        ])
      ),
    ].join("\r\n");

    const csvBody =
      "\uFEFF" +
      [inventorySection, invoicesSection, expensesSection].join("\r\n\r\n") +
      "\r\n";

    return new NextResponse(csvBody, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="shop-accounts-${dateSlug}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return serverErrorResponse(error, "Failed to export shop data");
  }
}
