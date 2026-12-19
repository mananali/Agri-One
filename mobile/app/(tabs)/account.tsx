import { AgriText as Text } from "../../components/AgriText";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Image, Modal, Platform, Pressable, RefreshControl, ScrollView, Share, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { apiRequest, money, type ComplianceDocument, type DeliveryAddress, type Order, type RetailerBusinessProfile, type RetailerShopDetails, type Wallet } from "../../src/api";
import { useAppStore } from "../../src/store";
import { colors } from "../../src/theme";
import { useProfilePhotoSource } from "../../src/use-profile-photo-source";
import { getCachedValue, setCachedValue } from "../../src/query-cache";

const APP_DOWNLOAD_URL = process.env.EXPO_PUBLIC_APP_DOWNLOAD_URL?.trim();

const menuIcons = {
  money: { ios: "creditcard.fill", android: "account_balance_wallet", web: "account_balance_wallet" },
  orders: { ios: "shippingbox.fill", android: "inventory_2", web: "inventory_2" },
  address: { ios: "mappin.and.ellipse", android: "location_on", web: "location_on" },
  statement: { ios: "doc.text.fill", android: "receipt_long", web: "receipt_long" },
  business: { ios: "building.2.fill", android: "business", web: "business" },
  license: { ios: "checkmark.seal.fill", android: "verified", web: "verified" },
  support: { ios: "questionmark.circle.fill", android: "help_outline", web: "help_outline" },
  settings: { ios: "gearshape.fill", android: "settings", web: "settings" },
} as const;
type RowProps = { icon: keyof typeof menuIcons; title: string; value?: string; valueTone?: "green" | "muted"; onPress?: () => void; last?: boolean; kyc?: boolean };
function MenuRow({ icon, title, value, valueTone = "muted", onPress, last = false, kyc = false }: RowProps) {
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.row, kyc && styles.kycRow, !last && styles.rowBorder, pressed && styles.pressed]}>
    <View style={[styles.rowIconWrap, kyc && styles.kycIconWrap]}><SymbolView name={menuIcons[icon]} size={17} tintColor={colors.greenDark} /></View><Text style={[styles.rowTitle, kyc && styles.kycRowTitle]}>{title}</Text>{!!value && <Text style={[styles.rowValue, kyc && styles.kycRowValue, valueTone === "green" && styles.rowValueGreen]} numberOfLines={1}>{value}</Text>}<SymbolView name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }} size={17} tintColor="#9AA19C" />
  </Pressable>;
}
function MenuSection({ title, rows }: { title: string; rows: RowProps[] }) {
  return <View style={styles.section}><Text style={styles.sectionTitle}>{title}</Text><View style={styles.menuCard}>{rows.map((row, index) => <MenuRow key={row.title} {...row} last={index === rows.length - 1} />)}</View></View>;
}

