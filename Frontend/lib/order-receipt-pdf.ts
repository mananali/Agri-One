export type OrderReceiptData = {
  orderNumber: string;
  confirmationCode: string | null;
  status: string;
  createdAt: string;
  paymentMethod: string | null;
  paymentStatus: string | null;
  deliveryName: string;
  deliveryPhone: string;
  deliveryAddress: string | null;
  deliveryArea: string;
  deliveryDistrict: string;
  deliveryState: string | null;
  deliveryPinCode: string;
  subtotal: number | string;
  discountTotal: number | string;
  taxTotal: number | string;
  deliveryFee: number | string;
  total: number | string;
  lines: { name: string; quantity: number; unitPrice: number | string; total: number | string }[];
};

const W = 595.28;
const H = 841.89;
const L = 42;
const R = W - 42;
const GREEN: [number, number, number] = [8, 91, 59];
const INK: [number, number, number] = [33, 52, 44];
const MUTED: [number, number, number] = [103, 122, 111];

function safe(value: unknown): string {
  return String(value ?? "—").normalize("NFKD").replace(/[^\x20-\x7E]/g, " ").replace(/\s+/g, " ").trim() || "—";
}
function esc(value: unknown): string { return safe(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)"); }
function rupees(value: number | string): string {
  const amount = Number(value);
  return "INR " + (Number.isFinite(amount) ? amount : 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function pdfColor(color: [number, number, number], stroke = false): string {
  return color.map((channel) => (channel / 255).toFixed(3)).join(" ") + (stroke ? " RG" : " rg");
}

export function downloadOrderReceiptPdf(order: OrderReceiptData): void {
  const pages: string[][] = [];
  let stream: string[] = [];
  let y = 0;
  const text = (value: unknown, x: number, top: number, size = 9, bold = false, color = INK) => {
    stream.push(pdfColor(color as [number, number, number]) + " BT /" + (bold ? "F2" : "F1") + " " + size + " Tf 1 0 0 1 " + x.toFixed(2) + " " + (H - top).toFixed(2) + " Tm (" + esc(value) + ") Tj ET");
  };
  const rect = (x: number, top: number, width: number, height: number, fill: [number, number, number]) => {
    stream.push(pdfColor(fill) + " " + x.toFixed(2) + " " + (H - top - height).toFixed(2) + " " + width.toFixed(2) + " " + height.toFixed(2) + " re f");
  };
  const rule = (top: number) => stream.push(pdfColor([222, 232, 225], true) + " 0.7 w " + L + " " + (H - top).toFixed(2) + " m " + R + " " + (H - top).toFixed(2) + " l S");
  const startPage = (continued: boolean) => {
    stream = [];
    pages.push(stream);
    rect(0, 0, W, 82, GREEN);
    text("AGRI-ONE", L, 32, 18, true, [255, 255, 255]);
    text(continued ? "ORDER RECEIPT · CONTINUED" : "ORDER RECEIPT", L, 57, 10, true, [220, 239, 229]);
    text(order.orderNumber, R - 170, 34, 11, true, [255, 255, 255]);
    text("Generated " + new Date().toLocaleDateString("en-IN"), R - 170, 56, 8, false, [220, 239, 229]);
    y = 105;
  };
  const ensureSpace = (height: number) => { if (y + height > H - 48) startPage(true); };
  const field = (label: string, value: string, x: number, top: number, max = 42) => {
    text(label.toUpperCase(), x, top, 7, true, MUTED);
    text(safe(value).slice(0, max), x, top + 17, 9, true, INK);
  };

  startPage(false);
  rect(L, y, R - L, 68, [242, 248, 244]);
  field("Order number", order.orderNumber, L + 14, y + 17, 36);
  field("App code", order.confirmationCode ?? "—", L + 190, y + 17, 18);
  field("Order status", order.status.replaceAll("_", " "), L + 350, y + 17, 24);
  y += 88;
  text("DELIVERY ADDRESS", L, y, 11, true, GREEN);
  y += 15;
  const addressLines = [order.deliveryName, order.deliveryPhone, order.deliveryAddress, [order.deliveryArea, order.deliveryDistrict, order.deliveryState, order.deliveryPinCode].filter(Boolean).join(", ")].filter((value): value is string => Boolean(value?.trim()));
  const addressText = addressLines.map(safe).join(" · ");
  rect(L, y, R - L, 53, [248, 250, 248]);
  text(addressText.slice(0, 150), L + 12, y + 19, 8, false, INK);
  if (addressText.length > 150) text(addressText.slice(150, 300), L + 12, y + 36, 8, false, INK);
  y += 73;
  text("ITEMS", L, y, 11, true, GREEN);
  y += 12;
  rect(L, y, R - L, 23, GREEN);
  text("PRODUCT", L + 9, y + 15, 8, true, [255, 255, 255]);
  text("QTY", 372, y + 15, 8, true, [255, 255, 255]);
  text("UNIT PRICE", 418, y + 15, 8, true, [255, 255, 255]);
  text("AMOUNT", 500, y + 15, 8, true, [255, 255, 255]);
  y += 23;
  order.lines.forEach((line, index) => {
    ensureSpace(28);
    if (index % 2 === 0) rect(L, y, R - L, 25, [247, 250, 247]);
    text(safe(line.name).slice(0, 56), L + 9, y + 16, 8, false, INK);
    text(String(line.quantity), 376, y + 16, 8, false, INK);
    text(rupees(line.unitPrice), 418, y + 16, 8, false, INK);
    text(rupees(line.total), 500, y + 16, 8, true, INK);
    y += 25;
  });
  y += 14;
  const summaryRows: [string, number | string][] = [
    ["Subtotal", order.subtotal],
    ["Discount", -Number(order.discountTotal)],
    ["GST", order.taxTotal],
    ["Delivery", order.deliveryFee],
  ];
  summaryRows.forEach(([label, value]) => {
    ensureSpace(20);
    text(label, 365, y + 12, 9, false, MUTED);
    text(rupees(value), 500, y + 12, 9, true, INK);
    y += 20;
  });
  ensureSpace(43);
  rule(y + 2);
  rect(350, y + 10, R - 350, 34, [232, 245, 235]);
  text("ORDER TOTAL", 362, y + 31, 9, true, GREEN);
  text(rupees(order.total), 475, y + 31, 11, true, GREEN);
  y += 58;
  text("Payment: " + (order.paymentMethod ?? "Cash on Delivery") + " · " + (order.paymentStatus ?? "Pending"), L, y, 8, false, MUTED);
  text("Order date: " + new Date(order.createdAt).toLocaleString("en-IN"), L, y + 16, 8, false, MUTED);
  pages.forEach((page, index) => text("Agri-One order receipt  ·  Page " + (index + 1) + " of " + pages.length, L, H - 22, 7, false, MUTED));

  const objects: string[] = ["<< /Type /Catalog /Pages 2 0 R >>", "", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"];
  const pageRefs: string[] = [];
  pages.forEach((page) => {
    const pageId = objects.length + 1;
    const contentId = pageId + 1;
    const content = page.join("\n");
    pageRefs.push(pageId + " 0 R");
    objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + W + " " + H + "] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents " + contentId + " 0 R >>");
    objects.push("<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream");
  });
  objects[1] = "<< /Type /Pages /Kids [" + pageRefs.join(" ") + "] /Count " + pages.length + " >>";
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(pdf.length); pdf += (index + 1) + " 0 obj\n" + object + "\nendobj\n"; });
  const xref = pdf.length;
  pdf += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  offsets.slice(1).forEach((offset) => { pdf += String(offset).padStart(10, "0") + " 00000 n \n"; });
  pdf += "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF";
  const url = URL.createObjectURL(new Blob([new TextEncoder().encode(pdf)], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "agri-one-order-" + safe(order.orderNumber).replace(/[^A-Za-z0-9-]/g, "-") + ".pdf";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}