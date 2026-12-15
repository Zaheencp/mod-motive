"use client";

import { useCallback, useEffect, useState } from "react";
import { Delete, LockKeyhole, ShieldAlert } from "lucide-react";

interface PinLockScreenProps {
  onUnlocked: () => void;
}

const KEYPAD_KEYS = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "CLR",
  "0",
  "DEL",
] as const;

export function PinLockScreen({ onUnlocked }: PinLockScreenProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submitPin = useCallback(
    async (candidate: string) => {
      if (candidate.length !== 4 || submitting) return;
      setSubmitting(true);
      setError(null);
      try {
        const res = await fetch("/api/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin: candidate }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          authenticated?: boolean;
        };
        if (!res.ok) {
          setError(data.error ?? "Invalid Shop PIN");
          setPin("");
          return;
        }
        onUnlocked();
      } catch {
        setError("Network error while verifying PIN.");
        setPin("");
      } finally {
        setSubmitting(false);
      }
    },
    [onUnlocked, submitting]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (submitting) return;
      setError(null);
      setPin((prev) => {
        if (prev.length >= 4) return prev;
        const next = prev + digit;
        if (next.length === 4) {
          void submitPin(next);
        }
        return next;
      });
    },
    [submitPin, submitting]
  );

  const handleDelete = useCallback(() => {
    if (submitting) return;
    setError(null);
    setPin((prev) => prev.slice(0, -1));
  }, [submitting]);

  const handleClear = useCallback(() => {
    if (submitting) return;
    setError(null);
    setPin("");
  }, [submitting]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) {
        handleDigit(e.key);
      } else if (e.key === "Backspace") {
        handleDelete();
      } else if (e.key === "Escape") {
        handleClear();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleClear, handleDelete, handleDigit]);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-between border-x border-[#242429] bg-[#09090B] px-6 py-10 pt-safe pb-safe">
      <div className="flex flex-col items-center pt-6">
        <div className="mb-4 flex h-12 w-12 items-center justify-center border border-[#242429] bg-[#121215]">
          <LockKeyhole className="h-5 w-5 text-[#DC2626]" strokeWidth={1.75} />
        </div>
        <p className="text-xs font-semibold tracking-[0.2em] text-[#9CA3AF] uppercase">
          Mod-Motive Terminal
        </p>
        <h1 className="mt-1.5 text-xl font-semibold tracking-tight text-[#F4F4F5]">
          Enter Shop PIN
        </h1>
        <p className="mt-1 text-xs text-[#9CA3AF]">
          4-digit register passcode required
        </p>

        <div className="mt-8 grid grid-cols-4 gap-3" aria-label="PIN entry">
          {[0, 1, 2, 3].map((slot) => {
            const filled = slot < pin.length;
            const active = slot === pin.length && !submitting;
            return (
              <div
                key={slot}
                className={`flex h-14 w-13 items-center justify-center border bg-[#121215] transition-colors ${
                  filled || active
                    ? "border-[#DC2626]"
                    : "border-[#242429]"
                }`}
              >
                {filled ? (
                  <span className="h-3 w-3 bg-[#F4F4F5]" />
                ) : (
                  <span className="h-1.5 w-1.5 bg-[#242429]" />
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-5 min-h-[38px] w-full">
          {error ? (
            <div className="flex items-center justify-center gap-2 border border-[#DC2626] bg-[#121215] px-3 py-2 text-xs font-medium text-[#DC2626]">
              <ShieldAlert className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{error}</span>
            </div>
          ) : submitting ? (
            <p className="text-center text-xs font-medium text-[#9CA3AF]">
              Verifying register PIN...
            </p>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5 pb-4">
        {KEYPAD_KEYS.map((key) => {
          if (key === "CLR") {
            return (
              <button
                key={key}
                type="button"
                disabled={submitting}
                onClick={handleClear}
                className="flex min-h-[58px] items-center justify-center border border-[#242429] bg-[#121215] text-xs font-semibold tracking-wider text-[#9CA3AF] uppercase transition-colors hover:bg-[#1A1A1F] hover:text-[#F4F4F5] active:border-[#DC2626] disabled:opacity-50"
              >
                Clear
              </button>
            );
          }
          if (key === "DEL") {
            return (
              <button
                key={key}
                type="button"
                disabled={submitting}
                onClick={handleDelete}
                aria-label="Backspace"
                className="flex min-h-[58px] items-center justify-center border border-[#242429] bg-[#121215] text-[#9CA3AF] transition-colors hover:bg-[#1A1A1F] hover:text-[#F4F4F5] active:border-[#DC2626] disabled:opacity-50"
              >
                <Delete className="h-5 w-5" strokeWidth={1.75} />
              </button>
            );
          }
          return (
            <button
              key={key}
              type="button"
              disabled={submitting}
              onClick={() => handleDigit(key)}
              className="tabular-nums flex min-h-[58px] items-center justify-center border border-[#242429] bg-[#121215] text-xl font-semibold text-[#F4F4F5] transition-colors hover:bg-[#1A1A1F] active:border-[#DC2626] active:bg-[#1A1A1F] disabled:opacity-50"
            >
              {key}
            </button>
          );
        })}
      </div>
    </main>
  );
}
