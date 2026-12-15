import { NextRequest, NextResponse } from "next/server";
import { isAuthenticatedRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import {
  badRequestResponse,
  isValidUuid,
  serverErrorResponse,
  unauthorizedResponse,
} from "@/lib/api-utils";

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
      return badRequestResponse("Invalid expense ID.");
    }

    const result = await query(
      `DELETE FROM expenses
       WHERE id = $1
       RETURNING id`,
      [id]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "Expense not found." }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    return serverErrorResponse(error, "Failed to delete expense");
  }
}
