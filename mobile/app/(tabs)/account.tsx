import { AgriText as Text } from "../../components/AgriText";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { apiRequest, money, type CertificateApplication, type ComplianceDocument, type DeliveryAddress, type Order, type RetailerShopDetails, type Wallet } from "../../src/api";
import { useAppStore } from "../../src/store";
import { colors } from "../../src/theme";

type RowProps = { icon: string; title: string; value?: string; valueTone?: "green" | "muted"; onPress?: () => void; last?: boolean };
function MenuRow({ icon, title, value, valueTone = "muted", onPress, last = false }: RowProps) {
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.row, !last && styles.rowBorder, pressed && styles.pressed]}>
    <Text style={styles.rowIcon}>{icon}</Text><Text style={styles.rowTitle}>{title}</Text>{!!value && <Text style={[styles.rowValue, valueTone === "green" && styles.rowValueGreen]} numberOfLines={1}>{value}</Text>}<Text style={styles.chevron}>›</Text>
  </Pressable>;
}
function MenuSection({ title, rows }: { title: string; rows: RowProps[] }) {
  return <View style={styles.section}><Text style={styles.sectionTitle}>{title}</Text><View style={styles.menuCard}>{rows.map((row, index) => <MenuRow key={row.title} {...row} last={index === rows.length - 1} />)}</View></View>;
}

