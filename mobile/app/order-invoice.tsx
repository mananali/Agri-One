import { AgriText as Text } from "../components/AgriText";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { AgriOneLogo } from "../components/AgriOneLogo";
import { Button, EmptyState, Panel } from "../components/Controls";
import { apiRequest, money } from "../src/api";
import { useAppStore } from "../src/store";
import { colors } from "../src/theme";

type InvoiceLine = {
  id: string; productName: string; hsnCode: string; quantity: number; unitPrice: number | string;
  taxableAmount: number | string; discountAmount: number | string; gstRate: number | string;
  gstAmount: number | string; cgstAmount: number | string; sgstAmount: number | string; igstAmount: number | string;
  taxInclusive: boolean; totalAmount: number | string;
};
type InvoiceData = {
  invoiceNumber: string; issuedAt: string; isTaxInvoice: boolean;
  seller: { businessName: string; gstin: string; address: string; contactNumber: string; state: string };
  buyer: { retailerName: string; shopName: string; gstin: string; billingAddress: string; deliveryAddress: string };
  orderNumber: string; orderDate: string; paymentMethod: string; paymentStatus: string;
  placeOfSupplyState: string; taxType: string; lines: InvoiceLine[];
  totals: { subtotal: number | string; taxableAmount: number | string; discountTotal: number | string; cgst: number | string; sgst: number | string; igst: number | string; unclassifiedTax: number | string; taxTotal: number | string; grandTotal: number | string; amountPayable: number | string };
};

const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><g fill="#087443"><path d="M487 548C323 540 236 424 247 269c145 2 259 88 281 227 5 31-11 53-41 52Z"/><path d="M532 472c24-143 138-223 281-214-8 152-95 263-257 279-28 3-40-22-24-65Z"/></g><path d="M511 793c10-145 8-252-1-363" fill="none" stroke="#087443" stroke-linecap="round" stroke-width="42"/></svg>`;

function escapeHtml(value: unknown) {
  const replacements: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value ?? "").replace(/[&<>"']/g, character => replacements[character]);
}

function formatInvoiceDate(value: string) {
  return new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function invoiceHtml(invoice: InvoiceData) {
  const itemRows = invoice.lines.map((line, index) => {
    const taxSplit = Number(line.cgstAmount) + Number(line.sgstAmount) > 0
      ? `CGST ${money(line.cgstAmount)} + SGST ${money(line.sgstAmount)}`
      : Number(line.igstAmount) > 0 ? `IGST ${money(line.igstAmount)}` : money(line.gstAmount);
    return `<tr><td>${index + 1}</td><td><b>${escapeHtml(line.productName)}</b><small>${line.taxInclusive ? "Price includes GST" : "Price before GST"}</small></td><td>${escapeHtml(line.hsnCode || "—")}</td><td class="num">${line.quantity}</td><td class="num">${escapeHtml(money(line.unitPrice))}</td><td class="num">${escapeHtml(money(line.taxableAmount))}</td><td class="num">${escapeHtml(`${line.gstRate}%`)}</td><td class="num">${escapeHtml(money(line.gstAmount))}<small>${escapeHtml(taxSplit)}</small></td><td class="num">${escapeHtml(money(line.totalAmount))}</td></tr>`;
  }).join("");
  const buyer = invoice.buyer;
  const totals = invoice.totals;
  return `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${escapeHtml(invoice.invoiceNumber)}</title><style>
