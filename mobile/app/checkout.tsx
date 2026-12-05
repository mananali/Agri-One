import { AgriText as Text } from "../components/AgriText";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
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
  const [name, setName] = useState(user?.name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [address, setAddress] = useState("");
  const [area, setArea] = useState("");
  const [district, setDistrict] = useState("");
  const [deliveryState, setDeliveryState] = useState("");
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
        const saved = addressResult.value.find(item => item.isDefault) ?? addressResult.value[0];
        if (saved) {
          hasSavedAddress = true;
          setName(saved.recipientName); setPhone(saved.phone); setAddress(saved.address);
          setArea(saved.area); setDistrict(saved.district); setPinCode(saved.pinCode);
          setEditingAddress(false);
        }
      }
      if (profileResult.status === "fulfilled") setGstin(profileResult.value.gstin ?? "");
      if (shopResult.status === "fulfilled") {
        const shop = shopResult.value;
        setDeliveryState(current => current.trim() || shop.state || "");
      }
      if (!hasSavedAddress && shopResult.status === "fulfilled") {
        const shop = shopResult.value;
        setName(current => current.trim() || shop.shopName || "");
        setPhone(current => current.trim() || user?.phone || organization?.phone || "");
        setAddress(current => current.trim() || [shop.shopNumber, shop.landmark].filter(Boolean).join(", "));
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
      !name.trim() ? "recipient name" : "",
      !/^(\+91)?[6-9]\d{9}$/.test(deliveryPhone.replace(/[\s()-]/g, "")) ? "valid 10-digit phone number" : "",
      address.trim().length < 8 ? "street address (at least 8 characters)" : "",
      !area.trim() ? "area or town" : "",
      !district.trim() ? "district" : "",
      !deliveryState.trim() ? "delivery state" : "",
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
        deliveryName: name.trim(), deliveryPhone, deliveryAddress: address.trim(),
        deliveryArea: area.trim(), deliveryDistrict: district.trim(), deliveryPinCode: pinCode,
        deliveryState: deliveryState.trim(),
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
    return <SafeAreaView style={styles.safe} edges={["top"]}><View style={styles.empty}><Text style={styles.title}>Sign in to checkout</Text><Text style={styles.hint}>Your cart will be ready when you return.</Text><Button title="Sign in" onPress={() => router.replace({ pathname: "/login", params: { next: "checkout" } })}/></View></SafeAreaView>;
  }

  return <SafeAreaView style={styles.safe} edges={["top"]}><KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <Button title="←  Back to cart" variant="plain" onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)/cart")} style={styles.back}/>
      <Text style={styles.eyebrow}>ORDER DETAILS</Text><Text style={styles.title}>Checkout</Text>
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
          <Field label="Recipient name" placeholder="Full name" value={name} onChangeText={setName} autoCapitalize="words" />
          <Field label="Phone number" placeholder="+91 98765 43210" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <Field label="Street address" placeholder="House, street and landmark" value={address} onChangeText={setAddress} multiline />
          <Field label="Area / town" placeholder="Area or town" value={area} onChangeText={setArea} />
          <Field label="Delivery state" placeholder="State" value={deliveryState} onChangeText={setDeliveryState} autoCapitalize="words" />
          <View style={styles.row}><View style={styles.half}><Field label="District" placeholder="District" value={district} onChangeText={setDistrict} autoCapitalize="words" /></View><View style={styles.half}><Field label="PIN code" placeholder="6 digits" value={pinCode} onChangeText={value => setPinCode(value.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" maxLength={6} /></View></View>
        </View> : <Text style={styles.addressValue}>{[address, area, district].filter(Boolean).join(", ")}{pinCode ? ` · ${pinCode}` : ""}</Text>}
        <View style={styles.gstRow}><Text style={styles.gstIcon}>▤</Text><Text style={styles.gstText}>GST: {gstin || "Not added"}</Text>{!gstin && <Pressable onPress={() => router.push("/retailer-profile")}><Text style={styles.addGst}>Add</Text></Pressable>}</View>
      </View>

      <Panel style={styles.payment}><View style={styles.summaryRow}><Text style={styles.summaryLabel}>Payment</Text><Text style={styles.summaryValue}>Cash on Delivery</Text></View><Text style={styles.note}>Pay the order total in cash when your delivery arrives. Online payment is not enabled.</Text></Panel>
      {cart.length === 0 ? <Panel style={styles.emptyCart}><Text style={styles.body}>Your cart is empty.</Text><Button title="Browse products" onPress={() => router.replace("/(tabs)")}/></Panel> : <>
        {organization?.verificationStatus !== "APPROVED" && <Text style={styles.notice}>Business verification is required before checkout.</Text>}
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <View style={styles.orderSpacer}/>
      </>}
    </ScrollView>
    {cart.length > 0 && <View style={styles.checkoutBar}><View style={styles.checkoutSummary}><Text style={styles.checkoutCount}>{cart.reduce((n, line) => n + line.quantity, 0)} items · Save {money(partnerDiscount)}</Text><Text style={styles.checkoutTotal}>{money(subtotal)}</Text></View><Pressable disabled={busy} onPress={placeOrder} style={[styles.checkoutButton, busy && styles.checkoutDisabled]}><Text style={styles.checkoutButtonText}>{busy ? "PLACING ORDER…" : "PLACE ORDER"}</Text></Pressable></View>}
  </KeyboardAvoidingView></SafeAreaView>;
}

