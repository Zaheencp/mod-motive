import type { DealerProfile } from "./dealer";
import { formatCurrency, formatDateTime } from "./format";
import type { Invoice } from "./types";

const LOGICAL_WIDTH = 760;
const PADDING = 36;
const CONTENT_WIDTH = LOGICAL_WIDTH - PADDING * 2;
const SCALE = 2;
const FONT_FAMILY =
  'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

const BILL_HEADER_IMAGE_PATH = "/bill-header.jpg";

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    const words = trimmed.split(/\s+/);
    let current = "";

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }

  return lines.length > 0 ? lines : [""];
}

export async function renderInvoiceToPngBlob(
  invoice: Invoice,
  dealer: DealerProfile
): Promise<Blob> {
  if (typeof document === "undefined") {
    throw new Error("Bill image generation is only supported in the browser.");
  }

  const measureCanvas = document.createElement("canvas");
  const mCtx = measureCanvas.getContext("2d");
  if (!mCtx) {
    throw new Error("Unable to initialize canvas context.");
  }

  const headerImg = await loadImage(BILL_HEADER_IMAGE_PATH);

  // Measure dynamic blocks
  mCtx.font = `700 28px ${FONT_FAMILY}`;
  const dealerNameLines = wrapLines(
    mCtx,
    dealer.name.toUpperCase(),
    CONTENT_WIDTH - 56
  );

  mCtx.font = `400 17px ${FONT_FAMILY}`;
  const addressLines = wrapLines(mCtx, dealer.address, CONTENT_WIDTH);

  const bannerDrawWidth = LOGICAL_WIDTH - 48;
  const bannerDrawHeight =
    headerImg && headerImg.naturalWidth > 0
      ? Math.round(
          bannerDrawWidth * (headerImg.naturalHeight / headerImg.naturalWidth)
        )
      : 0;

  const items = invoice.items ?? [];
  mCtx.font = `500 17px ${FONT_FAMILY}`;
  const itemLayouts = items.map((item) => {
    const nameLines = wrapLines(mCtx, item.product_name, 330);
    const rowHeight = Math.max(46, 18 + nameLines.length * 22 + 12);
    return { item, nameLines, rowHeight };
  });

  const bannerBlockHeight =
    headerImg && bannerDrawHeight > 0 ? 16 + bannerDrawHeight + 16 : 0;

  const headerTopArea = headerImg
    ? bannerBlockHeight + 16
    : 24 + Math.max(40, dealerNameLines.length * 34) + 12;

  const headerHeight =
    headerTopArea +
    addressLines.length * 23 +
    (dealer.phone ? 28 : 0) +
    20;

  const metaRows: Array<[string, string]> = [
    ["Invoice No", `#${invoice.invoice_no}`],
    ["Generated", formatDateTime(invoice.created_at)],
    ["Payment Mode", invoice.payment_mode],
    ["Customer", invoice.customer_name || "Walk-in Customer"],
  ];
  if (invoice.customer_phone) {
    metaRows.push(["Phone", invoice.customer_phone]);
  }
  if (invoice.car_model) {
    metaRows.push(["Vehicle", invoice.car_model]);
  }

  const metaBoxHeight = 20 + metaRows.length * 28 + 14;
  const tableHeaderHeight = 38;
  const itemsTotalHeight = itemLayouts.reduce(
    (sum, entry) => sum + entry.rowHeight,
    0
  );
  const summaryRowsCount =
    1 +
    (invoice.labor_charge > 0 ? 1 : 0) +
    (invoice.discount > 0 ? 1 : 0);
  const totalsHeight = 24 + summaryRowsCount * 28 + 22 + 54;
  const footerHeight = 76;

  const totalHeight =
    8 + // top red accent bar
    headerHeight +
    20 +
    metaBoxHeight +
    20 +
    tableHeaderHeight +
    itemsTotalHeight +
    16 +
    totalsHeight +
    footerHeight;

  const canvas = document.createElement("canvas");
  canvas.width = LOGICAL_WIDTH * SCALE;
  canvas.height = totalHeight * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to initialize 2D canvas.");
  }

  ctx.scale(SCALE, SCALE);
  ctx.textBaseline = "top";

  // Crisp white bill background (#FFFFFF)
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, LOGICAL_WIDTH, totalHeight);

  // Outer 1px border (#D4D4D8)
  ctx.strokeStyle = "#D4D4D8";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, LOGICAL_WIDTH - 2, totalHeight - 2);

  // Top solid crimson stripe (#DC2626)
  ctx.fillStyle = "#DC2626";
  ctx.fillRect(0, 0, LOGICAL_WIDTH, 8);

  let y = 8;

  // Dealer Header Surface (#FFFFFF, with #000000 strip behind the black logo banner)
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(1, y, LOGICAL_WIDTH - 2, headerHeight);

  if (headerImg && bannerDrawHeight > 0) {
    ctx.fillStyle = "#000000";
    ctx.fillRect(1, y, LOGICAL_WIDTH - 2, bannerBlockHeight);
    ctx.drawImage(headerImg, 24, y + 16, bannerDrawWidth, bannerDrawHeight);

    let hy = y + bannerBlockHeight + 16;

    // Centered Dealer Address & Phone on crisp white surface below banner
    ctx.textAlign = "center";
    ctx.fillStyle = "#3F3F46";
    ctx.font = `400 16px ${FONT_FAMILY}`;
    addressLines.forEach((line, idx) => {
      ctx.fillText(line, LOGICAL_WIDTH / 2, hy + idx * 23);
    });
    hy += addressLines.length * 23;

    if (dealer.phone) {
      hy += 6;
      ctx.fillStyle = "#09090B";
      ctx.font = `600 16px ${FONT_FAMILY}`;
      ctx.fillText(`Ph: ${dealer.phone}`, LOGICAL_WIDTH / 2, hy);
    }
    ctx.textAlign = "left";
  } else {
    let hy = y + 24;

    // Fallback text header if banner fails to load
    ctx.fillStyle = "#DC2626";
    ctx.fillRect(PADDING, hy + 2, 36, 36);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `700 22px ${FONT_FAMILY}`;
    ctx.textAlign = "center";
    ctx.fillText("M", PADDING + 18, hy + 9);
    ctx.textAlign = "left";

    ctx.fillStyle = "#09090B";
    ctx.font = `700 28px ${FONT_FAMILY}`;
    dealerNameLines.forEach((line, idx) => {
      ctx.fillText(line, PADDING + 52, hy + idx * 34);
    });

    hy += Math.max(40, dealerNameLines.length * 34) + 12;

    ctx.fillStyle = "#52525B";
    ctx.font = `400 17px ${FONT_FAMILY}`;
    addressLines.forEach((line, idx) => {
      ctx.fillText(line, PADDING, hy + idx * 23);
    });
    hy += addressLines.length * 23;

    if (dealer.phone) {
      hy += 6;
      ctx.fillStyle = "#09090B";
      ctx.font = `500 16px ${FONT_FAMILY}`;
      ctx.fillText(`Ph: ${dealer.phone}`, PADDING, hy);
    }
  }

  ctx.fillStyle = "#E4E4E7";
  ctx.fillRect(1, y + headerHeight - 1, LOGICAL_WIDTH - 2, 1);

  y += headerHeight + 20;

  // General Details Box (#FAFAFA with #E4E4E7 border)
  ctx.fillStyle = "#FAFAFA";
  ctx.fillRect(PADDING, y, CONTENT_WIDTH, metaBoxHeight);
  ctx.strokeStyle = "#E4E4E7";
  ctx.lineWidth = 1;
  ctx.strokeRect(PADDING + 0.5, y + 0.5, CONTENT_WIDTH - 1, metaBoxHeight - 1);

  let my = y + 18;
  for (const [label, value] of metaRows) {
    ctx.fillStyle = "#52525B";
    ctx.font = `500 15px ${FONT_FAMILY}`;
    ctx.textAlign = "left";
    ctx.fillText(label.toUpperCase(), PADDING + 18, my + 1);

    ctx.fillStyle = "#09090B";
    ctx.font = `600 16px ${FONT_FAMILY}`;
    ctx.textAlign = "right";
    ctx.fillText(value, PADDING + CONTENT_WIDTH - 18, my);
    my += 28;
  }
  ctx.textAlign = "left";

  y += metaBoxHeight + 20;

  // Line Items Table Header (#F4F4F5)
  ctx.fillStyle = "#F4F4F5";
  ctx.fillRect(PADDING, y, CONTENT_WIDTH, tableHeaderHeight);
  ctx.strokeStyle = "#E4E4E7";
  ctx.strokeRect(
    PADDING + 0.5,
    y + 0.5,
    CONTENT_WIDTH - 1,
    tableHeaderHeight - 1
  );

  ctx.fillStyle = "#52525B";
  ctx.font = `600 13px ${FONT_FAMILY}`;
  ctx.fillText("ITEM", PADDING + 14, y + 12);
  ctx.textAlign = "right";
  ctx.fillText("QTY", PADDING + 440, y + 12);
  ctx.fillText("RATE", PADDING + 555, y + 12);
  ctx.fillText("AMOUNT", PADDING + CONTENT_WIDTH - 14, y + 12);
  ctx.textAlign = "left";

  y += tableHeaderHeight;

  // Line Items Rows (#FFFFFF)
  for (const { item, nameLines, rowHeight } of itemLayouts) {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(PADDING, y, CONTENT_WIDTH, rowHeight);
    ctx.strokeStyle = "#E4E4E7";
    ctx.strokeRect(PADDING + 0.5, y + 0.5, CONTENT_WIDTH - 1, rowHeight - 1);

    ctx.fillStyle = "#09090B";
    ctx.font = `500 17px ${FONT_FAMILY}`;
    nameLines.forEach((line, idx) => {
      ctx.fillText(line, PADDING + 14, y + 14 + idx * 22);
    });

    ctx.textAlign = "right";
    ctx.fillStyle = "#52525B";
    ctx.font = `500 16px ${FONT_FAMILY}`;
    ctx.fillText(String(item.qty), PADDING + 440, y + 14);
    ctx.fillText(
      formatCurrency(item.sell_price_snapshot),
      PADDING + 555,
      y + 14
    );

    ctx.fillStyle = "#09090B";
    ctx.font = `600 17px ${FONT_FAMILY}`;
    ctx.fillText(
      formatCurrency(item.sell_price_snapshot * item.qty),
      PADDING + CONTENT_WIDTH - 14,
      y + 14
    );
    ctx.textAlign = "left";

    y += rowHeight;
  }

  y += 16;

  // Totals Card (#FAFAFA)
  ctx.fillStyle = "#FAFAFA";
  ctx.fillRect(PADDING, y, CONTENT_WIDTH, totalsHeight);
  ctx.strokeStyle = "#E4E4E7";
  ctx.strokeRect(PADDING + 0.5, y + 0.5, CONTENT_WIDTH - 1, totalsHeight - 1);

  const itemsSubtotal = items.reduce(
    (sum, item) => sum + item.sell_price_snapshot * item.qty,
    0
  );

  let ty = y + 18;
  ctx.fillStyle = "#52525B";
  ctx.font = `500 16px ${FONT_FAMILY}`;
  ctx.fillText("Items Subtotal", PADDING + 18, ty);
  ctx.textAlign = "right";
  ctx.fillStyle = "#09090B";
  ctx.fillText(formatCurrency(itemsSubtotal), PADDING + CONTENT_WIDTH - 18, ty);
  ctx.textAlign = "left";
  ty += 28;

  if (invoice.labor_charge > 0) {
    ctx.fillStyle = "#52525B";
    ctx.fillText("Fitting / Labor", PADDING + 18, ty);
    ctx.textAlign = "right";
    ctx.fillStyle = "#09090B";
    ctx.fillText(
      `+${formatCurrency(invoice.labor_charge)}`,
      PADDING + CONTENT_WIDTH - 18,
      ty
    );
    ctx.textAlign = "left";
    ty += 28;
  }

  if (invoice.discount > 0) {
    ctx.fillStyle = "#52525B";
    ctx.fillText("Discount", PADDING + 18, ty);
    ctx.textAlign = "right";
    ctx.fillStyle = "#DC2626";
    ctx.fillText(
      `-${formatCurrency(invoice.discount)}`,
      PADDING + CONTENT_WIDTH - 18,
      ty
    );
    ctx.textAlign = "left";
    ty += 28;
  }

  // Divider before Grand Total
  ty += 4;
  ctx.fillStyle = "#D4D4D8";
  ctx.fillRect(PADDING + 18, ty, CONTENT_WIDTH - 36, 1);
  ty += 16;

  ctx.fillStyle = "#09090B";
  ctx.font = `700 22px ${FONT_FAMILY}`;
  ctx.fillText("GRAND TOTAL", PADDING + 18, ty);

  ctx.textAlign = "right";
  ctx.fillStyle = "#09090B";
  ctx.font = `700 26px ${FONT_FAMILY}`;
  ctx.fillText(
    formatCurrency(invoice.total_amount),
    PADDING + CONTENT_WIDTH - 18,
    ty - 2
  );
  ctx.textAlign = "left";

  // Footer
  y += totalsHeight + 24;
  ctx.textAlign = "center";
  ctx.fillStyle = "#15803D";
  ctx.font = `600 14px ${FONT_FAMILY}`;
  ctx.fillText(
    `PAID VIA ${invoice.payment_mode}  •  THANK YOU FOR VISITING`,
    LOGICAL_WIDTH / 2,
    y
  );
  ctx.fillStyle = "#52525B";
  ctx.font = `400 13px ${FONT_FAMILY}`;
  ctx.fillText(dealer.name, LOGICAL_WIDTH / 2, y + 24);
  ctx.textAlign = "left";

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Failed to encode PNG bill image."));
          return;
        }
        resolve(blob);
      },
      "image/png",
      1
    );
  });
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function shareInvoiceImage(
  blob: Blob,
  invoice: Invoice,
  dealer: DealerProfile
): Promise<"shared" | "downloaded" | "cancelled"> {
  const filename = `Mod-Motive-Invoice-${invoice.invoice_no}.png`;
  const file = new File([blob], filename, { type: "image/png" });

  if (
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        files: [file],
        title: `${dealer.name} — Invoice #${invoice.invoice_no}`,
        text: `Invoice #${invoice.invoice_no} • ${formatCurrency(invoice.total_amount)}`,
      });
      return "shared";
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return "cancelled";
      }
      // Fall through to download if OS share fails
    }
  }

  triggerBlobDownload(blob, filename);
  return "downloaded";
}
