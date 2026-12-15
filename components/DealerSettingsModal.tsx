"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { saveDealerProfile, type DealerProfile } from "@/lib/dealer";

interface DealerSettingsModalProps {
  initialProfile: DealerProfile;
  onSave: (profile: DealerProfile) => void;
  onClose: () => void;
}

export function DealerSettingsModal({
  initialProfile,
  onSave,
  onClose,
}: DealerSettingsModalProps) {
  const [name, setName] = useState(initialProfile.name);
  const [address, setAddress] = useState(initialProfile.address);
  const [phone, setPhone] = useState(initialProfile.phone);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = saveDealerProfile({ name, address, phone });
    onSave(saved);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dealer-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md border border-[#242429] bg-[#121215] p-4 pb-6"
      >
        <div className="flex items-center justify-between border-b border-[#242429] pb-3">
          <div>
            <h2
              id="dealer-modal-title"
              className="text-base font-semibold text-[#F4F4F5]"
            >
              Dealer Bill Header
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              Shown at the top of shared PNG bills
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dealer settings"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center border border-[#242429] bg-[#1A1A1F] text-[#9CA3AF]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="mt-3 space-y-2.5">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">
              Dealer / Shop Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Mod-Motive Car Accessories"
              className="min-h-[44px] w-full border border-[#242429] bg-[#1A1A1F] px-3 text-sm text-[#F4F4F5] placeholder-[#9CA3AF]/60 focus:border-[#DC2626] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">
              Shop Address *
            </label>
            <textarea
              rows={2}
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Shop No, Street, Area, City - PIN"
              className="w-full border border-[#242429] bg-[#1A1A1F] px-3 py-2.5 text-sm text-[#F4F4F5] placeholder-[#9CA3AF]/60 focus:border-[#DC2626] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">
              Dealer Phone (Optional)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98XXXXXXXX"
              className="tabular-nums min-h-[44px] w-full border border-[#242429] bg-[#1A1A1F] px-3 text-sm text-[#F4F4F5] placeholder-[#9CA3AF]/60 focus:border-[#DC2626] focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] border border-[#242429] bg-[#1A1A1F] text-xs font-semibold text-[#9CA3AF]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-[46px] bg-[#DC2626] text-xs font-semibold text-white hover:bg-[#B91C1C]"
          >
            Save Dealer Info
          </button>
        </div>
      </form>
    </div>
  );
}
