"use client";

import { useCallback, useState } from "react";
import { Lock, Package, Receipt, Store, TrendingUp, Wallet } from "lucide-react";
import { loadDealerProfile, type DealerProfile } from "@/lib/dealer";
import { useProductCatalog } from "@/lib/use-catalog";
import { BillingTab } from "./BillingTab";
import { DealerSettingsModal } from "./DealerSettingsModal";
import { ExpensesTab } from "./ExpensesTab";
import { InventoryTab } from "./InventoryTab";
import { PinLockScreen } from "./PinLockScreen";
import { PnlTab } from "./PnlTab";

type TabId = "billing" | "inventory" | "expenses" | "pnl";

interface PosAppProps {
  initialAuthenticated: boolean;
}

const TABS: Array<{
  id: TabId;
  label: string;
  icon: typeof Receipt;
}> = [
  { id: "billing", label: "Billing", icon: Receipt },
  { id: "inventory", label: "Inventory", icon: Package },
  { id: "expenses", label: "Expenses", icon: Wallet },
  { id: "pnl", label: "P&L", icon: TrendingUp },
];

export function PosApp({ initialAuthenticated }: PosAppProps) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [activeTab, setActiveTab] = useState<TabId>("billing");
  const [dealerModalOpen, setDealerModalOpen] = useState(false);
  const [dealerProfile, setDealerProfile] = useState<DealerProfile>(() =>
    loadDealerProfile()
  );

  const handleUnauthorized = useCallback(() => {
    setAuthenticated(false);
  }, []);

  const catalog = useProductCatalog(authenticated, handleUnauthorized);

  const handleLock = async () => {
    await fetch("/api/auth", { method: "DELETE" }).catch(() => null);
    setAuthenticated(false);
  };

  if (!authenticated) {
    return <PinLockScreen onUnlocked={() => setAuthenticated(true)} />;
  }

  const activeLabel = TABS.find((t) => t.id === activeTab)?.label ?? "Billing";

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col border-x border-[#242429] bg-[#09090B]">
      {/* Compact Utilitarian Top Bar */}
      <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-[#242429] bg-[#121215] px-3 pt-safe">
        <div className="flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center bg-[#DC2626] text-xs font-bold text-white">
            M
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-xs font-bold tracking-[0.14em] text-[#F4F4F5] uppercase">
              Mod-Motive
            </span>
            <span className="text-xs text-[#9CA3AF]">/ {activeLabel}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setDealerProfile(loadDealerProfile());
              setDealerModalOpen(true);
            }}
            aria-label="Edit dealer header"
            className="flex min-h-[36px] items-center gap-1 border border-[#242429] bg-[#1A1A1F] px-2.5 text-[11px] font-medium text-[#9CA3AF] transition-colors hover:border-[#F4F4F5] hover:text-[#F4F4F5]"
          >
            <Store className="h-3.5 w-3.5" strokeWidth={1.75} />
            Dealer
          </button>
          <button
            type="button"
            onClick={handleLock}
            aria-label="Lock register"
            className="flex min-h-[36px] items-center gap-1.5 border border-[#242429] bg-[#1A1A1F] px-2.5 text-[11px] font-medium text-[#9CA3AF] transition-colors hover:border-[#DC2626] hover:text-[#F4F4F5]"
          >
            <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />
            Lock
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 pb-16">
        {activeTab === "billing" && (
          <BillingTab
            catalog={catalog}
            onUnauthorized={handleUnauthorized}
          />
        )}
        {activeTab === "inventory" && (
          <InventoryTab
            catalog={catalog}
            onUnauthorized={handleUnauthorized}
          />
        )}
        {activeTab === "expenses" && (
          <ExpensesTab onUnauthorized={handleUnauthorized} />
        )}
        {activeTab === "pnl" && (
          <PnlTab onUnauthorized={handleUnauthorized} />
        )}
      </main>

      {/* Fixed 4-Tab Bottom Navigation Bar */}
      <nav
        aria-label="Primary POS Navigation"
        className="fixed bottom-0 left-1/2 z-30 grid w-full max-w-md -translate-x-1/2 grid-cols-4 border-t border-x border-[#242429] bg-[#121215] pb-safe"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex min-h-[56px] flex-col items-center justify-center gap-1 transition-colors ${
                isActive
                  ? "text-[#F4F4F5]"
                  : "text-[#9CA3AF] hover:text-[#F4F4F5]"
              }`}
            >
              {isActive && (
                <span className="absolute top-0 right-0 left-0 h-[2px] bg-[#DC2626]" />
              )}
              <Icon
                className={`h-4 w-4 ${
                  isActive ? "text-[#DC2626]" : "text-[#9CA3AF]"
                }`}
                strokeWidth={1.75}
              />
              <span className="text-[11px] font-medium tracking-wide">
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>

      {dealerModalOpen && (
        <DealerSettingsModal
          initialProfile={dealerProfile}
          onSave={(saved) => setDealerProfile(saved)}
          onClose={() => setDealerModalOpen(false)}
        />
      )}
    </div>
  );
}
