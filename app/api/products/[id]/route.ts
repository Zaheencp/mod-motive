import { NextRequest, NextResponse } from "next/server";
import { isAuthenticatedRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import {
  badRequestResponse,
  isValidUuid,
  mapProductRow,
  parseNumber,
  serverErrorResponse,
  unauthorizedResponse,
} from "@/lib/api-utils";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAuthenticatedRequest())) {
    return unauthorizedResponse();
  }

  try {
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return badRequestResponse("Invalid product ID.");
    }

    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body) {
      return badRequestResponse("Invalid JSON payload.");
    }

    const updates: string[] = [];
    const values: unknown[] = [];

    if ("name" in body) {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name) return badRequestResponse("Product name cannot be empty.");
      values.push(name);
      updates.push(`name = $${values.length}`);
    }

    if ("sku" in body) {
      const sku =
        typeof body.sku === "string" && body.sku.trim() !== ""
          ? body.sku.trim()
          : null;
      values.push(sku);
      updates.push(`sku = $${values.length}`);
    }

    if ("category" in body) {
      const category =
        typeof body.category === "string" && body.category.trim() !== ""
          ? body.category.trim()
          : null;
      values.push(category);
      updates.push(`category = $${values.length}`);
    }

    if ("cost_price" in body) {
      const costPrice = parseNumber(body.cost_price, { min: 0 });
      if (costPrice === null) {
        return badRequestResponse("Cost price must be a non-negative number.");
      }
      values.push(costPrice);
      updates.push(`cost_price = $${values.length}`);
    }

    if ("sell_price" in body) {
      const sellPrice = parseNumber(body.sell_price, { min: 0 });
      if (sellPrice === null) {
        return badRequestResponse("Sell price must be a non-negative number.");
      }
      values.push(sellPrice);
      updates.push(`sell_price = $${values.length}`);
    }

    if ("low_stock_limit" in body) {
      const lowLimit = parseNumber(body.low_stock_limit, {
        min: 0,
        integer: true,
      });
      if (lowLimit === null) {
        return badRequestResponse(
          "Low stock limit must be a non-negative integer."
        );
      }
      values.push(lowLimit);
      updates.push(`low_stock_limit = $${values.length}`);
    }

    if ("restock_delta" in body) {
      const delta = parseNumber(body.restock_delta, { integer: true });
      if (delta === null || delta === 0) {
        return badRequestResponse("Restock delta must be a non-zero integer.");
      }
      values.push(delta);
      updates.push(`stock_qty = stock_qty + $${values.length}`);
    } else if ("stock_qty" in body) {
      const stockQty = parseNumber(body.stock_qty, { min: 0, integer: true });
      if (stockQty === null) {
        return badRequestResponse(
          "Stock quantity must be a non-negative integer."
        );
      }
      values.push(stockQty);
      updates.push(`stock_qty = $${values.length}`);
    }

    if (updates.length === 0) {
      return badRequestResponse("No valid fields provided for update.");
    }

    values.push(id);
    const idParamIdx = values.length;

    const result = await query(
      `UPDATE products
       SET ${updates.join(", ")}
       WHERE id = $${idParamIdx}
       RETURNING id, sku, name, category, cost_price, sell_price, stock_qty, low_stock_limit, created_at`,
      values
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    return NextResponse.json({ product: mapProductRow(result.rows[0]) });
  } catch (error) {
    const pgError = error as { code?: string };
    if (pgError.code === "23505") {
      return NextResponse.json(
        { error: "A product with that SKU already exists." },
        { status: 409 }
      );
    }
    if (pgError.code === "23514") {
      return badRequestResponse("Stock quantity cannot be negative.");
    }
    return serverErrorResponse(error, "Failed to update product");
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAuthenticatedRequest())) {
    return unauthorizedResponse();
  }

  try {
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return badRequestResponse("Invalid product ID.");
    }

    const result = await query(
      `DELETE FROM products
       WHERE id = $1
       RETURNING id`,
      [id]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    return serverErrorResponse(error, "Failed to delete product");
  }
}
