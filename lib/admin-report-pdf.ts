type ReportCount = { status: string; _count: { _all: number } };
type ReportData = {
  orders: ReportCount[];
  orderValues: { count: number; revenue: number };
  products: ReportCount[];
  inventory: { offers: number; unitsOnHand: number; lowStockOffers: number };
  users: { role: string; _count: { _all: number } }[];
  paymentTotals: { status: string; _sum: { amount: number | string | null }; _count: { _all: number } }[];
};
type DashboardData = {
  monthlySales: { month: string; total: number; orders: number }[];
  retailerDue: number;
  supplierDue: number;
  cashAndBank: number;
  collections: number;
  expenses: number;
};

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const PAGE_LEFT = 40;
const PAGE_RIGHT = PAGE_WIDTH - 40;
const CONTENT_WIDTH = PAGE_RIGHT - PAGE_LEFT;
const GREEN: [number, number, number] = [8, 91, 59];
const INK: [number, number, number] = [37, 55, 70];
const MUTED: [number, number, number] = [105, 122, 137];

function asciiText(value: unknown): string {
  return String(value ?? "-")
    .replaceAll("₹", "INR ")
    .replaceAll("—", "-")
    .replaceAll("–", "-")
    .replaceAll("·", " / ")
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function escapePdf(value: unknown): string {
  return asciiText(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function money(value: number | string | null | undefined): string {
  const amount = Number(value ?? 0);
  return "INR " + (Number.isFinite(amount) ? amount : 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function wrap(value: unknown, maxCharacters: number): string[] {
  const text = asciiText(value) || "-";
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    if (word.length > maxCharacters) {
      if (line) { lines.push(line); line = ""; }
      for (let index = 0; index < word.length; index += maxCharacters) lines.push(word.slice(index, index + maxCharacters));
    } else if (!line) line = word;
    else if ((line + " " + word).length <= maxCharacters) line += " " + word;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines.length ? lines : ["-"];
}

function color(values: [number, number, number], stroke = false): string {
  return values.map((value) => (value / 255).toFixed(3)).join(" ") + (stroke ? " RG" : " rg");
}

export function downloadAdminReportPdf(reports: ReportData, dashboard: DashboardData | null): void {
  const pages: string[][] = [];
  let stream: string[] = [];
  let y = 0;
  const generated = new Date();
  const dateLabel = generated.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

  const text = (value: unknown, x: number, top: number, size = 10, bold = false, textColor: [number, number, number] = INK) => {
    stream.push(color(textColor) + " BT /" + (bold ? "F2" : "F1") + " " + size + " Tf 1 0 0 1 " + x.toFixed(2) + " " + (PAGE_HEIGHT - top).toFixed(2) + " Tm (" + escapePdf(value) + ") Tj ET");
  };
  const rectangle = (x: number, top: number, width: number, height: number, fill: [number, number, number]) => {
    stream.push(color(fill) + " " + x.toFixed(2) + " " + (PAGE_HEIGHT - top - height).toFixed(2) + " " + width.toFixed(2) + " " + height.toFixed(2) + " re f");
  };
  const rule = (x1: number, top: number, x2: number, width = 0.6, stroke: [number, number, number] = [223, 231, 237]) => {
    stream.push(color(stroke, true) + " " + width + " w " + x1.toFixed(2) + " " + (PAGE_HEIGHT - top).toFixed(2) + " m " + x2.toFixed(2) + " " + (PAGE_HEIGHT - top).toFixed(2) + " l S");
  };
  const startPage = () => {
    stream = [];
    pages.push(stream);
    rectangle(0, 0, PAGE_WIDTH, 76, GREEN);
    text("AGRI-ONE  /  ADMIN REPORT", PAGE_LEFT, 30, 16, true, [255, 255, 255]);
    text("Marketplace performance and operational totals", PAGE_LEFT, 51, 9, false, [220, 239, 229]);
    text("Generated " + dateLabel, PAGE_RIGHT - 165, 51, 8, false, [220, 239, 229]);
    y = 100;
  };
  const ensureSpace = (height: number) => {
    if (y + height > PAGE_HEIGHT - 48) startPage();
  };
  const sectionTitle = (title: string) => {
    ensureSpace(38);
    text(title, PAGE_LEFT, y + 14, 12, true, GREEN);
    rule(PAGE_LEFT, y + 23, PAGE_RIGHT, 1, [211, 225, 218]);
    y += 31;
  };
  const drawTable = (title: string, headers: string[], rows: string[][], widths: number[]) => {
    sectionTitle(title);
    const drawHeader = () => {
      rectangle(PAGE_LEFT, y, CONTENT_WIDTH, 22, GREEN);
      let x = PAGE_LEFT;
      headers.forEach((header, index) => {
        text(header, x + 7, y + 15, 8, true, [255, 255, 255]);
        x += widths[index];
      });
      y += 22;
    };
    drawHeader();
    const safeRows = rows.length ? rows : [["No records to report.", ...headers.slice(1).map(() => "")]];
    safeRows.forEach((row, rowIndex) => {
      const wrapped = row.map((value, index) => wrap(value, Math.max(9, Math.floor((widths[index] - 14) / 5.1))));
      const lineCount = Math.max(1, ...wrapped.map((value) => value.length));
      const rowHeight = Math.max(25, lineCount * 11 + 12);
      if (y + rowHeight > PAGE_HEIGHT - 48) { startPage(); sectionTitle(title + " (continued)"); drawHeader(); }
      if (rowIndex % 2 === 1) rectangle(PAGE_LEFT, y, CONTENT_WIDTH, rowHeight, [246, 249, 250]);
      let x = PAGE_LEFT;
      wrapped.forEach((lines, index) => {
        lines.forEach((value, lineIndex) => text(value, x + 7, y + 15 + lineIndex * 11, 8.5, index === 0, INK));
        x += widths[index];
      });
      rule(PAGE_LEFT, y + rowHeight, PAGE_RIGHT);
      y += rowHeight;
    });
    y += 13;
  };

  startPage();
  sectionTitle("Executive summary");
  const metrics: [string, string][] = [
    ["Delivered sales", money(reports.orderValues.revenue)],
    ["Delivered orders", reports.orderValues.count.toLocaleString("en-IN")],
    ["Retailer due", money(dashboard?.retailerDue ?? 0)],
    ["Supplier due", money(dashboard?.supplierDue ?? 0)],
    ["Cash and bank", money(dashboard?.cashAndBank ?? 0)],
    ["Low stock offers", reports.inventory.lowStockOffers.toLocaleString("en-IN")],
  ];
  const cardGap = 10;
  const cardWidth = (CONTENT_WIDTH - cardGap * 2) / 3;
  metrics.forEach(([label, value], index) => {
    const row = Math.floor(index / 3);
    const column = index % 3;
    const x = PAGE_LEFT + column * (cardWidth + cardGap);
    const top = y + row * 57;
    rectangle(x, top, cardWidth, 48, [241, 247, 243]);
    text(label, x + 10, top + 17, 8, false, MUTED);
    text(value, x + 10, top + 36, 11, true, GREEN);
  });
  y += 125;

  const sales = dashboard?.monthlySales ?? [];
  drawTable("Monthly sales trend", ["Month", "Orders", "Delivered sales"], sales.map((row) => [row.month, row.orders.toLocaleString("en-IN"), money(row.total)]), [210, 100, CONTENT_WIDTH - 310]);
  drawTable("Orders by status", ["Status", "Orders"], reports.orders.map((row) => [row.status.replaceAll("_", " "), row._count._all.toLocaleString("en-IN")]), [CONTENT_WIDTH - 150, 150]);
  drawTable("Products by status", ["Status", "Products"], reports.products.map((row) => [row.status.replaceAll("_", " "), row._count._all.toLocaleString("en-IN")]), [CONTENT_WIDTH - 150, 150]);
  drawTable("Payments by status", ["Status", "Transactions", "Amount"], reports.paymentTotals.map((row) => [row.status.replaceAll("_", " "), row._count._all.toLocaleString("en-IN"), money(row._sum.amount)]), [190, 115, CONTENT_WIDTH - 305]);
  drawTable("Platform users by role", ["Role", "Accounts"], reports.users.map((row) => [row.role.replaceAll("_", " "), row._count._all.toLocaleString("en-IN")]), [CONTENT_WIDTH - 150, 150]);
  drawTable("Inventory summary", ["Measure", "Current total"], [
    ["Offers", reports.inventory.offers.toLocaleString("en-IN")],
    ["Units on hand", reports.inventory.unitsOnHand.toLocaleString("en-IN")],
    ["Low stock offers", reports.inventory.lowStockOffers.toLocaleString("en-IN")],
  ], [CONTENT_WIDTH - 170, 170]);
  drawTable("Cash flow summary", ["Measure", "Current total"], [
    ["Collections recorded", money(dashboard?.collections ?? 0)],
    ["Business expenses", money(dashboard?.expenses ?? 0)],
    ["Cash and bank balance", money(dashboard?.cashAndBank ?? 0)],
  ], [CONTENT_WIDTH - 190, 190]);

  pages.forEach((page, index) => {
    rule(PAGE_LEFT, PAGE_HEIGHT - 35, PAGE_RIGHT);
    text("Agri-One admin  |  Internal business report", PAGE_LEFT, PAGE_HEIGHT - 20, 7, false, MUTED);
    text("Page " + (index + 1) + " of " + pages.length, PAGE_RIGHT - 50, PAGE_HEIGHT - 20, 7, false, MUTED);
  });

  const objects: string[] = ["<< /Type /Catalog /Pages 2 0 R >>", "", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"];
  const pageReferences: string[] = [];
  pages.forEach((page) => {
    const pageId = objects.length + 1;
    const contentId = pageId + 1;
    const content = page.join("\n");
    pageReferences.push(pageId + " 0 R");
    objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + PAGE_WIDTH + " " + PAGE_HEIGHT + "] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents " + contentId + " 0 R >>");
    objects.push("<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream");
  });
  objects[1] = "<< /Type /Pages /Kids [" + pageReferences.join(" ") + "] /Count " + pages.length + " >>";
  let document = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(document.length);
    document += (index + 1) + " 0 obj\n" + object + "\nendobj\n";
  });
  const xrefOffset = document.length;
  document += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  offsets.slice(1).forEach((offset) => { document += String(offset).padStart(10, "0") + " 00000 n \n"; });
  document += "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xrefOffset + "\n%%EOF";

  const blob = new Blob([new TextEncoder().encode(document)], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement("a");
  link.href = url;
  link.download = "agri-one-admin-report-" + generated.toISOString().slice(0, 10) + ".pdf";
  window.document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
