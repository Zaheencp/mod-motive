import { NextRequest, NextResponse } from "next/server";
import { isAuthenticatedRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import {
  badRequestResponse,
  mapProductRow,
  parseNumber,
  serverErrorResponse,
  unauthorizedResponse,
} from "@/lib/api-utils";

export async function GET(request: NextRequest) {
  if (!(await isAuthenticatedRequest())) {
    return unauthorizedResponse();
  }

  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("q")?.trim() ?? "";
    const category = searchParams.get("category")?.trim() ?? "";

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      conditions.push(
        `(name ILIKE $${idx} OR COALESCE(sku, '') ILIKE $${idx} OR COALESCE(category, '') ILIKE $${idx})`
      );
    }

    if (category && category.toUpperCase() !== "ALL") {
      params.push(category);
      conditions.push(`category = $${params.length}`);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const productsPromise = query(
      `SELECT id, sku, name, category, cost_price, sell_price, stock_qty, low_stock_limit, created_at
       FROM products
       ${whereClause}
       ORDER BY name ASC`,
      params
    );

    if (conditions.length === 0) {
      const productsResult = await productsPromise;
      const products = productsResult.rows.map((r) => mapProductRow(r));
      const categories = Array.from(
        new Set(
          products
            .map((p) => p.category?.trim() ?? "")
            .filter((c) => c.length > 0)
        )
      ).sort((a, b) => a.localeCompare(b));

      return NextResponse.json({ products, categories });
    }

    const [productsResult, categoriesResult] = await Promise.all([
      productsPromise,
      query<{ category: string }>(
        `SELECT DISTINCT category
         FROM products
         WHERE category IS NOT NULL AND TRIM(category) <> ''
         ORDER BY category ASC`
      ),
    ]);

    return NextResponse.json({
      products: productsResult.rows.map((r) => mapProductRow(r)),
      categories: categoriesResult.rows.map((r) => r.category),
    });
  } catch (error) {
    return serverErrorResponse(error, "Failed to load products");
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

    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) {
      return badRequestResponse("Product name is required.");
    }

    const sku =
      typeof body.sku === "string" && body.sku.trim() !== ""
        ? body.sku.trim()
        : null;
    const category =
      typeof body.category === "string" && body.category.trim() !== ""
        ? body.category.trim()
        : null;

    const costPrice = parseNumber(body.cost_price, { min: 0 });
    const sellPrice = parseNumber(body.sell_price, { min: 0 });
    const stockQty = parseNumber(body.stock_qty ?? 0, { min: 0, integer: true });
    const lowStockLimit = parseNumber(body.low_stock_limit ?? 3, {
      min: 0,
      integer: true,
    });

    if (costPrice === null) {
      return badRequestResponse("Cost price must be a non-negative number.");
    }
    if (sellPrice === null) {
      return badRequestResponse("Sell price must be a non-negative number.");
    }
    if (stockQty === null) {
      return badRequestResponse("Stock quantity must be a non-negative integer.");
    }
    if (lowStockLimit === null) {
      return badRequestResponse(
        "Low stock limit must be a non-negative integer."
      );
    }

    const result = await query(
      `INSERT INTO products (sku, name, category, cost_price, sell_price, stock_qty, low_stock_limit)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, sku, name, category, cost_price, sell_price, stock_qty, low_stock_limit, created_at`,
      [sku, name, category, costPrice, sellPrice, stockQty, lowStockLimit]
    );

    return NextResponse.json(
      { product: mapProductRow(result.rows[0]) },
      { status: 201 }
    );
  } catch (error) {
    const pgError = error as { code?: string };
    if (pgError.code === "23505") {
      return NextResponse.json(
        { error: "A product with that SKU already exists." },
        { status: 409 }
      );
    }
    return serverErrorResponse(error, "Failed to create product");
  }
}
