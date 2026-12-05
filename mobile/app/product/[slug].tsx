import { AgriText as Text } from "../../components/AgriText";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, EmptyState } from "../../components/Controls";
import { bestOffer, productImageSource } from "../../components/ProductCard";
import { apiRequest, money, type Product } from "../../src/api";
import { useAppStore } from "../../src/store";
import { colors } from "../../src/theme";

export default function ProductScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { products, loadingCatalog, addToCart, cart, recordRecentlyViewed } = useAppStore();
  const [product, setProduct] = useState<Product | null>(products.find(item => item.slug === slug) ?? null);
  const [loading, setLoading] = useState(!product);
  const [error, setError] = useState("");
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    const cached = products.find(item => item.slug === slug);
    if (cached) { setProduct(cached); setLoading(false); return; }
    let active = true;
    setProduct(null); setLoading(true); setError("");
    apiRequest<Product>(`/catalog/products/${encodeURIComponent(slug)}`).then(result => {
      if (active) setProduct(result);
    }).catch(cause => {
      if (active) setError(cause instanceof Error ? cause.message : "Could not load this product.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [slug, products]);

  const offer = useMemo(() => product ? bestOffer(product) : undefined, [product]);
  useEffect(() => {
    if (product) {
      recordRecentlyViewed(product.id);
      setQuantity(Math.max(1, offer?.minimumOrderQuantity ?? 1));
    }
  }, [product?.id, offer?.minimumOrderQuantity, recordRecentlyViewed]);

  if (loading || (loadingCatalog && !product)) return <SafeAreaView style={styles.safe}><ActivityIndicator style={styles.spinner} color={colors.green}/></SafeAreaView>;
  if (!product) return <SafeAreaView style={styles.safe} edges={["top"]}><EmptyState title="Product unavailable" detail={error || "This product may have been removed from the catalogue."} action={<Button title="Back to shop" onPress={() => router.replace("/(tabs)")}/>} /></SafeAreaView>;

  const available = (offer?.availableStock ?? 0) >= (offer?.minimumOrderQuantity ?? 1);
  const pack = [product.packSize, product.unit].filter(Boolean).join(" ") || "Pack size not listed";
  const unitPrice = Number(offer?.price ?? 0);
  const maxQuantity = offer?.availableStock ?? 0;
  const existingQuantity = cart.find(line => line.offerId === offer?.id)?.quantity ?? 0;
  const orderQuantity = Math.min(quantity, Math.max(0, maxQuantity - existingQuantity));
  const total = unitPrice * orderQuantity;

  return <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.headerIcon}><Text style={styles.backGlyph}>‹</Text></Pressable>
      <Text style={styles.headerTitle}>Product Details</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Share product" onPress={() => void Share.share({ message: `${product.name} — ${money(unitPrice)}` })} style={styles.headerIcon}><Text style={styles.headerGlyph}>↗</Text></Pressable>
    </View>

    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.imageStage}><Image source={productImageSource(product)} style={styles.image} resizeMode="contain"/></View>
      <View style={styles.imageMeta}><View style={styles.imageDots}><View style={styles.dot}/><View style={[styles.dot, styles.activeDot]}/><View style={styles.dot}/></View><Text style={styles.availability}>{available ? `${offer?.availableStock ?? 0} available` : "Out of stock"}</Text></View>

      <View style={styles.titleRow}><View style={styles.titleCopy}><Text style={styles.brand}>{product.brand?.name ?? "Agri-One"}  ·  {pack}</Text><Text style={styles.name}>{product.name}</Text></View><View style={styles.categoryBadge}><Text style={styles.categoryText}>{product.category.name}</Text></View></View>
      {product.description ? <Text style={styles.subtitle}>{product.description}</Text> : null}

      <View style={styles.packPanel}>
        <View style={styles.panelHeading}><Text style={styles.panelLabel}>PACK SIZE</Text><Text style={styles.selectedLabel}>Selected: {pack}</Text></View>
        <View style={styles.packTile}><Image source={productImageSource(product)} style={styles.packImage} resizeMode="contain"/><Text numberOfLines={1} style={styles.packName}>{pack}</Text><Text style={styles.packHint}>Available pack</Text></View>
      </View>

      <View style={styles.priceCards}>
        <View style={[styles.tierCard, styles.retailTier]}><Text style={styles.tierEyebrow}>RETAILER · PER PACK</Text><Text style={styles.tierPrice}>{offer ? money(unitPrice) : "Ask for price"}</Text>{offer?.mrp && Number(offer.mrp) > unitPrice ? <Text style={styles.tierMrp}>MRP {money(offer.mrp)}</Text> : null}<Text style={styles.tierFoot}>Retailer price</Text></View>
        <View style={[styles.tierCard, styles.distributorTier]}><View style={styles.distributorHeading}><Text style={styles.tierEyebrow}>DISTRIBUTOR · PER PACK</Text><Text style={styles.lock}>LOCKED</Text></View><Text style={styles.distributorPrice}>Rate on request</Text><Text style={styles.distributorFoot}>Contact Agri-One for bulk pricing</Text></View>
      </View>

      <View style={styles.packagingRow}><View><Text style={styles.panelLabel}>ORDER QUANTITY</Text><Text style={styles.packagingValue}>{quantity} × {pack}</Text></View><View style={styles.stepper}><Pressable accessibilityRole="button" accessibilityLabel="Decrease quantity" onPress={() => setQuantity(value => Math.max(offer?.minimumOrderQuantity ?? 1, value - 1))} style={styles.stepButton}><Text style={styles.stepGlyph}>−</Text></Pressable><Text style={styles.quantity}>{quantity}</Text><Pressable accessibilityRole="button" accessibilityLabel="Increase quantity" onPress={() => setQuantity(value => Math.min(maxQuantity || value + 1, value + 1))} style={styles.stepButton}><Text style={styles.stepGlyph}>＋</Text></Pressable></View></View>

      <View style={styles.rateTable}>
        <View style={[styles.rateRow, styles.rateHeader]}><Text style={styles.rateHeaderText}>PRICE TIER</Text><Text style={styles.rateHeaderText}>PER PACK</Text><Text style={[styles.rateHeaderText, styles.marginCol]}>STATUS</Text></View>
        <View style={styles.rateRow}><Text style={styles.rateLabel}>Retailer</Text><Text style={styles.rateValue}>{offer ? money(unitPrice) : "—"}</Text><Text style={[styles.rateStatus, styles.rateStatusAvailable]}>Available</Text></View>
        <View style={[styles.rateRow, styles.lastRateRow]}><Text style={[styles.rateLabel, styles.distributorText]}>Distributor</Text><Text style={[styles.rateValue, styles.distributorText]}>On request</Text><Text style={[styles.rateStatus, styles.rateStatusLocked]}>🔒</Text></View>
      </View>

      <View style={styles.detailsCard}><Text style={styles.detailsTitle}>Product details</Text><Text style={styles.description}>{product.description || "Trusted agriculture input for your business."}</Text><DetailRow label="Pack size" value={pack}/><DetailRow label="Category" value={product.category.name}/>{offer?.source ? <DetailRow label="Supply source" value={offer.source === "AGRI_ONE_STOCK" ? "Agri-One wholesale" : "Marketplace seller"}/> : null}{offer?.seller?.name ? <DetailRow label="Sold by" value={offer.seller.name}/> : null}{offer ? <DetailRow label="Minimum order" value={`${offer.minimumOrderQuantity} pack${offer.minimumOrderQuantity === 1 ? "" : "s"}`}/> : null}</View>
    </ScrollView>

    <View style={styles.bottomBar}>
      <View style={styles.cartSummary}><Text style={styles.cartCount}>{existingQuantity ? `${existingQuantity + orderQuantity} in cart` : "Order total"}</Text><Text style={styles.cartTotal}>{money(total)}</Text></View>
      <Pressable disabled={!available || !offer || orderQuantity < 1} onPress={() => { if (offer && orderQuantity > 0) { addToCart(product, offer, orderQuantity); router.push("/(tabs)/cart"); } }} style={({ pressed }) => [styles.cartButton, (!available || !offer || orderQuantity < 1) && styles.cartButtonDisabled, pressed && styles.pressed]}><Text style={styles.cartButtonText}>{orderQuantity < 1 ? "STOCK IN CART" : "ADD TO CART  →"}</Text></Pressable>
    </View>
  </SafeAreaView>;
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return <View style={styles.detailRow}><Text style={styles.detailLabel}>{label}</Text><Text style={styles.detailValue}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FFFFFF" },
  header: { minHeight: 58, paddingHorizontal: 17, flexDirection: "row", alignItems: "center", gap: 13, borderBottomWidth: 1, borderColor: "#EEEEEE", backgroundColor: "#FFFFFF" },
  headerIcon: { width: 41, height: 41, borderRadius: 24, borderWidth: 1, borderColor: "#DCEBDD", alignItems: "center", justifyContent: "center" },
  backGlyph: { color: "#171717", fontSize: 32, lineHeight: 34, marginTop: -3 }, headerGlyph: { color: "#171717", fontSize: 22, fontWeight: "700" },
  headerTitle: { flex: 1, color: "#151515", fontSize: 19, fontWeight: "900", letterSpacing: -0.45 },
  content: { paddingHorizontal: 17, paddingBottom: 22 },
  imageStage: { height: 260, marginHorizontal: -17, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  image: { width: "78%", height: "92%" },
  imageMeta: { minHeight: 30, marginTop: 1, marginBottom: 17, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  imageDots: { flexDirection: "row", alignItems: "center", gap: 7 }, dot: { width: 7, height: 7, borderRadius: 6, backgroundColor: "#E7E7E7" }, activeDot: { width: 35, backgroundColor: colors.green }, availability: { color: colors.green, fontSize: 12, fontWeight: "800" },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 }, titleCopy: { flex: 1 }, brand: { color: "#737B77", fontSize: 12, fontWeight: "600" }, name: { marginTop: 8, color: "#151515", fontSize: 28, lineHeight: 34, fontWeight: "900", letterSpacing: -0.75 },
  categoryBadge: { marginTop: 4, maxWidth: 130, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 18, backgroundColor: "#E9F8F0" }, categoryText: { color: colors.green, fontSize: 11, fontWeight: "800" }, subtitle: { marginTop: 8, color: "#656C69", fontSize: 13, lineHeight: 19 },
  packPanel: { marginTop: 20, padding: 14, borderWidth: 1, borderColor: colors.line, borderRadius: 16, backgroundColor: colors.surface }, panelHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, panelLabel: { color: "#5C625F", fontSize: 11, fontWeight: "900", letterSpacing: 0.7 }, selectedLabel: { color: "#5F6863", fontSize: 12, fontWeight: "600" },
  packTile: { width: 135, height: 116, marginTop: 13, padding: 9, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: colors.green, borderRadius: 13, backgroundColor: "#FFFFFF" }, packImage: { width: 43, height: 52 }, packName: { maxWidth: "100%", marginTop: 3, color: colors.green, fontSize: 14, fontWeight: "900" }, packHint: { marginTop: 1, color: "#8C9690", fontSize: 10, fontWeight: "600" },
  priceCards: { marginTop: 13, flexDirection: "row", gap: 10 }, tierCard: { flex: 1, minHeight: 125, padding: 12, borderWidth: 1.5, borderRadius: 14 }, retailTier: { borderColor: colors.line, backgroundColor: colors.surface }, distributorTier: { borderColor: colors.line, borderStyle: "dashed", backgroundColor: colors.surface }, tierEyebrow: { color: "#626862", fontSize: 9, lineHeight: 14, fontWeight: "900", letterSpacing: 0.5 }, tierPrice: { marginTop: 9, color: "#171717", fontSize: 23, fontWeight: "900" }, tierMrp: { marginTop: 1, color: "#919891", fontSize: 10, textDecorationLine: "line-through" }, tierFoot: { marginTop: 6, color: colors.green, fontSize: 10, fontWeight: "800" }, distributorHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 4 }, lock: { color: "#927824", fontSize: 8, fontWeight: "900" }, distributorPrice: { marginTop: 11, color: "#927824", fontSize: 16, fontWeight: "900" }, distributorFoot: { marginTop: 6, color: "#A08C51", fontSize: 9, lineHeight: 13, fontWeight: "700" },
  packagingRow: { minHeight: 74, marginTop: 13, paddingVertical: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderBottomWidth: 1, borderColor: "#DCEBDD" }, packagingValue: { marginTop: 5, color: colors.green, fontSize: 15, fontWeight: "900" }, stepper: { minWidth: 130, height: 42, paddingHorizontal: 7, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 13, backgroundColor: colors.green }, stepButton: { width: 34, height: 34, alignItems: "center", justifyContent: "center" }, stepGlyph: { color: "#FFFFFF", fontSize: 23, lineHeight: 25, fontWeight: "700" }, quantity: { minWidth: 25, color: "#FFFFFF", textAlign: "center", fontSize: 17, fontWeight: "900" },
  rateTable: { marginTop: 12, overflow: "hidden", borderWidth: 1, borderColor: colors.line, borderRadius: 13, backgroundColor: "#FFFFFF" }, rateRow: { minHeight: 48, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 5, borderBottomWidth: 1, borderColor: "#DCEBDD" }, rateHeader: { minHeight: 37, backgroundColor: colors.surface }, rateHeaderText: { color: "#666B68", fontSize: 9, fontWeight: "900" }, marginCol: { minWidth: 60, textAlign: "right" }, rateLabel: { flex: 1, color: "#363B38", fontSize: 13, fontWeight: "700" }, rateValue: { minWidth: 90, color: "#161816", textAlign: "right", fontSize: 14, fontWeight: "900" }, rateStatus: { minWidth: 60, marginLeft: 5, paddingVertical: 5, borderRadius: 6, textAlign: "center", fontSize: 9, fontWeight: "900" }, rateStatusAvailable: { color: colors.green, backgroundColor: "#EAF8F0" }, rateStatusLocked: { color: "#917A33", backgroundColor: "#FFF8E7" }, lastRateRow: { borderBottomWidth: 0 }, distributorText: { color: "#957C32" },
  detailsCard: { marginTop: 16, marginBottom: 9, padding: 15, borderWidth: 1, borderColor: colors.line, borderRadius: 16, backgroundColor: "#FFFFFF" }, detailsTitle: { color: "#27312B", fontSize: 14, fontWeight: "800" }, description: { marginTop: 11, marginBottom: 3, color: "#737B77", fontSize: 12, lineHeight: 18 }, detailRow: { minHeight: 40, paddingVertical: 9, flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10, borderTopWidth: 1, borderColor: colors.line }, detailLabel: { color: "#747C77", fontSize: 11 }, detailValue: { flexShrink: 1, color: "#303732", textAlign: "right", fontSize: 11, fontWeight: "700" },
  bottomBar: { minHeight: 76, paddingHorizontal: 17, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 13, borderTopWidth: 1, borderColor: colors.line, backgroundColor: "#FFFFFF" }, cartSummary: { minWidth: 95 }, cartCount: { color: "#727975", fontSize: 10, fontWeight: "700" }, cartTotal: { marginTop: 2, color: "#191919", fontSize: 22, fontWeight: "900" }, cartButton: { flex: 1, minHeight: 52, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: colors.green }, cartButtonDisabled: { backgroundColor: "#98B6A7" }, cartButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "900", letterSpacing: 0.3 }, pressed: { opacity: 0.82 }, spinner: { marginTop: 50 },
});
