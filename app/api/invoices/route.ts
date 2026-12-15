import { NextRequest, NextResponse } from "next/server";
import { isAuthenticatedRequest } from "@/lib/auth";
import { query, withTransaction } from "@/lib/db";
import {
  badRequestResponse,
  buildInvoiceCreatedAtWhereClause,
  isValidUuid,
  mapInvoiceItemRow,
  mapInvoiceRow,
  parseNumber,
  parseRangeAndTimeZone,
  roundMoney,
  serverErrorResponse,
  unauthorizedResponse,
} from "@/lib/api-utils";
import type { InvoiceItem, PaymentMode } from "@/lib/types";

const VALID_PAYMENT_MODES: ReadonlySet<PaymentMode> = new Set([
  "CASH",
  "UPI",
  "CARD",
]);

const MAX_CUSTOMER_NAME_LENGTH = 255;
const MAX_CUSTOMER_PHONE_LENGTH = 32;
const MAX_CAR_MODEL_LENGTH = 120;

class InvoiceValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function parseOptionalTextField(
  rawValue: unknown,
  fieldLabel: string,
  maxLength: number
): { value: string | null } | { error: string } {
  if (rawValue === undefined || rawValue === null) {
    return { value: null };
  }
  if (typeof rawValue !== "string") {
    return { error: `${fieldLabel} must be a string.` };
  }
  const trimmed = rawValue.trim();
  if (trimmed === "") {
    return { value: null };
  }
  if (trimmed.length > maxLength) {
    return {
      error: `${fieldLabel} must be at most ${maxLength} characters.`,
    };
  }
  return { value: trimmed };
}

export async function GET(request: NextRequest) {
  if (!(await isAuthenticatedRequest())) {
    return unauthorizedResponse();
  }

  try {
    const { searchParams } = new URL(request.url);
    const parsedRange = parseRangeAndTimeZone(searchParams, "all");
    if ("error" in parsedRange) {
      return badRequestResponse(parsedRange.error);
    }
    const { range, timeZone } = parsedRange;

    const limitParam = parseNumber(searchParams.get("limit") ?? 50, {
      min: 1,
      integer: true,
    });
    if (limitParam === null) {
      return badRequestResponse("limit must be a positive integer.");
    }
    const limit = Math.min(limitParam, 200);

    const params: unknown[] = [limit];
    let whereClause = "";

    if (range !== "all") {
      params.push(timeZone);
      whereClause = buildInvoiceCreatedAtWhereClause(range, params.length);
    }

    const invoicesResult = await query(
      `SELECT id, invoice_no, customer_name, customer_phone, car_model,
              labor_charge, discount, total_amount, total_profit, payment_mode, created_at
       FROM invoices
       ${whereClause}
       ORDER BY created_at DESC, invoice_no DESC
       LIMIT $1`,
      params
    );

    if (invoicesResult.rows.length === 0) {
      return NextResponse.json({ invoices: [] });
    }

    const invoiceIds = invoicesResult.rows.map((r) => String(r.id));
    const itemsResult = await query(
      `SELECT id, invoice_id, product_id, product_name, qty,
              cost_price_snapshot, sell_price_snapshot
       FROM invoice_items
       WHERE invoice_id = ANY($1::uuid[])
       ORDER BY id ASC`,
      [invoiceIds]
    );

    const itemsByInvoice = new Map<string, InvoiceItem[]>();
    for (const row of itemsResult.rows) {
      const mapped = mapInvoiceItemRow(row);
      const list = itemsByInvoice.get(mapped.invoice_id);
      if (list) {
        list.push(mapped);
      } else {
        itemsByInvoice.set(mapped.invoice_id, [mapped]);
      }
    }

    const invoices = invoicesResult.rows.map((row) =>
      mapInvoiceRow(row, itemsByInvoice.get(String(row.id)) ?? [])
    );

    return NextResponse.json({ invoices });
  } catch (error) {
    return serverErrorResponse(error, "Failed to load invoices");
  }
}