export default function AccountScreen() {
  const { token, user, organization, notifications, markNotificationRead, signOut, loadingSession } = useAppStore();
  const profilePhotoSource = useProfilePhotoSource(user?.profilePhotoUrl, token);
  const [orders, setOrders] = useState<Order[]>([]);
  const [documents, setDocuments] = useState<ComplianceDocument[]>([]);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [addresses, setAddresses] = useState<DeliveryAddress[]>([]);
  const [shopDetails, setShopDetails] = useState<RetailerShopDetails | null>(null);
  const [businessProfile, setBusinessProfile] = useState<RetailerBusinessProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  const loadAccount = useCallback(async () => {
    if (!token) { setOrders([]); setDocuments([]); setWallet(null); setAddresses([]); setShopDetails(null); setBusinessProfile(null); setLoadError(""); return; }
    const cacheKey = `account:${user?.id ?? token}`;
    const cached = getCachedValue<{ orders: Order[]; documents: ComplianceDocument[]; wallet: Wallet | null; addresses: DeliveryAddress[]; shopDetails: RetailerShopDetails | null; businessProfile?: RetailerBusinessProfile | null }>(cacheKey);
    if (cached) { setOrders(cached.orders); setDocuments(cached.documents); setWallet(cached.wallet); setAddresses(cached.addresses); setShopDetails(cached.shopDetails); setBusinessProfile(cached.businessProfile ?? null); }
    setLoading(!cached); setLoadError("");
    try {
      const [orderResult, documentResult, walletResult, addressResult, shopResult, businessProfileResult] = await Promise.allSettled([
        apiRequest<Order[]>("/orders", token),
        apiRequest<ComplianceDocument[]>("/auth/me/documents", token),
        apiRequest<Wallet>("/auth/me/wallet", token),
        user?.role === "RETAILER" ? apiRequest<DeliveryAddress[]>("/orders/addresses", token) : Promise.resolve([] as DeliveryAddress[]),
        user?.role === "RETAILER" ? apiRequest<RetailerShopDetails>("/auth/me/shop-details", token) : Promise.resolve(null),
        user?.role === "RETAILER" ? apiRequest<RetailerBusinessProfile>("/auth/me/retailer-profile", token) : Promise.resolve(null),
      ]);
      if (orderResult.status === "fulfilled") {
        const result = orderResult.value as unknown as Array<Order & { fulfillmentNumber?: string; customerOrder?: { orderNumber: string } }>;
        setOrders(result.map(order => ({ ...order, orderNumber: order.customerOrder?.orderNumber ?? order.fulfillmentNumber ?? order.orderNumber })));
      }
      if (documentResult.status === "fulfilled") setDocuments(documentResult.value); else setLoadError("Compliance status could not be refreshed.");
      if (walletResult.status === "fulfilled") setWallet(walletResult.value);
      if (addressResult.status === "fulfilled") setAddresses(addressResult.value);
      if (shopResult.status === "fulfilled") setShopDetails(shopResult.value);
      if (businessProfileResult.status === "fulfilled") setBusinessProfile(businessProfileResult.value);
      setCachedValue(cacheKey, {
        orders: orderResult.status === "fulfilled" ? (orderResult.value as unknown as Array<Order & { fulfillmentNumber?: string; customerOrder?: { orderNumber: string } }>).map(order => ({ ...order, orderNumber: order.customerOrder?.orderNumber ?? order.fulfillmentNumber ?? order.orderNumber })) : cached?.orders ?? [],
        documents: documentResult.status === "fulfilled" ? documentResult.value : cached?.documents ?? [],
        wallet: walletResult.status === "fulfilled" ? walletResult.value : cached?.wallet ?? null,
        addresses: addressResult.status === "fulfilled" ? addressResult.value : cached?.addresses ?? [],
        shopDetails: shopResult.status === "fulfilled" ? shopResult.value : cached?.shopDetails ?? null,
        businessProfile: businessProfileResult.status === "fulfilled" ? businessProfileResult.value : cached?.businessProfile ?? null,
      });
    } catch {
      if (!cached) setLoadError("Account details could not be refreshed.");
    } finally { setLoading(false); }
  }, [token, user?.role]);

  useFocusEffect(useCallback(() => { void loadAccount(); }, [loadAccount]));
  const activeOrders = useMemo(() => orders.filter(order => !["DELIVERED", "CANCELLED", "REJECTED"].includes(order.status)), [orders]);
  const initials = user?.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join("") || "AG";
  const profileLocation = [shopDetails?.area || shopDetails?.city, shopDetails?.district, shopDetails?.state].filter(Boolean).join(", ") || "Add your shop location";
  const unreadCount = notifications.filter(item => !item.readAt).length;
  const hasLicense = Boolean(businessProfile?.businessLicenseNumber) || documents.some(document => document.documentType === "LICENSE" && document.reviewStatus !== "REJECTED");
  const hasKycDetails = hasLicense || Boolean(businessProfile?.gstin);
  const kycDetailsComplete = Boolean(shopDetails?.shopName.trim() && businessProfile?.gstin.trim() && hasLicense);
  const verificationStatus = businessProfile?.verificationStatus ?? shopDetails?.verificationStatus;
  const kycApproved = verificationStatus === "APPROVED" && kycDetailsComplete;
  const kycNeedsUpdate = verificationStatus === "REJECTED" || verificationStatus === "NEEDS_CORRECTION";
  const kycStatus = kycApproved ? "Successful KYC" : kycNeedsUpdate ? "Needs Update" : loading ? "Loading..." : loadError && !hasKycDetails ? "Retry" : "KYC Pending";
  const kycStatusTone = kycApproved ? "green" : "muted";
  const rows: RowProps[][] = [
    [
      { icon: "money", title: "Money", value: wallet ? `${money(wallet.balance)} | ${wallet.coinBalance} Coins` : loading ? "Loading..." : "Open", valueTone: "green", onPress: () => router.push("/account-money") },
      { icon: "orders", title: "My Orders", value: loading ? "Loading..." : `${activeOrders.length} Active`, onPress: () => router.push("/(tabs)/orders") },
      { icon: "address", title: "Delivery Addresses", value: loading ? "Loading..." : `${addresses.length} saved`, onPress: () => router.push("/account-addresses") },
      { icon: "statement", title: "Account Statement", value: "View", onPress: () => router.push("/account-statement") },
    ],
    [
      { icon: "business", title: "Shop, GST & License", value: kycStatus, valueTone: kycStatusTone, kyc: true, onPress: () => router.push(token ? "/retailer-profile" : "/login") },
    ],
    [
      { icon: "support", title: "Help & Support", value: "Contact", valueTone: "green", onPress: () => router.push("/support") },
      { icon: "settings", title: "App Settings", onPress: () => router.push("/account-settings") },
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

  const shareAppDownload = async () => {
    if (!APP_DOWNLOAD_URL) {
      Alert.alert("Download link is not ready", "Add the public Agri-One app download link before sharing it with retailers.");
      return;
    }
    let downloadUrl: URL;
    try {
      downloadUrl = new URL(APP_DOWNLOAD_URL);
      if (downloadUrl.protocol !== "https:") throw new Error("Use a public HTTPS download link.");
    } catch (cause) {
      Alert.alert("Download link is not valid", cause instanceof Error ? cause.message : "Use a public HTTPS download link.");
      return;
    }

    const message = "Join Agri-One. Download the retailer app:";
    try {
      if (Platform.OS === "web") {
        if (typeof navigator !== "undefined" && navigator.share) {
          await navigator.share({ title: "Agri-One Retailer App", text: message, url: downloadUrl.toString() });
        } else if (typeof navigator !== "undefined" && navigator.clipboard) {
          await navigator.clipboard.writeText(`${message} ${downloadUrl.toString()}`);
          Alert.alert("Link copied", "Share the Agri-One download link with a retailer.");
        } else {
          Alert.alert(message, downloadUrl.toString());
        }
        return;
      }
      await Share.share({ title: "Agri-One Retailer App", message: `${message}\n${downloadUrl.toString()}`, url: downloadUrl.toString() });
    } catch (cause) {
      if (!(cause instanceof Error && cause.name === "AbortError")) Alert.alert("Could not share the app link", "Please try again.");
    }
  };

  if (loadingSession) return <SafeAreaView style={styles.safe}><ActivityIndicator color={colors.green} /></SafeAreaView>;
  return <SafeAreaView style={styles.safe} edges={["top"]}>
    <View style={styles.topBar}><Text style={styles.pageTitle}>Account</Text><View style={styles.topActions}><Pressable accessibilityRole="button" accessibilityLabel={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`} onPress={() => setShowNotifications(value => !value)} style={styles.topButton}><SymbolView name={{ ios: "bell.fill", android: "notifications", web: "notifications" }} size={23} tintColor="#171717" />{unreadCount > 0 && <View style={styles.notificationDot} />}</Pressable><Pressable accessibilityRole="button" accessibilityLabel="App settings" onPress={() => router.push("/account-settings")} style={styles.topButton}><SymbolView name={{ ios: "gearshape", android: "settings", web: "settings" }} size={24} tintColor="#171717" /></Pressable></View></View>
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={loading} onRefresh={loadAccount} tintColor={colors.green} />}>
      {showNotifications && <View style={styles.notificationPanel}>{notifications.filter(item => !item.readAt).slice(0, 4).map(item => <Pressable key={item.id} onPress={() => void markNotificationRead(item.notification.id)} style={styles.notificationItem}><Text style={styles.notificationTitle}>{item.notification.title}</Text><Text style={styles.notificationBody}>{item.notification.body}</Text></Pressable>)}{!unreadCount && <Text style={styles.notificationEmpty}>You're all caught up.</Text>}</View>}
      <View style={styles.profileCard}>
        <View style={styles.profileIdentityRow}>
          <View style={styles.avatarOuter}><View style={styles.avatar}>{profilePhotoSource ? <Image source={profilePhotoSource} style={styles.avatarPhoto} resizeMode="cover" /> : <Text style={styles.avatarText}>{initials}</Text>}</View><View style={styles.avatarRing} /></View>
          <View style={styles.profileInfo}>
            <Text numberOfLines={1} style={styles.profileName}>{user?.name ?? "Retailer name"}</Text>
            <Text numberOfLines={1} style={styles.businessName}>{organization?.name ?? "Shop name not added"}</Text>
            <View style={styles.profileMetaRow}><SymbolView name={{ ios: "mappin.and.ellipse", android: "location_on", web: "location_on" }} size={14} tintColor="#526258"/><Text numberOfLines={1} style={styles.profileMeta}>{profileLocation}</Text></View>
          </View>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Edit profile" onPress={() => router.push(token ? "/account-details" : "/login")} style={({ pressed }) => [styles.editProfileButton, pressed && styles.pressed]}><SymbolView name={{ ios: "pencil", android: "edit", web: "edit" }} size={22} tintColor={colors.green} /></Pressable>
        <View style={styles.profileBadges}><View style={[styles.verificationBadge, organization?.verificationStatus === "APPROVED" ? styles.verifiedBadge : styles.pendingBadge]}>{organization?.verificationStatus === "APPROVED" && <SymbolView name={{ ios: "checkmark", android: "check", web: "check" }} size={13} tintColor="#087443"/>}<Text style={[styles.verificationText, organization?.verificationStatus === "APPROVED" ? styles.verifiedText : styles.pendingText]}>{organization?.verificationStatus === "APPROVED" ? "KYC Verified" : organization?.verificationStatus?.replaceAll("_", " ") ?? "Verification pending"}</Text></View><View style={styles.partnerBadge}><SymbolView name={{ ios: "star.fill", android: "star", web: "star" }} size={12} tintColor="#A47A0B"/><Text style={styles.partnerText}>Agri-One Partner</Text></View></View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Share Agri-One app download link" onPress={() => void shareAppDownload()} style={({ pressed }) => [styles.businessBanner, pressed && styles.pressed]}><View style={styles.bannerIcon}><SymbolView name={{ ios: "person.2.fill", android: "group", web: "group" }} size={27} tintColor="#FFFFFF" /></View><View style={styles.bannerCopy}><Text style={styles.bannerTitle}>Refer a retailer, earn 100 coins</Text><Text style={styles.bannerSubtitle}>Share the Agri-One app download link</Text></View><SymbolView name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }} size={22} tintColor="#FFFFFF" /></Pressable>
      <MenuSection title="Shop & Orders" rows={rows[0]} />
      <MenuSection title="Compliance & Documents" rows={rows[1]} />
      <MenuSection title="App & Support" rows={rows[2]} />
      {token && <Pressable accessibilityRole="button" onPress={signOutConfirm} style={({ pressed }) => [styles.signOut, pressed && styles.signOutPressed]}><Text style={styles.signOutText}>Sign out</Text></Pressable>}
      <Text style={styles.footer}>Agri-One | Smart Farming Solutions</Text>
    </ScrollView>
    <Modal visible={showSignOutConfirm} transparent animationType="fade" onRequestClose={() => { if (!signingOut) setShowSignOutConfirm(false); }}>
      <View style={styles.signOutOverlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close sign out confirmation" disabled={signingOut} onPress={() => setShowSignOutConfirm(false)} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={styles.signOutDialog}>
          <Text style={styles.signOutTitle}>Sign out of Agri-One?</Text>
          {!!signOutError && <Text accessibilityRole="alert" style={styles.signOutError}>{signOutError}</Text>}
          <View style={styles.signOutActions}>
            <Pressable accessibilityRole="button" disabled={signingOut} onPress={() => setShowSignOutConfirm(false)} style={({ pressed }) => [styles.signOutCancel, pressed && styles.pressed, signingOut && styles.disabled]}>
              <Text style={styles.signOutCancelText}>Cancel</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={signingOut} onPress={() => void confirmSignOut()} style={({ pressed }) => [styles.signOutConfirmButton, pressed && styles.pressed, signingOut && styles.disabled]}>
              {signingOut ? <ActivityIndicator color="#B9382E" /> : <Text style={styles.signOutConfirmText}>Sign out</Text>}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16, paddingBottom: 22 },
  topBar: { height: 52, flexShrink: 0, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E7ECE8", backgroundColor: colors.white, zIndex: 2, elevation: 3 },
  pageTitle: { color: "#111111", fontSize: 30, fontWeight: "900", letterSpacing: -.7 },
  topActions: { flexDirection: "row", gap: 8 },
  topButton: { width: 38, height: 38, borderRadius: 20, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#DCEBDD", backgroundColor: colors.white },
  topIcon: { color: "#171717", fontSize: 24 },
  bellIcon: { color: "#171717", fontSize: 23 },
  notificationDot: { position: "absolute", top: 10, right: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: "#D72B48" },
  notificationPanel: { marginBottom: 12, paddingHorizontal: 15, borderRadius: 14, backgroundColor: colors.white },
  notificationItem: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#DCEBDD" },
  notificationTitle: { color: "#202020", fontSize: 14, fontWeight: "800" },
  notificationBody: { marginTop: 3, color: "#626D65", fontSize: 12, fontWeight: "600" },
  notificationEmpty: { paddingVertical: 14, color: "#626D65", fontSize: 13, fontWeight: "600" },
  profileCard: { position: "relative", marginTop: 0, padding: 8, paddingTop: 8, paddingBottom: 8, borderWidth: 1, borderColor: colors.line, borderRadius: 14, backgroundColor: colors.white, shadowColor: colors.shadow, shadowOpacity: 0.035, shadowRadius: 7, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  profileIdentityRow: { flexDirection: "row", alignItems: "center" },
  pressed: { opacity: .82 },
  avatarOuter: { width: 50, height: 50, alignItems: "center", justifyContent: "center" },
  avatar: { width: 43, height: 43, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: colors.greenDark },
  avatarText: { color: colors.white, fontSize: 18, fontWeight: "900" },
  avatarPhoto: { width: 43, height: 43, borderRadius: 23 },
  avatarRing: { position: "absolute", width: 50, height: 50, borderWidth: 2, borderColor: "#D4A900", borderRadius: 27 },
  profileInfo: { flex: 1, paddingLeft: 8, paddingRight: 31, minWidth: 0 },
  profileName: { color: "#14291D", fontSize: 18, lineHeight: 23, fontWeight: "900", letterSpacing: -.3 },
  businessName: { marginTop: 1, color: "#263D30", fontSize: 14, lineHeight: 18, fontWeight: "800" },
  profileMetaRow: { minWidth: 0, marginTop: 3, flexDirection: "row", alignItems: "center", gap: 4 },
  profileMeta: { flex: 1, minWidth: 0, color: "#526258", fontSize: 11, lineHeight: 15, fontWeight: "700" },
  editProfileButton: { position: "absolute", top: 7, right: 8, width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: 18, borderWidth: 1, borderColor: "#DCEBDD", backgroundColor: colors.white },
  editGlyph: { color: colors.green, fontSize: 23, fontWeight: "700" },
  profileBadges: { marginTop: 6, flexDirection: "row", flexWrap: "wrap", gap: 5 },
  verificationBadge: { alignSelf: "flex-start", paddingHorizontal: 7, paddingVertical: 3, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 14, borderWidth: 1 },
  verifiedBadge: { borderColor: "#B8E2CE", backgroundColor: "#ECF9F2" },
  pendingBadge: { borderColor: "#EAD9A7", backgroundColor: "#FFF9E9" },
  verificationText: { fontSize: 11, fontWeight: "900", textTransform: "capitalize" },
  verifiedText: { color: "#148157" },
  pendingText: { color: "#92742A" },
  partnerBadge: { alignSelf: "flex-start", paddingHorizontal: 7, paddingVertical: 3, flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderColor: "#E9D48C", borderRadius: 14, backgroundColor: "#FFF9E8" },
  partnerText: { color: "#87670A", fontSize: 11, fontWeight: "900" },
  businessBanner: { minHeight: 62, marginTop: 12, paddingHorizontal: 13, paddingVertical: 9, flexDirection: "row", alignItems: "center", borderRadius: 15, backgroundColor: "#00623E" },
  bannerIcon: { width: 40, height: 40, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#137751" },
  bannerIconText: { color: colors.white, fontSize: 24, fontWeight: "900" },
  bannerCopy: { flex: 1, marginLeft: 10 },
  bannerTitle: { color: colors.white, fontSize: 16, lineHeight: 20, fontWeight: "900" },
  bannerSubtitle: { marginTop: 3, color: "#E0F2E7", fontSize: 12, lineHeight: 16, fontWeight: "700" },
  bannerArrow: { color: colors.white, fontSize: 28 },
  section: { marginTop: 16 },
  sectionTitle: { marginBottom: 8, color: "#1E221F", fontSize: 17, fontWeight: "900", letterSpacing: -.2 },
  menuCard: { overflow: "hidden", borderWidth: 1, borderColor: "#E1E8E2", borderRadius: 14, backgroundColor: colors.white },
  row: { minHeight: 48, paddingHorizontal: 13, paddingVertical: 6, flexDirection: "row", alignItems: "center" },
  kycRow: { minHeight: 56, paddingHorizontal: 16 },
  rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#DCEBDD" },
  rowIconWrap: { width: 28, height: 28, alignItems: "center", justifyContent: "center", borderRadius: 8, backgroundColor: "#EDF6EF" },
  kycIconWrap: { width: 32, height: 32, borderRadius: 9 },
  rowTitle: { flex: 1, marginLeft: 9, color: "#202521", fontSize: 13, lineHeight: 17, fontWeight: "700" },
  kycRowTitle: { marginLeft: 11, fontSize: 14, lineHeight: 19, fontWeight: "800" },
  rowValue: { maxWidth: "36%", color: "#68746C", fontSize: 10, lineHeight: 14, fontWeight: "800", textAlign: "right", textTransform: "capitalize" },
  kycRowValue: { maxWidth: "44%", fontSize: 13, lineHeight: 17, fontWeight: "900", textTransform: "none" },
  rowValueGreen: { color: colors.green, fontWeight: "900" },
  chevron: { marginLeft: 7, color: "#9AA19C", fontSize: 20, lineHeight: 23 },
  signOut: { minHeight: 56, marginTop: 18, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#E58B80", borderRadius: 13, backgroundColor: "#FBD6D1", shadowColor: "#B42318", shadowOpacity: 0.08, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  signOutPressed: { backgroundColor: "#F7C5BE", transform: [{ scale: 0.99 }] },
  signOutText: { color: "#B9382E", fontSize: 15, fontWeight: "900", letterSpacing: 0.2 },
  signOutOverlay: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "#0B171080" },
  signOutDialog: { width: "100%", maxWidth: 360, padding: 24, borderWidth: 1, borderColor: "#E9EEE9", borderRadius: 20, backgroundColor: colors.white, shadowColor: "#14251A", shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.2, shadowRadius: 22, elevation: 10 },
  signOutTitle: { color: colors.text, fontSize: 20, lineHeight: 26, fontWeight: "900", letterSpacing: -0.2 },
  signOutError: { marginTop: 12, color: "#B42318", fontSize: 13, lineHeight: 19 },
  signOutActions: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 24 },
  signOutCancel: { minWidth: 122, minHeight: 56, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#B9D9BE", borderRadius: 14, backgroundColor: "#EAF5EC" },
  signOutCancelText: { color: "#146C3B", fontSize: 15, fontWeight: "900" },
  signOutConfirmButton: { minWidth: 136, minHeight: 56, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#EF8D82", borderRadius: 14, backgroundColor: "#FAD4D1" },
  signOutConfirmText: { color: "#C9352B", fontSize: 15, fontWeight: "900" },
  disabled: { opacity: 0.6 },
  footer: { paddingVertical: 18, color: "#768179", fontSize: 10, fontWeight: "700", textAlign: "center" },
});