function BillRow({ label, value, positive = false }: { label: string; value: string; positive?: boolean }) {
  return <View style={styles.billRow}><Text style={styles.billLabel}>{label}</Text><Text style={[styles.billValue, positive && styles.positive]}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FAFCFA" }, flex: { flex: 1 }, content: { padding: 16, paddingBottom: 18 }, back: { alignSelf: "flex-start", marginLeft: -8, marginBottom: 5 }, eyebrow: { marginTop: 5, color: colors.green, fontSize: 9, fontWeight: "800", letterSpacing: 1.3 }, title: { marginTop: 4, marginBottom: 14, color: colors.dark, fontSize: 27, fontWeight: "900" }, hint: { marginTop: 5, color: colors.muted, fontSize: 12, lineHeight: 18 },
  orderItems: { marginBottom: 13, gap: 9 }, orderItem: { minHeight: 92, padding: 10, flexDirection: "row", alignItems: "center", gap: 11, borderWidth: 1, borderColor: "#DCEBDD", borderRadius: 15, backgroundColor: "#FFFFFF" }, orderImage: { width: 76, height: 72, borderRadius: 10, backgroundColor: "#FAFCFA" }, orderItemInfo: { flex: 1 }, orderItemName: { color: "#202720", fontSize: 13, lineHeight: 18, fontWeight: "800" }, orderItemMeta: { marginTop: 3, color: "#7B827D", fontSize: 10 }, orderItemPrice: { marginTop: 7, color: "#252A26", fontSize: 12, fontWeight: "800" }, orderItemQuantity: { color: colors.green, fontSize: 12, fontWeight: "900" },
  billCard: { overflow: "hidden", marginBottom: 14, borderWidth: 1, borderColor: "#DCEBDD", borderRadius: 17, backgroundColor: "#FFFFFF" }, billTitle: { marginHorizontal: 18, marginTop: 19, marginBottom: 9, color: "#161616", fontSize: 20, fontWeight: "900" }, billRow: { minHeight: 39, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, billLabel: { color: "#6A6A6A", fontSize: 13 }, billValue: { color: "#6A6A6A", fontSize: 13, fontWeight: "600" }, positive: { color: "#148344", fontWeight: "800" }, billDivider: { height: 1, marginHorizontal: 18, marginTop: 10, backgroundColor: "#E8E8E8" }, grandRow: { minHeight: 72, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, grandLabel: { color: "#171717", fontSize: 19, fontWeight: "900" }, grandTotal: { color: "#171717", fontSize: 27, fontWeight: "900" }, profitBand: { minHeight: 48, paddingHorizontal: 18, justifyContent: "center", borderTopWidth: 1, borderColor: "#D6F0E1", backgroundColor: "#EAF9F0" }, profitText: { color: "#138344", fontSize: 14, fontWeight: "800" },
  addressCard: { overflow: "hidden", marginBottom: 13, borderWidth: 1, borderColor: "#DCEBDD", borderRadius: 16, backgroundColor: "#FFFFFF" }, addressHeading: { minHeight: 77, paddingHorizontal: 15, paddingVertical: 13, flexDirection: "row", alignItems: "flex-start", gap: 11 }, pinIcon: { width: 28, paddingTop: 4, color: colors.green, fontSize: 22, fontWeight: "800" }, addressTitleWrap: { flex: 1 }, addressEyebrow: { marginTop: 3, color: "#777777", fontSize: 10, letterSpacing: 1.1, fontWeight: "900" }, organization: { marginTop: 5, color: "#191919", fontSize: 16, fontWeight: "900" }, change: { marginTop: 4, color: colors.green, fontSize: 13, fontWeight: "800" }, addressValue: { paddingHorizontal: 54, paddingBottom: 15, color: "#6D6D6D", fontSize: 13, lineHeight: 20 }, addressForm: { paddingHorizontal: 15, paddingBottom: 16, gap: 13 }, row: { flexDirection: "row", gap: 10 }, half: { flex: 1 }, gstRow: { minHeight: 54, paddingHorizontal: 17, flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: 1, borderColor: "#DCEBDD", backgroundColor: "#FAFCFA" }, gstIcon: { color: colors.green, fontSize: 19, fontWeight: "800" }, gstText: { flex: 1, color: "#292929", fontSize: 14, fontWeight: "800" }, addGst: { color: colors.green, fontSize: 12, fontWeight: "900" },
  payment: { marginBottom: 14, gap: 10 }, summaryRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, summaryLabel: { color: colors.muted, fontSize: 12 }, summaryValue: { color: colors.dark, fontSize: 12, fontWeight: "800" }, note: { color: colors.muted, fontSize: 10, lineHeight: 15 }, notice: { marginTop: 13, color: colors.orange, fontSize: 11, lineHeight: 16 }, error: { marginTop: 13, padding: 11, borderRadius: 9, backgroundColor: "#FFF0ED", color: colors.red, fontSize: 11, lineHeight: 16 }, empty: { flex: 1, padding: 24, justifyContent: "center", gap: 12 }, body: { color: colors.muted, fontSize: 13 }, emptyCart: { gap: 12 }, orderSpacer: { height: 4 },
  checkoutBar: { minHeight: 80, paddingHorizontal: 17, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: 1, borderColor: "#DCEBDD", backgroundColor: "#FFFFFF" }, checkoutSummary: { minWidth: 116 }, checkoutCount: { color: "#707070", fontSize: 9, fontWeight: "800" }, checkoutTotal: { marginTop: 2, color: "#171717", fontSize: 23, fontWeight: "900" }, checkoutButton: { flex: 1, minHeight: 53, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: "#078C12" }, checkoutDisabled: { opacity: 0.65 }, checkoutButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "900" },
});