@page{size:A4 portrait;margin:10mm}*{box-sizing:border-box}body{margin:0;color:#202923;font:9px Arial,Helvetica,sans-serif;background:#fff}.page{width:100%;margin:auto}.brand{display:flex;align-items:center;gap:10px;border-bottom:2px solid #138044;padding:0 0 8px}.logo{width:42px;height:42px}.brandname{font-size:23px;font-weight:800;color:#087443}.brandname span{color:#e77b22}.tag{margin-left:auto;background:#eaf7ef;color:#087443;border-radius:14px;padding:6px 12px;font-size:11px;font-weight:700}.title{display:flex;justify-content:center;margin:9px 0 12px}.title span{background:#087443;color:#fff;padding:6px 34px;border-radius:20px;font-size:15px;font-weight:800;letter-spacing:.4px}.parties{display:grid;grid-template-columns:1fr 1fr;gap:9px}.party{border:1px solid #aed7bb;border-radius:8px;overflow:hidden}.party h2{margin:0;background:#087443;color:#fff;padding:7px 10px;font-size:10px}.partybody{padding:8px 10px;line-height:1.55;min-height:70px}.partybody b{color:#17251c}.meta{display:grid;grid-template-columns:repeat(4,1fr);margin-top:9px;padding:9px 4px;background:#eff9f2;border-radius:7px}.meta div{text-align:center;padding:0 4px;border-right:1px solid #b9ddc3}.meta div:last-child{border:0}.label{display:block;color:#66746b;font-size:7px;text-transform:uppercase;letter-spacing:.35px;margin-bottom:4px}.payment{display:flex;justify-content:space-between;padding:7px 2px;border-bottom:1px solid #c8dfce;font-size:8px}.tablewrap{margin-top:9px}table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:7.3px}th{background:#087443;color:#fff;padding:6px 3px;text-align:left}td{border:1px solid #d3ded6;padding:5px 3px;vertical-align:top;overflow-wrap:anywhere}td small{display:block;color:#647169;font-size:6.5px;margin-top:3px}.num{text-align:right}th:nth-child(1){width:4%}th:nth-child(2){width:20%}th:nth-child(3){width:9%}th:nth-child(4){width:6%}th:nth-child(5){width:10%}th:nth-child(6){width:12%}th:nth-child(7){width:7%}th:nth-child(8){width:18%}th:nth-child(9){width:14%}.bottom{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:10px}.seal{align-self:center;text-align:center;color:#087443;font-size:12px;font-weight:800;border:2px solid #138044;border-radius:50%;width:105px;height:105px;display:flex;align-items:center;justify-content:center;justify-self:center;transform:rotate(-9deg)}.summary{border:1px solid #d4ded6;border-radius:7px;overflow:hidden}.sumrow{display:flex;justify-content:space-between;padding:5px 8px;border-bottom:1px solid #dce4df;font-size:8px}.sumrow:last-child{border:0}.grand{background:#eaf7ef;color:#075a35;font-weight:800;font-size:10px}.payable{font-weight:800;font-size:10px}.terms{margin-top:9px;padding:8px 10px;background:#eff9f2;border:1px solid #d1e8d7;border-radius:7px;line-height:1.5}.terms b{display:block;margin-bottom:3px}.thanks{text-align:center;color:#087443;font-weight:700;font-size:13px;font-style:italic;margin:10px 0 5px}.foot{text-align:center;border-top:1px solid #e0e9e2;padding-top:6px;color:#68766d;font-size:7px}.orange{color:#e77b22} .warning{color:#9c5c14;font-size:7px;margin-top:5px}.totalBanner{display:flex;align-items:center;justify-content:space-between;margin-top:8px;padding:10px 12px;background:#087443;border-radius:8px;color:#fff}.totalBanner span{font-size:10px;font-weight:700}.totalBanner b{font-size:19px}.bottom{display:block;margin-top:8px;break-inside:avoid;page-break-inside:avoid}.summary{width:58%;margin-left:auto}.grand{font-size:11px}.payable{background:#087443;color:#fff;font-size:13px;padding:8px}
</style></head><body><main class="page"><header class="brand"><div class="logo">${logoSvg}</div><div class="brandname">Agri<span>-</span>One</div><div class="tag">${invoice.isTaxInvoice ? "GST TAX INVOICE" : "INVOICE"}</div></header><div class="title"><span>${invoice.isTaxInvoice ? "TAX INVOICE" : "ORDER INVOICE"}</span></div><section class="party"><h2>Buyer Details</h2><div class="partybody"><b>Retailer:</b> ${escapeHtml(buyer.retailerName)}<br/><b>Shop:</b> ${escapeHtml(buyer.shopName)}<br/><b>GSTIN:</b> ${escapeHtml(buyer.gstin || "Not provided")}<br/><b>Billing:</b> ${escapeHtml(buyer.billingAddress || "-")}<br/><b>Delivery:</b> ${escapeHtml(buyer.deliveryAddress || "-")}</div></section><section class="meta"><div><span class="label">Invoice Number</span><b>${escapeHtml(invoice.invoiceNumber)}</b></div><div><span class="label">Invoice Date</span><b>${escapeHtml(formatInvoiceDate(invoice.issuedAt))}</b></div><div><span class="label">Order ID</span><b>${escapeHtml(invoice.orderNumber)}</b></div><div><span class="label">Order Date</span><b>${escapeHtml(formatInvoiceDate(invoice.orderDate))}</b></div></section><div class="payment"><span>Payment Method: <b>${escapeHtml(invoice.paymentMethod)}</b></span><span>Payment Status: <b>${escapeHtml(invoice.paymentStatus)}</b></span><span>Place of Supply: <b>${escapeHtml(invoice.placeOfSupplyState || "—")}</b></span></div><div class="totalBanner"><span>ORDER TOTAL</span><b>${escapeHtml(money(totals.grandTotal))}</b></div><section class="tablewrap"><table><thead><tr><th>#</th><th>Product Name</th><th>HSN Code</th><th>Qty</th><th>Unit Price</th><th>Taxable Amount</th><th>GST Rate</th><th>GST Amount</th><th>Total Amount</th></tr></thead><tbody>${itemRows}</tbody></table></section><section class="bottom"><div class="summary"><div class="sumrow"><span>Subtotal</span><b>${escapeHtml(money(totals.subtotal))}</b></div>${Number(totals.discountTotal) > 0 ? `<div class="sumrow"><span>Discount</span><b>−${escapeHtml(money(totals.discountTotal))}</b></div>` : ""}<div class="sumrow"><span>Total Taxable Amount</span><b>${escapeHtml(money(totals.taxableAmount))}</b></div><div class="sumrow"><span>CGST</span><b>${escapeHtml(money(totals.cgst))}</b></div><div class="sumrow"><span>SGST</span><b>${escapeHtml(money(totals.sgst))}</b></div><div class="sumrow"><span>IGST</span><b>${escapeHtml(money(totals.igst))}</b></div>${Number(totals.unclassifiedTax) > 0 ? `<div class="sumrow"><span>GST (state classification not configured)</span><b>${escapeHtml(money(totals.unclassifiedTax))}</b></div>` : ""}<div class="sumrow grand"><span>Grand Total</span><b>${escapeHtml(money(totals.grandTotal))}</b></div><div class="sumrow payable"><span>Amount Payable</span><b>${escapeHtml(money(totals.amountPayable))}</b></div></div></section>${invoice.isTaxInvoice ? "" : `<p class="warning">Product HSN or state tax setup is incomplete. This document is issued as a standard invoice.</p>`}<section class="terms"><b>Terms &amp; Conditions</b>Goods supplied as per the confirmed order. This computer-generated document reflects the saved order and tax configuration.</section><div class="thanks">Thank you for shopping with Agri-One!</div><footer class="foot">Agri-One</footer></main></body></html>`;
}