export async function POST(request: NextRequest) {
  if (!(await isAuthenticatedRequest())) {
    return unauthorizedResponse();
  }

  try {
    const body = (await request.json().catch(() => null)) as {
      customer_name?: unknown;
      customer_phone?: unknown;
      car_model?: unknown;
      labor_charge?: unknown;
      discount?: unknown;
      payment_mode?: unknown;
      items?: unknown;
    } | null;

    if (!body) {
      return badRequestResponse("Invalid JSON payload.");
    }

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return badRequestResponse(
        "At least one item is required to generate a bill."
      );
    }

    const mergedQuantities = new Map<string, number>();
    for (const rawItem of body.items) {
      if (!rawItem || typeof rawItem !== "object") {
        return badRequestResponse("Invalid line item.");
      }
      const itemObj = rawItem as { product_id?: unknown; qty?: unknown };
      const productId =
        typeof itemObj.product_id === "string" ? itemObj.product_id.trim() : "";
      if (!isValidUuid(productId)) {
        return badRequestResponse("Invalid product ID in cart.");
      }
      const qty = parseNumber(itemObj.qty, { min: 1, integer: true });
      if (qty === null) {
        return badRequestResponse(
          "Each item quantity must be a positive integer."
        );
      }
      mergedQuantities.set(
        productId,
        (mergedQuantities.get(productId) ?? 0) + qty
      );
    }

    const parsedLaborCharge = parseNumber(body.labor_charge ?? 0, { min: 0 });
    const parsedDiscount = parseNumber(body.discount ?? 0, { min: 0 });
    if (parsedLaborCharge === null) {
      return badRequestResponse("Labor charge must be a non-negative number.");
    }
    if (parsedDiscount === null) {
      return badRequestResponse("Discount must be a non-negative number.");
    }
    const laborCharge = roundMoney(parsedLaborCharge);
    const discount = roundMoney(parsedDiscount);

    const rawPaymentMode =
      typeof body.payment_mode === "string"
        ? body.payment_mode.trim().toUpperCase()
        : "CASH";
    if (!VALID_PAYMENT_MODES.has(rawPaymentMode as PaymentMode)) {
      return badRequestResponse("Payment mode must be CASH, UPI, or CARD.");
    }
    const paymentMode = rawPaymentMode as PaymentMode;

    const customerNameResult = parseOptionalTextField(
      body.customer_name,
      "Customer name",
      MAX_CUSTOMER_NAME_LENGTH
    );
    if ("error" in customerNameResult) {
      return badRequestResponse(customerNameResult.error);
    }

    const customerPhoneResult = parseOptionalTextField(
      body.customer_phone,
      "Customer phone",
      MAX_CUSTOMER_PHONE_LENGTH
    );
    if ("error" in customerPhoneResult) {
      return badRequestResponse(customerPhoneResult.error);
    }

    const carModelResult = parseOptionalTextField(
      body.car_model,
      "Car model",
      MAX_CAR_MODEL_LENGTH
    );
    if ("error" in carModelResult) {
      return badRequestResponse(carModelResult.error);
    }

    const customerName = customerNameResult.value;
    const customerPhone = customerPhoneResult.value;
    const carModel = carModelResult.value;

    const productIds = Array.from(mergedQuantities.keys()).sort();

    const createdInvoice = await withTransaction(async (client) => {
      // Lock all referenced product rows in deterministic order to prevent deadlocks
      const lockedProductsResult = await client.query<{
        id: string;
        name: string;
        cost_price: string;
        sell_price: string;
        stock_qty: number;
      }>(
        `SELECT id, name, cost_price, sell_price, stock_qty
         FROM products
         WHERE id = ANY($1::uuid[])
         ORDER BY id ASC
         FOR UPDATE`,
        [productIds]
      );

      const productMap = new Map(
        lockedProductsResult.rows.map((row) => [row.id, row])
      );

      let itemsSubtotal = 0;
      let itemsGrossProfit = 0;

      const preparedItems: Array<{
        product_id: string;
        product_name: string;
        qty: number;
        cost_price: number;
        sell_price: number;
      }> = [];

      for (const productId of productIds) {
        const requestedQty = mergedQuantities.get(productId)!;
        const product = productMap.get(productId);
        if (!product) {
          throw new InvoiceValidationError(
            "One or more products in the cart no longer exist.",
            404
          );
        }
        if (product.stock_qty < requestedQty) {
          throw new InvoiceValidationError(
            `Insufficient stock for "${product.name}": available ${product.stock_qty}, requested ${requestedQty}.`,
            409
          );
        }

        const costPrice = roundMoney(Number(product.cost_price));
        const sellPrice = roundMoney(Number(product.sell_price));
        const lineRevenue = roundMoney(sellPrice * requestedQty);
        const lineCost = roundMoney(costPrice * requestedQty);
        const lineProfit = roundMoney(lineRevenue - lineCost);

        itemsSubtotal = roundMoney(itemsSubtotal + lineRevenue);
        itemsGrossProfit = roundMoney(itemsGrossProfit + lineProfit);

        preparedItems.push({
          product_id: product.id,
          product_name: product.name,
          qty: requestedQty,
          cost_price: costPrice,
          sell_price: sellPrice,
        });
      }

      const totalAmount = roundMoney(itemsSubtotal + laborCharge - discount);
      const totalProfit = roundMoney(itemsGrossProfit + laborCharge - discount);

      if (totalAmount < 0) {
        throw new InvoiceValidationError(
          "Discount cannot exceed items total plus labor charge.",
          400
        );
      }

      // Deduct stock atomically in bulk inside transaction
      const deductIds = preparedItems.map((item) => item.product_id);
      const deductQtys = preparedItems.map((item) => item.qty);
      await client.query(
        `UPDATE products AS p
         SET stock_qty = p.stock_qty - u.qty
         FROM UNNEST($1::uuid[], $2::int[]) AS u(id, qty)
         WHERE p.id = u.id`,
        [deductIds, deductQtys]
      );

      const invoiceInsertResult = await client.query(
        `INSERT INTO invoices (
           customer_name, customer_phone, car_model,
           labor_charge, discount, total_amount, total_profit, payment_mode
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, invoice_no, customer_name, customer_phone, car_model,
                   labor_charge, discount, total_amount, total_profit, payment_mode, created_at`,
        [
          customerName,
          customerPhone,
          carModel,
          laborCharge,
          discount,
          totalAmount,
          totalProfit,
          paymentMode,
        ]
      );

      const invoiceRow = invoiceInsertResult.rows[0];
      const insertedItems: InvoiceItem[] = [];

      for (const item of preparedItems) {
        const itemInsertResult = await client.query(
          `INSERT INTO invoice_items (
             invoice_id, product_id, product_name, qty,
             cost_price_snapshot, sell_price_snapshot
           )
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING id, invoice_id, product_id, product_name, qty,
                     cost_price_snapshot, sell_price_snapshot`,
          [
            invoiceRow.id,
            item.product_id,
            item.product_name,
            item.qty,
            item.cost_price,
            item.sell_price,
          ]
        );
        insertedItems.push(mapInvoiceItemRow(itemInsertResult.rows[0]));
      }

      return mapInvoiceRow(invoiceRow, insertedItems);
    });

    return NextResponse.json({ invoice: createdInvoice }, { status: 201 });
  } catch (error) {
    if (error instanceof InvoiceValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    return serverErrorResponse(error, "Failed to generate invoice");
  }
}
