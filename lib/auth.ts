import crypto from "crypto";
import { cookies } from "next/headers";

export const AUTH_COOKIE_NAME = "mod_motive_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getConfiguredPin(): string {
  const pin = process.env.APP_PIN?.trim();
  if (!pin) {
    throw new Error("APP_PIN environment variable is not configured.");
  }
  return pin;
}

function getSigningSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim() || process.env.APP_PIN?.trim();
  if (!secret) {
    throw new Error(
      "AUTH_SECRET or APP_PIN environment variable is not configured."
    );
  }
  return secret;
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyPin(inputPin: string): boolean {
  const expected = getConfiguredPin();
  return constantTimeEquals(inputPin.trim(), expected);
}

export function createSessionToken(): string {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = `authenticated.${expiresAt}`;
  const signature = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("hex");
  return `${payload}.${signature}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;

  const [status, expStr, providedSig] = parts;
  if (status !== "authenticated") return false;
  if (!/^\d+$/.test(expStr) || !/^[0-9a-f]{64}$/i.test(providedSig)) {
    return false;
  }

  const expiresAt = Number(expStr);
  if (!Number.isSafeInteger(expiresAt) || expiresAt < Math.floor(Date.now() / 1000)) {
    return false;
  }

  let expectedSig: string;
  try {
    expectedSig = crypto
      .createHmac("sha256", getSigningSecret())
      .update(`${status}.${expStr}`)
      .digest("hex");
  } catch {
    return false;
  }

  return constantTimeEquals(providedSig, expectedSig);
}

export async function isAuthenticatedRequest(): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
    return verifySessionToken(token);
  } catch {
    return false;
  }
}

export function getSessionCookieOptions() {
  return {
    name: AUTH_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}