export default function AccountScreen() {
  const { token, user, organization, notifications, markNotificationRead, signOut, loadingSession } = useAppStore();
  const [orders, setOrders] = useState<Order[]>([]);
  const [documents, setDocuments] = useState<ComplianceDocument[]>([]);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [addresses, setAddresses] = useState<DeliveryAddress[]>([]);
  const [shopDetails, setShopDetails] = useState<RetailerShopDetails | null>(null);
  const [applications, setApplications] = useState<CertificateApplication[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  const loadAccount = useCallback(async () => {
    if (!token) { setOrders([]); setDocuments([]); setWallet(null); setAddresses([]); setApplications([]); setShopDetails(null); setLoadError(""); return; }
    setLoading(true); setLoadError("");
    try {
      const [orderResult, documentResult, walletResult, addressResult, applicationResult, shopResult] = await Promise.allSettled([
        apiRequest<Order[]>("/orders", token),
        apiRequest<ComplianceDocument[]>("/auth/me/documents", token),
        apiRequest<Wallet>("/auth/me/wallet", token),
        user?.role === "RETAILER" ? apiRequest<DeliveryAddress[]>("/orders/addresses", token) : Promise.resolve([] as DeliveryAddress[]),
        apiRequest<CertificateApplication[]>("/auth/me/certificate-applications", token),
        user?.role === "RETAILER" ? apiRequest<RetailerShopDetails>("/auth/me/shop-details", token) : Promise.resolve(null),
      ]);
      if (orderResult.status === "fulfilled") {
        const result = orderResult.value as unknown as Array<Order & { fulfillmentNumber?: string; customerOrder?: { orderNumber: string } }>;
        setOrders(result.map(order => ({ ...order, orderNumber: order.customerOrder?.orderNumber ?? order.fulfillmentNumber ?? order.orderNumber })));
      }
      if (documentResult.status === "fulfilled") setDocuments(documentResult.value); else setLoadError("Compliance status could not be refreshed.");
      if (walletResult.status === "fulfilled") setWallet(walletResult.value);
      if (addressResult.status === "fulfilled") setAddresses(addressResult.value);
      if (applicationResult.status === "fulfilled") setApplications(applicationResult.value);
      if (shopResult.status === "fulfilled") setShopDetails(shopResult.value);
    } finally { setLoading(false); }
  }, [token, user?.role]);

  useFocusEffect(useCallback(() => { void loadAccount(); }, [loadAccount]));
  const activeOrders = useMemo(() => orders.filter(order => !["DELIVERED", "CANCELLED", "REJECTED"].includes(order.status)), [orders]);
  const initials = user?.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join("") || "AG";
  const profileLocation = [shopDetails?.area || shopDetails?.city, shopDetails?.district, shopDetails?.state].filter(Boolean).join(", ") || "Add your shop location";
  const unreadCount = notifications.filter(item => !item.readAt).length;
  const documentStatus = (matches: RegExp) => {
    const matchingDocuments = documents.filter(item => matches.test(item.documentType.toLowerCase()));
    if (!matchingDocuments.length) return loadError ? "Retry" : "Not submitted";
    if (matchingDocuments.some(item => item.reviewStatus === "APPROVED")) return "Verified";
    if (matchingDocuments.some(item => item.reviewStatus === "NEEDS_CORRECTION" || item.reviewStatus === "REJECTED")) return "Needs correction";
    const document = matchingDocuments[0];
    return document.reviewStatus.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, char => char.toUpperCase());
  };
  const latestApplication = applications[0];
  const applicationLabel = latestApplication?.status === "PENDING" ? "Pending" : latestApplication?.status === "APPROVED" ? "Approved" : latestApplication?.status === "NEEDS_CORRECTION" ? "Update needed" : "Apply";

  const rows: RowProps[][] = [
    [
      { icon: "▭", title: "Money", value: wallet ? `${money(wallet.balance)} · ${wallet.coinBalance} Coins` : loading ? "Loading…" : "Open", valueTone: "green", onPress: () => router.push("/account-money") },
      { icon: "⬡", title: "My Orders", value: loading ? "Loading…" : `${activeOrders.length} Active`, onPress: () => router.push("/(tabs)/orders") },
      { icon: "⌖", title: "Delivery Addresses", value: loading ? "Loading…" : `${addresses.length} saved`, onPress: () => router.push("/account-addresses") },
      { icon: "▤", title: "Ledger & Statement", value: "View", onPress: () => router.push("/account-statement") },
      { icon: "□", title: "My Shop Stock", value: "Manage", valueTone: "green", onPress: () => router.push("/(tabs)/stock") },
      { icon: "%", title: "Dealer Schemes & Rewards", value: wallet ? `${wallet.coinBalance} points` : "View offers", valueTone: "green", onPress: () => router.push("/schemes") },
    ],
    [
      { icon: "⌂", title: "Shop Details", value: "Edit", valueTone: "green", onPress: () => router.push(token ? "/shop-details" : "/login") },
      { icon: "▤", title: "Supporting ID", value: documentStatus(/supporting|aadhaar|aadhar|gst|pan|voter/), valueTone: "green", onPress: () => router.push(token ? "/account-documents" : "/login") },
      { icon: "▤", title: "GSTIN, PAN & Bank Details", value: "Business profile", valueTone: "green", onPress: () => router.push(token ? "/retailer-profile" : "/login") },
      { icon: "⬡", title: "License", value: documentStatus(/licen/), onPress: () => router.push(token ? { pathname: "/account-documents", params: { tab: "license" } } : "/login") },
      { icon: "▤", title: "Apply for Principal Certificate", value: applicationLabel, valueTone: "green", onPress: () => router.push(token ? "/account-certificate" : "/login") },
    ],
    [
      { icon: "ⓘ", title: "Help & Support", value: "Contact", valueTone: "green", onPress: () => router.push("/support") },
      { icon: "⚙", title: "App Settings", onPress: () => router.push("/account-settings") },
    ],
  ];

  const signOutConfirm = () => { setSignOutError(""); setShowSignOutConfirm(true); };
  const confirmSignOut = async () => {
    setSigningOut(true);
    setSignOutError("");
    try {
      await signOut();
      setShowSignOutConfirm(false);
      router.replace("/login");
    } catch (cause) {
      setSignOutError(cause instanceof Error ? cause.message : "Could not sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  };

  if (loadingSession) return <SafeAreaView style={styles.safe}><ActivityIndicator color={colors.green} /></SafeAreaView>;
  return <SafeAreaView style={styles.safe} edges={["top"]}>
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={loading} onRefresh={loadAccount} tintColor={colors.green} />}>
      <View style={styles.topBar}><Text style={styles.pageTitle}>Account</Text><View style={styles.topActions}><Pressable accessibilityRole="button" accessibilityLabel={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`} onPress={() => setShowNotifications(value => !value)} style={styles.topButton}><SymbolView name={{ ios: "bell.fill", android: "notifications", web: "notifications" }} size={23} tintColor="#171717" />{unreadCount > 0 && <View style={styles.notificationDot} />}</Pressable><Pressable accessibilityRole="button" accessibilityLabel="App settings" onPress={() => router.push("/account-settings")} style={styles.topButton}><SymbolView name={{ ios: "gearshape", android: "settings", web: "settings" }} size={24} tintColor="#171717" /></Pressable></View></View>
      {showNotifications && <View style={styles.notificationPanel}>{notifications.filter(item => !item.readAt).slice(0, 4).map(item => <Pressable key={item.id} onPress={() => void markNotificationRead(item.notification.id)} style={styles.notificationItem}><Text style={styles.notificationTitle}>{item.notification.title}</Text><Text style={styles.notificationBody}>{item.notification.body}</Text></Pressable>)}{!unreadCount && <Text style={styles.notificationEmpty}>You’re all caught up.</Text>}</View>}
      <View style={styles.profileCard}>
        <View style={styles.profileIdentityRow}>
          <View style={styles.avatarOuter}><View style={styles.avatar}><Text style={styles.avatarText}>{initials}</Text></View><View style={styles.avatarRing} /></View>
          <View style={styles.profileInfo}>
            <Text numberOfLines={1} style={styles.profileName}>{user?.name ?? "Retailer name"}</Text>
            <Text numberOfLines={1} style={styles.businessName}>{organization?.name ?? "Shop name not added"}</Text>
            <Text numberOfLines={1} style={styles.profileMeta}>⌖  {profileLocation}</Text>
          </View>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Edit profile" onPress={() => router.push(token ? "/account-details" : "/login")} style={({ pressed }) => [styles.editProfileButton, pressed && styles.pressed]}><SymbolView name={{ ios: "pencil", android: "edit", web: "edit" }} size={22} tintColor={colors.green} /></Pressable>
        <View style={styles.profileBadges}><View style={[styles.verificationBadge, organization?.verificationStatus === "APPROVED" ? styles.verifiedBadge : styles.pendingBadge]}><Text style={[styles.verificationText, organization?.verificationStatus === "APPROVED" ? styles.verifiedText : styles.pendingText]}>{organization?.verificationStatus === "APPROVED" ? "✓  KYC Verified" : `•  ${organization?.verificationStatus?.replaceAll("_", " ") ?? "Verification pending"}`}</Text></View><View style={styles.partnerBadge}><Text style={styles.partnerText}>★  Agri-One Partner</Text></View></View>
      </View>
      <Pressable onPress={() => router.push("/(tabs)/business")} style={({ pressed }) => [styles.businessBanner, pressed && styles.pressed]}><View style={styles.bannerIcon}><SymbolView name={{ ios: "person.2.fill", android: "group", web: "group" }} size={27} tintColor="#FFFFFF" /></View><View style={styles.bannerCopy}><Text style={styles.bannerTitle}>Refer a retailer, earn 100 coins</Text><Text style={styles.bannerSubtitle}>Invite other retailers to Agri-One</Text></View><SymbolView name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }} size={22} tintColor="#FFFFFF" /></Pressable>
      <MenuSection title="Shop & Orders" rows={rows[0]} />
      <MenuSection title="Compliance & Documents" rows={rows[1]} />
      <MenuSection title="App & Support" rows={rows[2]} />
      {token && <Pressable onPress={signOutConfirm} style={styles.signOut}><Text style={styles.signOutText}>Sign out</Text></Pressable>}
      <Text style={styles.footer}>Agri-One · Smart Farming Solutions</Text>
    </ScrollView>
    <Modal visible={showSignOutConfirm} transparent animationType="fade" onRequestClose={() => { if (!signingOut) setShowSignOutConfirm(false); }}>
      <View style={styles.signOutOverlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close sign out confirmation" disabled={signingOut} onPress={() => setShowSignOutConfirm(false)} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={styles.signOutDialog}>
          <Text style={styles.signOutTitle}>Sign out of Agri-One?</Text>
          <Text style={styles.signOutDescription}>You can sign in again any time.</Text>
          {!!signOutError && <Text accessibilityRole="alert" style={styles.signOutError}>{signOutError}</Text>}
          <View style={styles.signOutActions}>
            <Pressable accessibilityRole="button" disabled={signingOut} onPress={() => setShowSignOutConfirm(false)} style={({ pressed }) => [styles.signOutCancel, pressed && styles.pressed, signingOut && styles.disabled]}>
              <Text style={styles.signOutCancelText}>Cancel</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={signingOut} onPress={() => void confirmSignOut()} style={({ pressed }) => [styles.signOutConfirmButton, pressed && styles.pressed, signingOut && styles.disabled]}>
              {signingOut ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.signOutConfirmText}>Sign out</Text>}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: 16, paddingBottom: 22 },
  topBar: { minHeight: 76, marginHorizontal: -16, marginBottom: 12, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: colors.white },
  pageTitle: { color: "#111111", fontSize: 30, fontWeight: "900", letterSpacing: -.7 },
  topActions: { flexDirection: "row", gap: 10 },
  topButton: { width: 48, height: 48, borderRadius: 25, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#DCEBDD", backgroundColor: colors.white },
  topIcon: { color: "#171717", fontSize: 24 },
  bellIcon: { color: "#171717", fontSize: 23 },
  notificationDot: { position: "absolute", top: 10, right: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: "#D72B48" },
  notificationPanel: { marginBottom: 12, paddingHorizontal: 15, borderRadius: 14, backgroundColor: colors.white },
  notificationItem: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#DCEBDD" },
  notificationTitle: { color: "#202020", fontSize: 13, fontWeight: "800" },
  notificationBody: { marginTop: 3, color: "#777777", fontSize: 11 },
  notificationEmpty: { paddingVertical: 14, color: "#777777", fontSize: 12 },
  profileCard: { position: "relative", marginTop: 0, padding: 19, paddingTop: 22, paddingBottom: 20, borderWidth: 1, borderColor: colors.line, borderRadius: 20, backgroundColor: colors.white, shadowColor: colors.shadow, shadowOpacity: 0.035, shadowRadius: 7, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  profileIdentityRow: { flexDirection: "row", alignItems: "center" },
  pressed: { opacity: .82 },
  avatarOuter: { width: 82, height: 82, alignItems: "center", justifyContent: "center" },
  avatar: { width: 72, height: 72, borderRadius: 38, alignItems: "center", justifyContent: "center", backgroundColor: colors.greenDark },
  avatarText: { color: colors.white, fontSize: 27, fontWeight: "900" },
  avatarRing: { position: "absolute", width: 82, height: 82, borderWidth: 3, borderColor: "#D4A900", borderRadius: 43 },
  profileInfo: { flex: 1, paddingLeft: 14, paddingRight: 35, minWidth: 0 },
  profileName: { color: "#171717", fontSize: 23, fontWeight: "900", letterSpacing: -.3 },
  businessName: { marginTop: 4, color: "#242424", fontSize: 16, fontWeight: "600" },
  profileMeta: { marginTop: 6, color: "#777777", fontSize: 13 },
  editProfileButton: { position: "absolute", top: 21, right: 20, width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 25, borderWidth: 1, borderColor: "#DCEBDD", backgroundColor: colors.white },
  editGlyph: { color: colors.green, fontSize: 23, fontWeight: "700" },
  profileBadges: { marginTop: 20, flexDirection: "row", flexWrap: "wrap", gap: 8 },
  verificationBadge: { alignSelf: "flex-start", paddingHorizontal: 11, paddingVertical: 7, borderRadius: 18, borderWidth: 1 },
  verifiedBadge: { borderColor: "#B8E2CE", backgroundColor: "#ECF9F2" },
  pendingBadge: { borderColor: "#EAD9A7", backgroundColor: "#FFF9E9" },
  verificationText: { fontSize: 11, fontWeight: "900", textTransform: "capitalize" },
  verifiedText: { color: "#148157" },
  pendingText: { color: "#92742A" },
  partnerBadge: { alignSelf: "flex-start", paddingHorizontal: 11, paddingVertical: 7, borderWidth: 1, borderColor: "#E9D48C", borderRadius: 18, backgroundColor: "#FFF9E8" },
  partnerText: { color: "#9A7712", fontSize: 11, fontWeight: "900" },
  businessBanner: { minHeight: 76, marginTop: 16, paddingHorizontal: 16, paddingVertical: 13, flexDirection: "row", alignItems: "center", borderRadius: 17, backgroundColor: "#00623E" },
  bannerIcon: { width: 48, height: 48, borderRadius: 25, alignItems: "center", justifyContent: "center", backgroundColor: "#137751" },
  bannerIconText: { color: colors.white, fontSize: 24, fontWeight: "900" },
  bannerCopy: { flex: 1, marginLeft: 13 },
  bannerTitle: { color: colors.white, fontSize: 16, fontWeight: "900" },
  bannerSubtitle: { marginTop: 4, color: "#C8E2D4", fontSize: 12 },
  bannerArrow: { color: colors.white, fontSize: 28 },
  section: { marginTop: 22 },
  sectionTitle: { marginBottom: 10, color: "#1E221F", fontSize: 17, fontWeight: "900", letterSpacing: -.2 },
  menuCard: { overflow: "hidden", borderWidth: 1, borderColor: "#E6E8E6", borderRadius: 16, backgroundColor: colors.white },
  row: { minHeight: 57, paddingHorizontal: 15, flexDirection: "row", alignItems: "center" },
  rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#DCEBDD" },
  rowIcon: { width: 28, color: "#1D2620", fontSize: 19, textAlign: "left" },
  rowTitle: { flex: 1, marginLeft: 8, color: "#202521", fontSize: 13, fontWeight: "600" },
  rowValue: { maxWidth: "36%", color: "#79827C", fontSize: 10, fontWeight: "700", textAlign: "right", textTransform: "capitalize" },
  rowValueGreen: { color: colors.green },
  chevron: { marginLeft: 9, color: "#9AA19C", fontSize: 23, lineHeight: 26 },
  signOut: { minHeight: 48, marginTop: 18, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#F0D7D2", borderRadius: 12, backgroundColor: "#FFF9F8" },
  signOutText: { color: "#B4493A", fontSize: 12, fontWeight: "800" },
  signOutOverlay: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "#00000066" },
  signOutDialog: { width: "100%", maxWidth: 360, padding: 22, borderRadius: 18, backgroundColor: colors.white, shadowColor: "#000000", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.18, shadowRadius: 18, elevation: 8 },
  signOutTitle: { color: colors.text, fontSize: 19, fontWeight: "800" },
  signOutDescription: { marginTop: 8, color: colors.muted, fontSize: 14, lineHeight: 21 },
  signOutError: { marginTop: 12, color: "#B42318", fontSize: 13, lineHeight: 19 },
  signOutActions: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 22 },
  signOutCancel: { minWidth: 94, minHeight: 44, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderRadius: 11, backgroundColor: colors.white },
  signOutCancelText: { color: colors.text, fontSize: 14, fontWeight: "700" },
  signOutConfirmButton: { minWidth: 106, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 11, backgroundColor: colors.green },
  signOutConfirmText: { color: colors.white, fontSize: 14, fontWeight: "800" },
  disabled: { opacity: 0.6 },
  footer: { paddingVertical: 18, color: "#9AA29D", fontSize: 9, fontWeight: "700", textAlign: "center" },
});
