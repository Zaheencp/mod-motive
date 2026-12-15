import type { Invoice } from "./types";

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatCurrency(value: number | string): string {
  const num = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(num)) return "₹0";
  return inrFormatter.format(num);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatDateOnly(dateStr: string): string {
  const date = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function sanitizeIndianPhone(phone: string | null | undefined): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length > 10) {
    return digits.slice(-10);
  }
  return digits;
}

export function buildWhatsAppReceiptText(invoice: Invoice): string {
  const lines: string[] = [];
  lines.push(`*INVOICE #${invoice.invoice_no}*`);
  lines.push(`Date: ${formatDateTime(invoice.created_at)}`);
  if (invoice.customer_name) {
    lines.push(`Customer: ${invoice.customer_name}`);
  }
  if (invoice.car_model) {
    lines.push(`Vehicle: ${invoice.car_model}`);
  }
  lines.push("----------------------------");
  for (const item of invoice.items ?? []) {
    const lineTotal = item.sell_price_snapshot * item.qty;
    lines.push(
      `${item.product_name} x${item.qty} = ${formatCurrency(lineTotal)}`
    );
  }
  if (invoice.labor_charge > 0) {
    lines.push(`Fitting / Labor: ${formatCurrency(invoice.labor_charge)}`);
  }
  if (invoice.discount > 0) {
    lines.push(`Discount: -${formatCurrency(invoice.discount)}`);
  }
  lines.push("----------------------------");
  lines.push(`*TOTAL: ${formatCurrency(invoice.total_amount)}*`);
  lines.push(`Payment: ${invoice.payment_mode}`);
  lines.push("Thank you for visiting!");
  return lines.join("\n");
}

export function buildWhatsAppReceiptUrl(invoice: Invoice): string {
  const phone10 = sanitizeIndianPhone(invoice.customer_phone);
  const encoded = encodeURIComponent(buildWhatsAppReceiptText(invoice));
  if (phone10) {
    return `https://wa.me/91${phone10}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}
