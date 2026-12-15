import { NextRequest, NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  createSessionToken,
  getSessionCookieOptions,
  isAuthenticatedRequest,
  verifyPin,
} from "@/lib/auth";
import { query } from "@/lib/db";
import { badRequestResponse, serverErrorResponse } from "@/lib/api-utils";

export async function GET() {
  try {
    const authenticated = await isAuthenticatedRequest();
    return NextResponse.json({ authenticated });
  } catch (error) {
    return serverErrorResponse(error, "Failed to verify auth status");
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as {
      pin?: unknown;
    } | null;

    if (!body || typeof body.pin !== "string" || !/^\d{4}$/.test(body.pin.trim())) {
      return badRequestResponse("Enter a valid 4-digit shop PIN.");
    }

    if (!verifyPin(body.pin)) {
      return NextResponse.json({ error: "Incorrect PIN." }, { status: 401 });
    }

    // Wake Neon compute & warm pool connection in the background right on PIN unlock
    void query("SELECT 1").catch(() => null);

    const token = createSessionToken();
    const response = NextResponse.json({ authenticated: true });
    response.cookies.set({
      ...getSessionCookieOptions(),
      value: token,
    });
    return response;
  } catch (error) {
    return serverErrorResponse(error, "PIN verification failed");
  }
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set({
    name: AUTH_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