export default function OrderInvoiceScreen() {
  const { orderNumber = "", download = "" } = useLocalSearchParams<{ orderNumber: string; download?: string }>();
  const { token } = useAppStore();
  const [invoice, setInvoice] = useState<InvoiceData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const autoDownloadStarted = useRef(false);

  async function downloadPdf(value: InvoiceData) {
    setDownloading(true); setError("");
    try {
      const html = invoiceHtml(value);
      if (Platform.OS === "web") {
        await Print.printAsync({ html });
      } else {
        const file = await Print.printToFileAsync({ html, width: 595, height: 842, margins: { top: 24, bottom: 24, left: 24, right: 24 } });
        await Sharing.shareAsync(file.uri, { mimeType: "application/pdf", dialogTitle: `Invoice ${value.invoiceNumber}` });
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create the invoice PDF."); }
    finally { setDownloading(false); }
  }

  useEffect(() => {
    let active = true;
    if (!token) { setError("Sign in to view this invoice."); setLoading(false); return; }
    apiRequest<InvoiceData>(`/orders/${encodeURIComponent(orderNumber)}/invoice`, token).then(value => { if (active) setInvoice(value); }).catch(cause => { if (active) setError(cause instanceof Error ? cause.message : "Could not load invoice."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [orderNumber, token]);

  useEffect(() => {
    if (invoice && download === "1" && !autoDownloadStarted.current) {
      autoDownloadStarted.current = true;
      void downloadPdf(invoice);
    }
  }, [invoice, download]);

  if (loading) return <SafeAreaView style={styles.safe}><ActivityIndicator color={colors.green} style={{ marginTop: 45 }}/></SafeAreaView>;
  if (!invoice) return <SafeAreaView style={styles.safe} edges={["top"]}><EmptyState title="Invoice unavailable" detail={error} action={<Button title="Back to orders" onPress={() => router.back()}/>}/></SafeAreaView>;
  return <SafeAreaView style={styles.safe} edges={["top"]}>
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable onPress={() => router.back()} style={styles.back}><Text style={styles.backText}>‹  My Orders</Text></Pressable>
      <Panel style={styles.invoice}>
        <View style={styles.brandRow}><AgriOneLogo size={54}/><View style={styles.brandCopy}><Text style={styles.brandName}>Agri-One</Text><Text style={styles.brandSub}>Agriculture Wholesale Marketplace</Text></View></View>
        <Text style={styles.title}>{invoice.isTaxInvoice ? "TAX INVOICE" : "ORDER INVOICE"}</Text>
        {!invoice.isTaxInvoice && <Text style={styles.notTax}>Product HSN or state tax setup is incomplete. This document is issued as a standard invoice.</Text>}
        <View style={styles.partyBlock}><Text style={styles.sectionTitle}>Buyer Details</Text><Text style={styles.value}>{invoice.buyer.retailerName}</Text><Text style={styles.detail}>Shop: {invoice.buyer.shopName}</Text><Text style={styles.detail}>GSTIN: {invoice.buyer.gstin || "Not provided"}</Text><Text style={styles.detail}>Billing: {invoice.buyer.billingAddress || "—"}</Text><Text style={styles.detail}>Delivery: {invoice.buyer.deliveryAddress || "—"}</Text></View>
        <View style={styles.metaGrid}><Meta label="Invoice number" value={invoice.invoiceNumber}/><Meta label="Invoice date" value={formatInvoiceDate(invoice.issuedAt)}/><Meta label="Order ID" value={invoice.orderNumber}/><Meta label="Order date" value={formatInvoiceDate(invoice.orderDate)}/></View>
        <View style={styles.paymentRow}><Text style={styles.detail}>Payment: {invoice.paymentMethod}</Text><Text style={styles.detail}>Status: {invoice.paymentStatus}</Text></View>
        <View style={styles.totalBanner}><Text style={styles.totalLabel}>ORDER TOTAL</Text><Text style={styles.totalValue}>{money(invoice.totals.grandTotal)}</Text></View>
        <Text style={styles.sectionTitle}>Product Details</Text>
        {invoice.lines.map(line => <View key={line.id} style={styles.lineCard}><View style={styles.lineHead}><Text style={styles.value}>{line.productName}</Text><Text style={styles.value}>{money(line.totalAmount)}</Text></View><Text style={styles.detail}>HSN {line.hsnCode || "—"} · Qty {line.quantity} · {money(line.unitPrice)} each</Text><Text style={styles.detail}>Taxable {money(line.taxableAmount)} · GST {line.gstRate}% · GST amount {money(line.gstAmount)}</Text><Text style={styles.detail}>CGST {money(line.cgstAmount)} · SGST {money(line.sgstAmount)} · IGST {money(line.igstAmount)}</Text></View>)}
        <View style={styles.summary}><Amount label="Subtotal" value={invoice.totals.subtotal}/>{Number(invoice.totals.discountTotal) > 0 && <Amount label="Discount" value={`−${money(invoice.totals.discountTotal)}`}/>}<Amount label="Total Taxable Amount" value={invoice.totals.taxableAmount}/><Amount label="CGST" value={invoice.totals.cgst}/><Amount label="SGST" value={invoice.totals.sgst}/><Amount label="IGST" value={invoice.totals.igst}/>{Number(invoice.totals.unclassifiedTax) > 0 && <Amount label="Unclassified GST" value={invoice.totals.unclassifiedTax}/>}<Amount label="Grand Total" value={invoice.totals.grandTotal} strong/><Amount label="Amount Payable" value={invoice.totals.amountPayable} strong/></View>
        <Text style={styles.note}>This computer-generated document reflects the order and tax details saved by Agri-One.</Text>
      </Panel>
      {!!error && <Text style={styles.error}>{error}</Text>}
      <Pressable disabled={downloading} style={[styles.downloadButton, downloading && styles.disabled]} onPress={() => void downloadPdf(invoice)}><Text style={styles.downloadText}>{downloading ? "PREPARING PDF…" : Platform.OS === "web" ? "PRINT / SAVE PDF" : "DOWNLOAD INVOICE PDF"}</Text></Pressable>
    </ScrollView>
  </SafeAreaView>;
}

function Meta({ label, value }: { label: string; value: string }) { return <View style={styles.metaCell}><Text style={styles.label}>{label}</Text><Text style={styles.metaValue}>{value}</Text></View>; }
function Amount({ label, value, strong = false }: { label: string; value: number | string; strong?: boolean }) { return <View style={[styles.amountRow, strong && styles.strongRow]}><Text style={[styles.detail, strong && styles.strong]}>{label}</Text><Text style={[styles.value, strong && styles.strong]}>{typeof value === "string" && value.startsWith("−") ? value : money(value)}</Text></View>; }

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FAFCFA" }, content: { padding: 16, paddingBottom: 28 }, back: { alignSelf: "flex-start", paddingVertical: 8, paddingHorizontal: 4 }, backText: { color: colors.green, fontSize: 15, fontWeight: "700" }, invoice: { marginTop: 8, padding: 17, backgroundColor: "#FFFFFF", borderRadius: 16 }, brandRow: { flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 2, borderBottomColor: colors.green, paddingBottom: 10 }, brandCopy: { flex: 1 }, brandName: { color: colors.green, fontSize: 23, fontWeight: "900" }, brandSub: { color: "#626E65", fontSize: 10 }, title: { alignSelf: "center", marginTop: 13, marginBottom: 7, paddingHorizontal: 24, paddingVertical: 7, borderRadius: 20, backgroundColor: colors.green, color: "#FFFFFF", fontSize: 16, fontWeight: "900", letterSpacing: 0.4 }, notTax: { marginBottom: 9, color: "#9C5C14", fontSize: 10, lineHeight: 15 }, partyBlock: { marginTop: 10, padding: 11, borderWidth: 1, borderColor: "#B5DABD", borderRadius: 10 }, sectionTitle: { marginBottom: 5, color: colors.green, fontSize: 14, fontWeight: "900" }, value: { color: "#252B27", fontSize: 12, fontWeight: "800" }, detail: { marginTop: 4, color: "#5D675F", fontSize: 10, lineHeight: 15 }, metaGrid: { marginTop: 11, flexDirection: "row", flexWrap: "wrap", borderRadius: 9, backgroundColor: "#EEF8F0" }, metaCell: { width: "50%", padding: 9, borderBottomWidth: 1, borderRightWidth: 1, borderColor: "#CDE3D1" }, label: { color: "#68756B", fontSize: 9, textTransform: "uppercase" }, metaValue: { marginTop: 4, color: "#252B27", fontSize: 10, fontWeight: "800" }, paymentRow: { marginVertical: 10, paddingVertical: 7, flexDirection: "row", justifyContent: "space-between", gap: 8, borderBottomWidth: 1, borderColor: "#DCE7DE" }, totalBanner: { marginTop: 8, marginBottom: 10, padding: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 12, backgroundColor: colors.green }, totalLabel: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" }, totalValue: { color: "#FFFFFF", fontSize: 22, fontWeight: "900" }, lineCard: { marginTop: 7, padding: 10, borderWidth: 1, borderColor: "#DCEBDD", borderRadius: 8 }, lineHead: { flexDirection: "row", justifyContent: "space-between", gap: 8 }, summary: { marginTop: 12, borderWidth: 1, borderColor: "#D7E2D9", borderRadius: 8, overflow: "hidden" }, amountRow: { minHeight: 32, paddingHorizontal: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderColor: "#DCEBDD" }, strongRow: { minHeight: 38, backgroundColor: "#EAF7EF" }, strong: { color: colors.green, fontWeight: "900" }, note: { marginTop: 14, color: "#869087", fontSize: 9, textAlign: "center" }, downloadButton: { minHeight: 48, marginTop: 13, borderRadius: 12, backgroundColor: "#078C12", alignItems: "center", justifyContent: "center" }, downloadText: { color: "#FFFFFF", fontSize: 13, fontWeight: "900" }, disabled: { opacity: 0.55 }, error: { marginTop: 10, color: colors.red, fontSize: 11 },
});
