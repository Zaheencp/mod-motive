import { NextRequest, NextResponse } from "next/server";
import { isAuthenticatedRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import {
  badRequestResponse,
  mapExpenseRow,
  parseNumber,
  roundMoney,
  serverErrorResponse,
  unauthorizedResponse,
} from "@/lib/api-utils";
import type { PnlRange } from "@/lib/types";

export async function GET(request: NextRequest) {
  if (!(await isAuthenticatedRequest())) {
    return unauthorizedResponse();
  }

  try {
    const { searchParams } = new URL(request.url);
    const range = (searchParams.get("range") ?? "all") as PnlRange;
    const category = searchParams.get("category")?.trim() ?? "";

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (range === "today") {
      conditions.push(`expense_date = CURRENT_DATE`);
    } else if (range === "month") {
      conditions.push(
        `date_trunc('month', expense_date) = date_trunc('month', CURRENT_DATE)`
      );
    }

    if (category && category.toUpperCase() !== "ALL") {
      params.push(category);
      conditions.push(`category = $${params.length}`);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const result = await query(
      `SELECT id, title, category, amount, expense_date, notes, created_at
       FROM expenses
       ${whereClause}
       ORDER BY expense_date DESC, created_at DESC
       LIMIT 200`,
      params
    );

    return NextResponse.json({
      expenses: result.rows.map((row) => mapExpenseRow(row)),
    });
  } catch (error) {
    return serverErrorResponse(error, "Failed to load expenses");
  }
}

export async function POST(request: NextRequest) {
  if (!(await isAuthenticatedRequest())) {
    return unauthorizedResponse();
  }

  try {
    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body) {
      return badRequestResponse("Invalid JSON payload.");
    }

    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title) {
      return badRequestResponse("Expense title is required.");
    }

    const category =
      typeof body.category === "string" ? body.category.trim() : "";
    if (!category) {
      return badRequestResponse("Expense category is required.");
    }

    const amount = parseNumber(body.amount, { min: 0 });
    if (amount === null || amount <= 0) {
      return badRequestResponse("Expense amount must be greater than zero.");
    }

    let expenseDate: string | null = null;
    if (typeof body.expense_date === "string" && body.expense_date.trim() !== "") {
      const trimmed = body.expense_date.trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        return badRequestResponse("Expense date must be in YYYY-MM-DD format.");
      }
      expenseDate = trimmed;
    }

    const notes =
      typeof body.notes === "string" && body.notes.trim() !== ""
        ? body.notes.trim()
        : null;

    const result = expenseDate
      ? await query(
          `INSERT INTO expenses (title, category, amount, expense_date, notes)
           VALUES ($1, $2, $3, $4::date, $5)
           RETURNING id, title, category, amount, expense_date, notes, created_at`,
          [title, category, roundMoney(amount), expenseDate, notes]
        )
      : await query(
          `INSERT INTO expenses (title, category, amount, notes)
           VALUES ($1, $2, $3, $4)
           RETURNING id, title, category, amount, expense_date, notes, created_at`,
          [title, category, roundMoney(amount), notes]
        );

    return NextResponse.json(
      { expense: mapExpenseRow(result.rows[0]) },
      { status: 201 }
    );
  } catch (error) {
    return serverErrorResponse(error, "Failed to add expense");
  }
}
