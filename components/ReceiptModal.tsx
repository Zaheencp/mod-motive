"use client";

import { useEffect, useState } from "react";
import { Download, Share2, Store, X } from "lucide-react";
import {
  renderInvoiceToPngBlob,
  shareInvoiceImage,
  triggerBlobDownload,
} from "@/lib/bill-image";
import { loadDealerProfile, type DealerProfile } from "@/lib/dealer";
import { formatDateTime, sanitizeIndianPhone } from "@/lib/format";
import type { Invoice } from "@/lib/types";
import { DealerSettingsModal } from "./DealerSettingsModal";

interface ReceiptModalProps {
  invoice: Invoice;
  onClose: () => void;
  closeLabel?: string;
}

export function ReceiptModal({
  invoice,
  onClose,
  closeLabel = "New Bill",
}: ReceiptModalProps) {
  const [dealer, setDealer] = useState<DealerProfile>(() => loadDealerProfile());
  const [dealerModalOpen, setDealerModalOpen] = useState(false);

  const [billBlob, setBillBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let createdUrl: string | null = null;

    renderInvoiceToPngBlob(invoice, dealer)
      .then((blob) => {
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setBillBlob(blob);
        setPreviewUrl(createdUrl);
        setRenderError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setRenderError(
          err instanceof Error ? err.message : "Failed to generate bill image."
        );
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [dealer, invoice]);

  const handleShareImage = async () => {
    if (!billBlob || sharing) return;
    setSharing(true);
    setStatusNote(null);
    try {
      const outcome = await shareInvoiceImage(billBlob, invoice, dealer);
      if (outcome === "shared") {
        setStatusNote("Bill image shared.");
      } else if (outcome === "downloaded") {
        setStatusNote(
          "PNG downloaded — attach the image directly in WhatsApp."
        );
      }
    } finally {
      setSharing(false);
    }
  };

  const handleDownload = () => {
    if (!billBlob) return;
    triggerBlobDownload(billBlob, `Mod-Motive-Invoice-${invoice.invoice_no}.png`);
    setStatusNote("Bill PNG saved to device.");
  };

  const phone10 = sanitizeIndianPhone(invoice.customer_phone);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/85 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col border border-[#242429] bg-[#121215] p-4 pb-5">
        <div className="flex items-start justify-between border-b border-[#242429] pb-3">
          <div>
            <span className="inline-block border border-[#16A34A] px-2 py-0.5 text-[11px] font-semibold tracking-wider text-[#16A34A] uppercase">
              Bill Image Ready
            </span>
            <h2
              id="receipt-modal-title"
              className="tabular-nums mt-1.5 text-lg font-semibold text-[#F4F4F5]"
            >
              Invoice #{invoice.invoice_no}
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              Generated {formatDateTime(invoice.created_at)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center border border-[#242429] bg-[#1A1A1F] text-[#9CA3AF] hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Rendered PNG Bill Preview */}
        <div className="mt-3 flex-1 overflow-y-auto border border-[#242429] bg-[#09090B] p-2">
          {renderError ? (
            <p className="p-4 text-center text-xs text-[#DC2626]">
              {renderError}
            </p>
          ) : previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt={`Invoice #${invoice.invoice_no} bill image`}
              className="h-auto w-full border border-[#242429]"
            />
          ) : (
            <div className="flex h-48 items-center justify-center text-xs text-[#9CA3AF]">
              Generating PNG bill image...
            </div>
          )}
        </div>

        {statusNote && (
          <div className="mt-2.5 flex items-center justify-between gap-2 border border-[#242429] bg-[#09090B] px-3 py-2 text-[11px] text-[#F4F4F5]">
            <span>{statusNote}</span>
            {phone10 && (
              <a
                href={`https://wa.me/91${phone10}`}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 font-semibold text-[#16A34A] underline"
              >
                Open Chat
              </a>
            )}
          </div>
        )}

        <div className="mt-3 grid grid-cols-1 gap-2">
          <button
            type="button"
            disabled={!billBlob || sharing}
            onClick={handleShareImage}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 bg-[#16A34A] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#15803D] disabled:opacity-50"
          >
            <Share2 className="h-4 w-4" strokeWidth={1.75} />
            {sharing ? "Preparing Image..." : "Share Bill Image"}
          </button>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={!billBlob}
              onClick={handleDownload}
              className="flex min-h-[44px] items-center justify-center gap-1.5 border border-[#242429] bg-[#1A1A1F] px-2 text-xs font-medium text-[#F4F4F5] hover:border-[#9CA3AF] disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
              Save PNG
            </button>
            <button
              type="button"
              onClick={() => setDealerModalOpen(true)}
              className="flex min-h-[44px] items-center justify-center gap-1.5 border border-[#242429] bg-[#1A1A1F] px-2 text-xs font-medium text-[#F4F4F5] hover:border-[#9CA3AF]"
            >
              <Store className="h-3.5 w-3.5" strokeWidth={1.75} />
              Dealer Info
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[44px] items-center justify-center bg-[#DC2626] px-2 text-xs font-semibold text-white hover:bg-[#B91C1C]"
            >
              {closeLabel}
            </button>
          </div>
        </div>
      </div>

      {dealerModalOpen && (
        <DealerSettingsModal
          initialProfile={dealer}
          onSave={(updated) => setDealer(updated)}
          onClose={() => setDealerModalOpen(false)}
        />
      )}
    </div>
  );
}
