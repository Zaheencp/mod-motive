export interface DealerProfile {
  name: string;
  address: string;
  phone: string;
}

const STORAGE_KEY = "mod_motive_dealer_profile";

export function getDefaultDealerProfile(): DealerProfile {
  return {
    name:
      process.env.NEXT_PUBLIC_DEALER_NAME?.trim() ||
      "MOD-MOTIVE CAR ACCESSORIES",
    address:
      process.env.NEXT_PUBLIC_DEALER_ADDRESS?.trim() ||
      "Tap Edit Dealer to set your shop address",
    phone: process.env.NEXT_PUBLIC_DEALER_PHONE?.trim() || "",
  };
}

export function loadDealerProfile(): DealerProfile {
  const defaults = getDefaultDealerProfile();
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<DealerProfile>;
    return {
      name: parsed.name?.trim() || defaults.name,
      address: parsed.address?.trim() || defaults.address,
      phone: parsed.phone?.trim() ?? defaults.phone,
    };
  } catch {
    return defaults;
  }
}

export function saveDealerProfile(profile: DealerProfile): DealerProfile {
  const cleaned: DealerProfile = {
    name: profile.name.trim() || getDefaultDealerProfile().name,
    address: profile.address.trim() || getDefaultDealerProfile().address,
    phone: profile.phone.trim(),
  };
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
  }
  return cleaned;
}
