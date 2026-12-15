import { NextRequest, NextResponse } from "next/server";
import { isAuthenticatedRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import {
  badRequestResponse,
  buildInvoiceCreatedAtWhereClause,
  parseRangeAndTimeZone,
  roundMoney,
  serverErrorResponse,
  unauthorizedResponse,
} from "@/lib/api-utils";

export async function GET(request: NextRequest) {
  if (!(await isAuthenticatedRequest())) {
    return unauthorizedResponse();
  }

  try {
    const { searchParams } = new URL(request.url);
    const parsedRange = parseRangeAndTimeZone(searchParams, "today");
    if ("error" in parsedRange) {
      return badRequestResponse(parsedRange.error);
    }
    const { range, timeZone } = parsedRange;

    let invoiceWhere = "";
    let expenseWhere = "";
    const params: unknown[] = [];

    if (range !== "all") {
      params.push(timeZone);
      invoiceWhere = buildInvoiceCreatedAtWhereClause(range, 1);
      if (range === "today") {
        expenseWhere = `WHERE expense_date = (NOW() AT TIME ZONE $1)::date`;
      } else if (range === "month") {
        expenseWhere = `WHERE date_trunc('month', expense_date) = date_trunc('month', (NOW() AT TIME ZONE $1)::date)`;
      }
    }

    const [invoiceAgg, expenseBreakdownResult] = await Promise.all([
      query<{
        total_revenue: string;
        gross_profit: string;
        bill_count: number;
      }>(
        `SELECT
           COALESCE(SUM(total_amount), 0) AS total_revenue,
           COALESCE(SUM(total_profit), 0) AS gross_profit,
           COUNT(*)::int AS bill_count
         FROM invoices
         ${invoiceWhere}`,
        params
      ),
      query<{
        category: string;
        total: string;
        count: number;
      }>(
        `SELECT
           category,
           COALESCE(SUM(amount), 0) AS total,
           COUNT(*)::int AS count
         FROM expenses
         ${expenseWhere}
         GROUP BY category
         ORDER BY total DESC, category ASC`,
        params
      ),
    ]);

    const totalRevenue = roundMoney(
      Number(invoiceAgg.rows[0]?.total_revenue ?? 0)
    );
    const grossProfit = roundMoney(
      Number(invoiceAgg.rows[0]?.gross_profit ?? 0)
    );
    const billCount = Number(invoiceAgg.rows[0]?.bill_count ?? 0);

    const expenseBreakdown = expenseBreakdownResult.rows.map((row) => ({
      category: row.category,
      total: roundMoney(Number(row.total)),
      count: Number(row.count),
    }));

    const totalExpenses = roundMoney(
      expenseBreakdown.reduce((acc, item) => acc + item.total, 0)
    );
    const netProfit = roundMoney(grossProfit - totalExpenses);

    return NextResponse.json({
      range,
      total_revenue: totalRevenue,
      gross_profit: grossProfit,
      total_expenses: totalExpenses,
      net_profit: netProfit,
      bill_count: billCount,
      expense_breakdown: expenseBreakdown,
    });
  } catch (error) {
    return serverErrorResponse(error, "Failed to compute P&L summary");
  }
}
