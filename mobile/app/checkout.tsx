import { AgriText as Text } from "../components/AgriText";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Field, Panel } from "../components/Controls";
import { productFallbackImage } from "../components/ProductCard";
import { apiRequest, imageSource, money, type DeliveryAddress, type RetailerBusinessProfile, type RetailerShopDetails } from "../src/api";
import { useAppStore } from "../src/store";
import { colors } from "../src/theme";

type CreatedOrder = {
  orderNumber: string;
  confirmationCode: string;
  total: number | string;
  fulfillments?: Array<{ fulfillmentNumber: string; lines: Array<{ productNameSnapshot: string }> }>;
};

export default function CheckoutScreen() {
  const { token, user, organization, cart, clearCart } = useAppStore();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(user?.name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [area, setArea] = useState("");
  const [district, setDistrict] = useState("");
  const [pinCode, setPinCode] = useState("");
  const [gstin, setGstin] = useState("");
  const [editingAddress, setEditingAddress] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const checkoutInProgress = useRef(false);
  const checkoutAttempt = useRef<{ signature: string; key: string } | null>(null);
  const subtotal = useMemo(() => cart.reduce((sum, line) => sum + line.price * line.quantity, 0), [cart]);
  const itemTotalMrp = useMemo(() => cart.reduce((sum, line) => sum + Math.max(line.price, line.mrp ?? line.price) * line.quantity, 0), [cart]);
  const partnerDiscount = Math.max(0, itemTotalMrp - subtotal);

  useEffect(() => {
    if (!token || user?.role !== "RETAILER") return;
    let active = true;
    void Promise.allSettled([
      apiRequest<DeliveryAddress[]>("/orders/addresses", token),
      apiRequest<RetailerBusinessProfile>("/auth/me/retailer-profile", token),
      apiRequest<RetailerShopDetails>("/auth/me/shop-details", token),
    ]).then(([addressResult, profileResult, shopResult]) => {
      if (!active) return;
      let hasSavedAddress = false;
      if (addressResult.status === "fulfilled") {
        const saved = addressResult.value[0];
        if (saved) {
          hasSavedAddress = true;
          setName(saved.shopName); setPhone(saved.phone);
          setArea(saved.area); setDistrict(saved.district); setPinCode(saved.pinCode);
          setEditingAddress(false);
        }
      }
      if (profileResult.status === "fulfilled") setGstin(profileResult.value.gstin ?? "");
      if (!hasSavedAddress && shopResult.status === "fulfilled") {
        const shop = shopResult.value;
        setName(current => current.trim() || shop.shopName || "");
        setPhone(current => current.trim() || user?.phone || organization?.phone || "");
        setArea(current => current.trim() || shop.area || shop.city || "");
        setDistrict(current => current.trim() || shop.district || "");
        setPinCode(current => current.trim() || shop.pinCode || "");
      }
    });
    return () => { active = false; };
  }, [token, user?.role, user?.phone, organization?.phone]);

  async function placeOrder() {
    if (checkoutInProgress.current) return;
    setError("");
    if (!token) { router.replace({ pathname: "/login", params: { next: "checkout" } }); return; }
    if (user?.role !== "RETAILER") { setError("Checkout is available to retailer accounts only."); return; }
    if (cart.some(line => line.offerId.startsWith("demo-offer-"))) {
      setError("Your cart includes sample listings. Remove them and add products from the live catalogue before placing an order.");
      return;
    }
    if (organization?.verificationStatus !== "APPROVED") {
      setError("Your retailer account must be verified before checkout. You can still save items in your cart.");
      return;
    }
    const phoneDigits = phone.replace(/\D/g, "");
    const deliveryPhone = phoneDigits.length === 10 ? `+91${phoneDigits}` : phoneDigits.length === 12 && phoneDigits.startsWith("91") ? `+${phoneDigits}` : phone.trim();
    const missingFields = [
      name.trim().length < 2 ? "shop name" : "",
      !/^(\+91)?[6-9]\d{9}$/.test(deliveryPhone.replace(/[\s()-]/g, "")) ? "valid 10-digit phone number" : "",
      area.trim().length < 2 ? "village or area" : "",
      district.trim().length < 2 ? "district" : "",
      !/^\d{6}$/.test(pinCode) ? "6-digit PIN code" : "",
    ].filter(Boolean);
    if (missingFields.length) {
      setError(`Please check: ${missingFields.join(", ")}.`);
      return;
    }
    checkoutInProgress.current = true;
    setBusy(true);
    try {
      const payload = {
        items: cart.map(line => ({ offerId: line.offerId, quantity: line.quantity })),
        deliveryName: name.trim(), deliveryPhone,
        deliveryArea: area.trim(), deliveryDistrict: district.trim(), deliveryPinCode: pinCode,
      };
      const signature = JSON.stringify(payload);
      let attempt = checkoutAttempt.current;
      if (!attempt || attempt.signature !== signature) {
        attempt = { signature, key: `mobile-${Date.now()}-${Math.random().toString(36).slice(2)}` };
        checkoutAttempt.current = attempt;
      }
      const order = await apiRequest<CreatedOrder>("/orders/checkout", token, {
        method: "POST",
        headers: { "Idempotency-Key": attempt.key },
        body: JSON.stringify(payload),
      });
      if (typeof order.orderNumber !== "string" || !order.orderNumber.trim() || !/^\d{5}$/.test(order.confirmationCode)) {
        throw new Error("The order was created, but the server did not return its confirmation ID. Please retry to retrieve the same order.");
      }
      checkoutAttempt.current = null;
      clearCart();
      router.replace({ pathname: "/order-success", params: { orderId: order.confirmationCode } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not place your order. Please try again.");
    } finally { checkoutInProgress.current = false; setBusy(false); }
  }

  if (!token) {
    return <SafeAreaView style={styles.safe} edges={["top"]}><View style={styles.empty}><Text style={styles.title}>Sign in to checkout</Text><Text style={styles.hint}>Your cart will be ready when you return.</Text><Button title="Sign in" textStyle={styles.largeButtonText} onPress={() => router.replace({ pathname: "/login", params: { next: "checkout" } })}/></View></SafeAreaView>;
  }

  return <SafeAreaView style={styles.safe} edges={["top"]}><KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <View style={styles.checkoutHeading}><Pressable accessibilityRole="button" accessibilityLabel="Back to cart" onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)/cart")} style={styles.backIcon}><SymbolView name={{ ios: "chevron.left", android: "arrow_back", web: "arrow_back" }} size={25} tintColor={colors.green} /></Pressable><Text style={styles.headerTitle}>ORDER DETAILS</Text></View>
      <View style={styles.orderItems}>{cart.map(line => <View key={line.offerId} style={styles.orderItem}>
        <Image source={imageSource(line.imageUrl) ?? productFallbackImage(line.categorySlug)} style={styles.orderImage} resizeMode="contain"/>
        <View style={styles.orderItemInfo}><Text numberOfLines={2} style={styles.orderItemName}>{line.name}</Text><Text style={styles.orderItemMeta}>{line.brand} · {line.pack}</Text><Text style={styles.orderItemPrice}>{money(line.price)} each</Text></View>
        <Text style={styles.orderItemQuantity}>× {line.quantity}</Text>
      </View>)}</View>
      <View style={styles.billCard}>
        <Text style={styles.billTitle}>Bill Details</Text>
        <BillRow label="Item Total (MRP)" value={money(itemTotalMrp)} />
        <BillRow label="Partner Discount" value={`− ${money(partnerDiscount)}`} positive />
        <BillRow label="Delivery Charges" value="FREE" positive />
        <View style={styles.billDivider}/>
        <View style={styles.grandRow}><Text style={styles.grandLabel}>Grand Total</Text><Text style={styles.grandTotal}>{money(subtotal)}</Text></View>
        {partnerDiscount > 0 && <View style={styles.profitBand}><Text style={styles.profitText}>Your profit on this order: {money(partnerDiscount)}</Text></View>}
      </View>

      <View style={styles.addressCard}>
        <View style={styles.addressHeading}><Text style={styles.pinIcon}>⌖</Text><View style={styles.addressTitleWrap}><Text style={styles.addressEyebrow}>DELIVER TO</Text><Text style={styles.organization}>{organization?.name ?? "Your business"}</Text></View><Pressable accessibilityRole="button" onPress={() => setEditingAddress(value => !value)}><Text style={styles.change}>{editingAddress ? "Done" : "Change"}</Text></Pressable></View>
        {editingAddress ? <View style={styles.addressForm}>
          <Field label="Shop name" labelStyle={styles.largeFieldLabel} inputStyle={styles.largeFieldInput} placeholder="Shop name" value={name} onChangeText={setName} autoCapitalize="words" />
          <Field label="Phone number" labelStyle={styles.largeFieldLabel} inputStyle={styles.largeFieldInput} placeholder="+91 98765 43210" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <Field label="Village / Area" labelStyle={styles.largeFieldLabel} inputStyle={styles.largeFieldInput} placeholder="Village or area" value={area} onChangeText={setArea} />
          <View style={styles.row}><View style={styles.half}><Field label="District" labelStyle={styles.largeFieldLabel} inputStyle={styles.largeFieldInput} placeholder="District" value={district} onChangeText={setDistrict} autoCapitalize="words" /></View><View style={styles.half}><Field label="PIN code" labelStyle={styles.largeFieldLabel} inputStyle={styles.largeFieldInput} placeholder="6 digits" value={pinCode} onChangeText={value => setPinCode(value.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" maxLength={6} /></View></View>
        </View> : <Text style={styles.addressValue}>{[area, district].filter(Boolean).join(", ")}{pinCode ? ` · ${pinCode}` : ""}</Text>}
        <View style={styles.gstRow}><Text style={styles.gstIcon}>▤</Text><Text style={styles.gstText}>GST: {gstin || "Not added"}</Text>{!gstin && <Pressable onPress={() => router.push("/retailer-profile")}><Text style={styles.addGst}>Add</Text></Pressable>}</View>
      </View>

      <Panel style={styles.payment}><View style={styles.summaryRow}><Text style={styles.summaryLabel}>Payment</Text><Text style={styles.summaryValue}>Cash on Delivery</Text></View></Panel>
      {cart.length === 0 ? <Panel style={styles.emptyCart}><Text style={styles.body}>Your cart is empty.</Text><Button title="Browse products" textStyle={styles.largeButtonText} onPress={() => router.replace("/(tabs)")}/></Panel> : <>
        {organization?.verificationStatus !== "APPROVED" && <Text style={styles.notice}>Business verification is required before checkout.</Text>}
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <View style={styles.orderSpacer}/>
      </>}
    </ScrollView>
    {cart.length > 0 && <View style={[styles.checkoutBar, { paddingBottom: Math.max(14, insets.bottom + 12) }]}><View style={styles.checkoutSummary}><Text style={styles.checkoutCount}>{cart.reduce((n, line) => n + line.quantity, 0)} items · Save {money(partnerDiscount)}</Text><Text style={styles.checkoutTotal}>{money(subtotal)}</Text></View><Pressable disabled={busy} onPress={placeOrder} style={[styles.checkoutButton, busy && styles.checkoutDisabled]}><Text style={styles.checkoutButtonText}>{busy ? "PLACING ORDER…" : "PLACE ORDER"}</Text></Pressable></View>}
  </KeyboardAvoidingView></SafeAreaView>;
}

function BillRow({ label, value, positive = false }: { label: string; value: string; positive?: boolean }) {
  return <View style={styles.billRow}><Text style={styles.billLabel}>{label}</Text><Text style={[styles.billValue, positive && styles.positive]}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FAFCFA" }, flex: { flex: 1 }, content: { padding: 16, paddingBottom: 18 }, checkoutHeading: { minHeight: 50, marginBottom: 12, flexDirection: "row", alignItems: "center", gap: 12 }, backIcon: { width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 24, borderWidth: 1, borderColor: colors.line, backgroundColor: "#FFFFFF" }, headerTitle: { color: colors.dark, fontSize: 20, fontWeight: "900", letterSpacing: 0.4 }, title: { marginTop: 4, marginBottom: 14, color: colors.dark, fontSize: 30, fontWeight: "900" }, hint: { marginTop: 5, color: colors.muted, fontSize: 15, lineHeight: 21 },
  orderItems: { marginBottom: 13, gap: 9 }, orderItem: { minHeight: 100, padding: 10, flexDirection: "row", alignItems: "center", gap: 11, borderWidth: 1, borderColor: "#DCEBDD", borderRadius: 15, backgroundColor: "#FFFFFF" }, orderImage: { width: 76, height: 76, borderRadius: 10, backgroundColor: "#FAFCFA" }, orderItemInfo: { flex: 1 }, orderItemName: { color: "#202720", fontSize: 16, lineHeight: 21, fontWeight: "800" }, orderItemMeta: { marginTop: 3, color: "#7B827D", fontSize: 13 }, orderItemPrice: { marginTop: 7, color: "#252A26", fontSize: 17, fontWeight: "800" }, orderItemQuantity: { color: colors.green, fontSize: 18, fontWeight: "900" },
  billCard: { overflow: "hidden", marginBottom: 14, borderWidth: 1, borderColor: "#DCEBDD", borderRadius: 17, backgroundColor: "#FFFFFF" }, billTitle: { marginHorizontal: 18, marginTop: 19, marginBottom: 9, color: "#161616", fontSize: 23, fontWeight: "900" }, billRow: { minHeight: 45, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, billLabel: { color: "#6A6A6A", fontSize: 16 }, billValue: { color: "#6A6A6A", fontSize: 18, fontWeight: "700" }, positive: { color: "#148344", fontWeight: "800" }, billDivider: { height: 1, marginHorizontal: 18, marginTop: 10, backgroundColor: "#E8E8E8" }, grandRow: { minHeight: 78, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, grandLabel: { color: "#171717", fontSize: 22, fontWeight: "900" }, grandTotal: { color: "#171717", fontSize: 33, fontWeight: "900" }, profitBand: { minHeight: 52, paddingHorizontal: 18, justifyContent: "center", borderTopWidth: 1, borderColor: "#D6F0E1", backgroundColor: "#EAF9F0" }, profitText: { color: "#138344", fontSize: 17, fontWeight: "800" },
  addressCard: { overflow: "hidden", marginBottom: 13, borderWidth: 1, borderColor: "#DCEBDD", borderRadius: 16, backgroundColor: "#FFFFFF" }, addressHeading: { minHeight: 82, paddingHorizontal: 15, paddingVertical: 13, flexDirection: "row", alignItems: "flex-start", gap: 11 }, pinIcon: { width: 28, paddingTop: 4, color: colors.green, fontSize: 22, fontWeight: "800" }, addressTitleWrap: { flex: 1 }, addressEyebrow: { marginTop: 3, color: "#777777", fontSize: 13, letterSpacing: 1.1, fontWeight: "900" }, organization: { marginTop: 5, color: "#191919", fontSize: 19, fontWeight: "900" }, change: { marginTop: 4, color: colors.green, fontSize: 16, fontWeight: "800" }, addressValue: { paddingHorizontal: 54, paddingBottom: 15, color: "#6D6D6D", fontSize: 16, lineHeight: 23 }, addressForm: { paddingHorizontal: 15, paddingBottom: 16, gap: 13 }, row: { flexDirection: "row", gap: 10 }, half: { flex: 1 }, gstRow: { minHeight: 56, paddingHorizontal: 17, flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: 1, borderColor: "#DCEBDD", backgroundColor: "#FAFCFA" }, gstIcon: { color: colors.green, fontSize: 19, fontWeight: "800" }, gstText: { flex: 1, color: "#292929", fontSize: 16, fontWeight: "800" }, addGst: { color: colors.green, fontSize: 15, fontWeight: "900" },
  payment: { marginBottom: 14, gap: 10 }, summaryRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, summaryLabel: { color: colors.muted, fontSize: 15 }, summaryValue: { color: colors.dark, fontSize: 15, fontWeight: "800" }, note: { color: colors.muted, fontSize: 13, lineHeight: 19 }, notice: { marginTop: 13, color: colors.orange, fontSize: 14, lineHeight: 19 }, error: { marginTop: 13, padding: 11, borderRadius: 9, backgroundColor: "#FFF0ED", color: colors.red, fontSize: 14, lineHeight: 19 }, empty: { flex: 1, padding: 24, justifyContent: "center", gap: 12 }, body: { color: colors.muted, fontSize: 16 }, emptyCart: { gap: 12 }, orderSpacer: { height: 4 },
  checkoutBar: { minHeight: 84, paddingHorizontal: 17, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: 1, borderColor: "#DCEBDD", backgroundColor: "#FFFFFF" }, checkoutSummary: { width: 145, flexShrink: 1 }, checkoutCount: { color: "#707070", fontSize: 14, lineHeight: 17, fontWeight: "800" }, checkoutTotal: { marginTop: 2, color: "#171717", fontSize: 25, fontWeight: "900" }, checkoutButton: { flex: 1, minHeight: 56, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: "#078C12" }, checkoutDisabled: { opacity: 0.65 }, checkoutButtonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "900" }, largeButtonText: { fontSize: 16 }, largeFieldLabel: { fontSize: 14 }, largeFieldInput: { fontSize: 16 },
});
