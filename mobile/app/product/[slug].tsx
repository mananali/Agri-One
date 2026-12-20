import { AgriText as Text } from "../../components/AgriText";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, Share, StyleSheet, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, EmptyState } from "../../components/Controls";
import { bestOffer, productImageSource } from "../../components/ProductCard";
import { apiRequest, imageSource, money, type Product } from "../../src/api";
import { useAppStore } from "../../src/store";
import { colors } from "../../src/theme";

type PackOption = { key: string; label: string; offer: Product["offers"][number] };

function packLabelFor(product: Product, packSize?: string | null, unit?: string | null) {
  const size = packSize || product.packSize;
  const rawUnit = unit || product.unit;
  const isFertilizer = /fertiliz|manure|crop.?nutrition/i.test(`${product.category.slug} ${product.category.name}`);
  const displayUnit = isFertilizer && rawUnit?.trim().toLowerCase() === "piece" ? "Bag" : rawUnit;
  return [size, displayUnit].filter(Boolean).join(" ") || "Pack size not listed";
}

function packOptionsFor(product: Product): PackOption[] {
  const groups = new Map<string, PackOption>();
  for (const offer of product.offers ?? []) {
    const label = packLabelFor(product, offer.packSize, offer.unit);
    const key = label.trim().toLocaleLowerCase();
    const previous = groups.get(key);
    const offerAvailable = offer.availableStock >= offer.minimumOrderQuantity;
    const previousAvailable = previous ? previous.offer.availableStock >= previous.offer.minimumOrderQuantity : false;
    if (!previous || (offerAvailable && !previousAvailable) || (offerAvailable === previousAvailable && Number(offer.price) < Number(previous.offer.price))) groups.set(key, { key, label, offer });
  }
  const rank = (label: string) => {
    const match = label.trim().match(/^([\d.]+)\s*([a-z]+)/i);
    if (!match) return [3, Number.MAX_SAFE_INTEGER];
    const amount = Number(match[1]);
    const unit = match[2].toLowerCase();
    const weight: Record<string, number> = { mg: 0.001, g: 1, gm: 1, gram: 1, grams: 1, kg: 1000 };
    const volume: Record<string, number> = { ml: 1, l: 1000, lt: 1000, ltr: 1000, litre: 1000, liter: 1000 };
    if (weight[unit] !== undefined) return [0, amount * weight[unit]];
    if (volume[unit] !== undefined) return [1, amount * volume[unit]];
    return [2, amount];
  };
  return [...groups.values()].sort((a, b) => { const left = rank(a.label); const right = rank(b.label); return left[0] - right[0] || left[1] - right[1]; });
}

export default function ProductScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { products, loadingCatalog, addToCart, cart, savedProductIds, toggleSavedProduct, recordRecentlyViewed } = useAppStore();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const [galleryWidth, setGalleryWidth] = useState(screenWidth);
  const [product, setProduct] = useState<Product | null>(products.find(item => item.slug === slug) ?? null);
  const [loading, setLoading] = useState(!product);
  const [error, setError] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [selectedPackKey, setSelectedPackKey] = useState("");
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const galleryScrollRef = useRef<ScrollViewInstance | null>(null);
  const [inlineAdded, setInlineAdded] = useState(false);
  const [bulkOrderPhone, setBulkOrderPhone] = useState("+919933329102");

  useEffect(() => {
    let active = true;
    apiRequest<{ phone: string }>("/catalog/bulk-order-contact").then(result => {
      if (active && typeof result.phone === "string" && /^\+?[\d\s()-]{7,20}$/.test(result.phone.trim())) setBulkOrderPhone(result.phone.trim());
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => { setSelectedPackKey(""); setSelectedImageIndex(0); }, [slug]);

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

  const packOptions = useMemo(() => product ? packOptionsFor(product) : [], [product]);
  const galleryImages = useMemo(() => product ? (product.images?.length ? product.images : product.imageUrl ? [product.imageUrl] : []) : [], [product]);
  useEffect(() => {
    if (galleryImages.length < 2 || galleryWidth <= 0) return;
    const timer = setTimeout(() => {
      const nextIndex = (selectedImageIndex + 1) % galleryImages.length;
      galleryScrollRef.current?.scrollTo({ x: nextIndex * galleryWidth, animated: true });
      setSelectedImageIndex(nextIndex);
    }, 3000);
    return () => clearTimeout(timer);
  }, [galleryImages.length, galleryWidth, selectedImageIndex]);
  const selectedPack = packOptions.find(option => option.key === selectedPackKey) ?? packOptions[0];
  const offer = selectedPack?.offer ?? (product ? bestOffer(product) : undefined);
  useEffect(() => {
    if (product) {
      recordRecentlyViewed(product.id);
      setQuantity(Math.max(1, offer?.minimumOrderQuantity ?? 1));
    }
  }, [product?.id, offer?.minimumOrderQuantity, recordRecentlyViewed]);

  if (loading || (loadingCatalog && !product)) return <SafeAreaView style={styles.safe}><ActivityIndicator style={styles.spinner} color={colors.green}/></SafeAreaView>;
  if (!product) return <SafeAreaView style={styles.safe} edges={["top"]}><EmptyState title="Product unavailable" detail={error || "This product may have been removed from the catalogue."} action={<Button title="Back to shop" onPress={() => router.replace("/(tabs)")}/>} /></SafeAreaView>;

  const available = (offer?.availableStock ?? 0) >= (offer?.minimumOrderQuantity ?? 1);
  const pack = selectedPack?.label ?? packLabelFor(product, product.packSize, product.unit);
  const unitPrice = Number(offer?.price ?? 0);
  const piecesPerBox = Number(offer?.piecesPerCase ?? 0);
  const maxQuantity = offer?.availableStock ?? 0;
  const existingQuantity = cart.find(line => line.offerId === offer?.id)?.quantity ?? 0;
  const isSaved = savedProductIds.includes(product.id);
  const orderQuantity = Math.min(quantity, Math.max(0, maxQuantity - existingQuantity));
  const total = unitPrice * orderQuantity;
  const goToCart = inlineAdded || (orderQuantity < 1 && existingQuantity > 0);
  const cartButtonLabel = goToCart ? "GO TO CART" : orderQuantity < 1 ? "STOCK IN CART" : "ADD TO CART";
  const showCartArrow = goToCart || orderQuantity >= 1;

  return <SafeAreaView style={styles.safe} edges={["top"]}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)")} style={styles.headerIcon}><SymbolView name={{ ios: "chevron.left", android: "arrow_back", web: "arrow_back" }} size={21} tintColor="#171717" /></Pressable>
      <Text style={styles.headerTitle}>Product Details</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Search products" onPress={() => router.push("/(tabs)/explore")} style={styles.headerIcon}><Text style={styles.searchGlyph}>⌕</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={isSaved ? "Remove product from favorites" : "Add product to favorites"} accessibilityState={{ selected: isSaved }} onPress={() => toggleSavedProduct(product.id)} style={styles.headerIcon}><SymbolView name={{ ios: isSaved ? "heart.fill" : "heart", android: isSaved ? "favorite" : "favorite_border", web: isSaved ? "favorite" : "favorite_border" }} size={21} tintColor={isSaved ? colors.green : "#171717"} /></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Share product" onPress={() => void Share.share({ message: `${product.name} — ${money(unitPrice)}` })} style={styles.headerIcon}><SymbolView name={{ ios: "square.and.arrow.up", android: "share", web: "share" }} size={21} tintColor="#171717" /></Pressable>
    </View>

    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.imageStage}><ScrollView ref={galleryScrollRef} horizontal style={{ width: "100%" }} contentContainerStyle={{ alignItems: "stretch" }} pagingEnabled snapToInterval={galleryWidth} snapToAlignment="start" decelerationRate="fast" showsHorizontalScrollIndicator={false} onLayout={(event) => setGalleryWidth(event.nativeEvent.layout.width)} onMomentumScrollEnd={(event) => setSelectedImageIndex(Math.round(event.nativeEvent.contentOffset.x / event.nativeEvent.layoutMeasurement.width))}>{galleryImages.length ? galleryImages.map((url, index) => <View key={`${url}-${index}`} style={{ width: galleryWidth || screenWidth, flexShrink: 0, height: 250, alignItems: "center", justifyContent: "center" }}><Image source={imageSource(url) ?? productImageSource(product)} style={styles.image} resizeMode="contain"/></View>) : <View style={{ width: galleryWidth || screenWidth, flexShrink: 0, height: 250, alignItems: "center", justifyContent: "center" }}><Image source={productImageSource(product)} style={styles.image} resizeMode="contain"/></View>}</ScrollView></View>
      <View style={styles.imageMeta}><View style={styles.imageDots}>{Array.from({ length: Math.max(1, galleryImages.length) }, (_, index) => <View key={index} style={[styles.dot, selectedImageIndex === index && styles.activeDot]}/>)}</View></View>

      <View style={styles.titleRow}><View style={styles.titleCopy}><Text style={styles.pricePackLine}><Text style={styles.detailPrice}>{money(unitPrice)}</Text><Text style={styles.detailPack}> / {pack}</Text></Text><Text numberOfLines={2} style={styles.name}>{product.name}</Text></View><View style={styles.categoryBadge}><Text numberOfLines={1} style={styles.categoryText}>{product.category.name}</Text></View></View>
      <View style={styles.packPanel}>
        <View style={styles.panelHeading}><Text style={styles.panelLabel}>PACK SIZE</Text><Text style={styles.selectedLabel}>Selected: {pack}</Text></View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.packChoices}>{(packOptions.length ? packOptions : [{ key: pack.toLowerCase(), label: pack, offer }].filter((option): option is PackOption => Boolean(option.offer))).map(option => { const selected = option.key === (selectedPack?.key ?? packOptions[0]?.key); return <Pressable key={option.key} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => { setSelectedPackKey(option.key); setQuantity(option.offer.minimumOrderQuantity); setInlineAdded(false); }} style={[styles.packTile, !selected && styles.packTileUnselected]}><Image source={imageSource(option.offer.imageUrl) ?? imageSource(galleryImages[0]) ?? productImageSource(product)} style={styles.packImage} resizeMode="contain"/><Text numberOfLines={1} style={[styles.packName, !selected && styles.packNameUnselected]}>{option.label}</Text><Text style={styles.packHint}>{option.offer.piecesPerCase ? `${option.offer.piecesPerCase} pcs/box` : ""}</Text></Pressable>; })}</ScrollView>
      </View>

      <View style={styles.priceCards}>
        <View style={[styles.tierCard, styles.retailTier]}><Text style={styles.tierEyebrow}>RETAILER · PER PACK</Text><View style={styles.priceLine}><Text style={styles.tierPrice}>{offer ? money(unitPrice) : "Ask for price"}</Text></View><Text style={styles.tierFoot}>Retailer price</Text></View>
          <View style={[styles.tierCard, styles.distributorTier]}><View style={styles.distributorHeading}><Text style={styles.tierEyebrow}>DISTRIBUTOR</Text><Text style={styles.lock}>LOCKED</Text></View><View style={styles.distributorAction}><Text style={styles.bulkText}>Bulk order</Text><Pressable accessibilityRole="button" accessibilityLabel="Call Agri-One for distributor bulk orders" onPress={() => void Linking.openURL(`tel:${bulkOrderPhone.replace(/[^+\d]/g, "")}`)} style={styles.callNow}><Text style={styles.callNowText}>CALL NOW</Text></Pressable></View></View>
      </View>

      <View style={styles.packagingRow}><View style={styles.packagingCopy}><Text style={styles.panelLabel}>{piecesPerBox > 0 ? "BOX PACKAGING" : "PACKAGING"}</Text><Text numberOfLines={2} style={styles.packagingValue}>{piecesPerBox > 0 ? `${quantity} ${quantity === 1 ? "BOX" : "BOXES"} × ${piecesPerBox} pc = ${quantity * piecesPerBox} pc` : `${quantity} × ${pack}`}</Text></View><View style={styles.packagingActions}><View style={styles.stepper}><Pressable accessibilityRole="button" accessibilityLabel="Decrease quantity" onPress={() => { setInlineAdded(false); setQuantity(value => Math.max(offer?.minimumOrderQuantity ?? 1, value - 1)); }} style={styles.stepButton}><Text style={styles.stepGlyph}>−</Text></Pressable><Text style={styles.quantity}>{quantity}</Text><Pressable accessibilityRole="button" accessibilityLabel="Increase quantity" onPress={() => { setInlineAdded(false); setQuantity(value => Math.min(maxQuantity || value + 1, value + 1)); }} style={styles.stepButton}><Text style={styles.stepGlyph}>＋</Text></Pressable></View><Pressable accessibilityRole="button" disabled={!available || !offer || orderQuantity < 1 || inlineAdded} onPress={() => { if (offer && orderQuantity > 0) { addToCart(product, offer, orderQuantity); setInlineAdded(true); } }} style={[styles.inlineAdd, (!available || !offer || orderQuantity < 1 || inlineAdded) && styles.cartButtonDisabled]}><Text style={styles.inlineAddText}>{inlineAdded ? "ADDED" : "ADD"}</Text></Pressable></View></View>

      <View style={styles.rateTable}><View style={[styles.rateRow, styles.rateHeader]}><Text style={styles.rateHeaderText}>PRICE TIER</Text><Text style={[styles.rateHeaderText, { textAlign: "center", transform: [{ translateX: -8 }] }]}>{pack.toUpperCase()}</Text><Text style={[styles.rateHeaderText, styles.statusColumn, { flex: 0, width: 65, textAlign: "center" }]}>STATUS</Text></View><View style={styles.rateRow}><Text style={styles.rateLabel}>Retailer</Text><Text style={styles.rateValue}>{offer ? money(unitPrice) : "—"}</Text><Text style={[styles.rateStatus, available ? styles.rateStatusAvailable : styles.rateStatusLocked, { width: 65, minWidth: 65, marginLeft: 0 }]}>{available ? "Available" : "Unavailable"}</Text></View><View style={[styles.rateRow, styles.lastRateRow]}><Text style={[styles.rateLabel, styles.distributorText]}>Distributor</Text><Text style={[styles.rateValue, styles.distributorText]}>On request</Text><Text style={[styles.rateStatus, styles.rateStatusLocked, { width: 65, minWidth: 65, marginLeft: 0 }]}>Locked</Text></View></View>

    </ScrollView>

    <View style={[styles.bottomBar, { paddingBottom: Math.max(14, insets.bottom + 12) }]}>
      <View style={styles.cartSummary}><Text style={styles.cartCount}>{existingQuantity ? `${existingQuantity} in cart` : "Order total"}</Text><Text style={styles.cartTotal}>{money(inlineAdded ? unitPrice * existingQuantity : total)}</Text></View>
      <Pressable disabled={!available || !offer || (orderQuantity < 1 && existingQuantity < 1)} onPress={() => { if (goToCart) router.push("/(tabs)/cart"); else if (offer && orderQuantity > 0) { addToCart(product, offer, orderQuantity); router.push("/(tabs)/cart"); } }} style={({ pressed }) => [styles.cartButton, (!available || !offer || (orderQuantity < 1 && existingQuantity < 1)) && styles.cartButtonDisabled, pressed && styles.pressed]}><View style={styles.cartButtonContent}><Text style={styles.cartButtonText}>{cartButtonLabel}</Text>{showCartArrow && <SymbolView name={{ ios: "arrow.right", android: "arrow_forward", web: "arrow_forward" }} size={24} tintColor="#FFFFFF" />}</View></Pressable>
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FFFFFF" },
  header: { minHeight: 58, paddingHorizontal: 17, flexDirection: "row", alignItems: "center", gap: 13, borderBottomWidth: 1, borderColor: "#EEEEEE", backgroundColor: "#FFFFFF" },
  headerIcon: { width: 39, height: 39, borderRadius: 24, borderWidth: 1, borderColor: "#DCEBDD", alignItems: "center", justifyContent: "center" },
  headerGlyph: { color: "#171717", fontSize: 22, fontWeight: "700" }, searchGlyph: { color: "#171717", fontSize: 27, lineHeight: 29 },
  headerTitle: { flex: 1, color: "#151515", fontSize: 19, fontWeight: "900", letterSpacing: -0.45 },
  content: { paddingHorizontal: 17, paddingBottom: 10 },
  imageStage: { height: 250, marginHorizontal: -17, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  image: { width: "78%", height: 250 },
  imageMeta: { minHeight: 8, marginTop: 0, marginBottom: 1, alignItems: "center", justifyContent: "center" },
  imageDots: { flexDirection: "row", alignItems: "center", gap: 7 }, dot: { width: 7, height: 7, borderRadius: 6, backgroundColor: "#E7E7E7" }, activeDot: { width: 35, backgroundColor: colors.green }, availability: { color: colors.green, fontSize: 12, fontWeight: "800" },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 5 }, titleCopy: { flex: 1 }, pricePackLine: { color: "#737B77", fontSize: 12, fontWeight: "600" }, detailPrice: { color: "#075B32", fontSize: 22, fontWeight: "900" }, detailPack: { color: "#26382D", fontSize: 19, fontWeight: "900" }, name: { marginTop: 0, color: "#151515", fontSize: 25, lineHeight: 25, fontWeight: "900", letterSpacing: -0.65 },
  categoryBadge: { marginTop: 0, maxWidth: 130, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 18, backgroundColor: "#E9F8F0" }, categoryText: { color: colors.green, fontSize: 11, fontWeight: "800" }, subtitle: { minHeight: 0, marginTop: 0, color: "#656C69", fontSize: 12, lineHeight: 14 },
  packPanel: { marginTop: 2, padding: 4, borderWidth: 1, borderColor: "#A9CCB4", borderRadius: 11, backgroundColor: "#D9EADF" }, panelHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, panelLabel: { color: "#5C625F", fontSize: 7, fontWeight: "900", letterSpacing: 0.3 }, selectedLabel: { color: "#5F6863", fontSize: 8, fontWeight: "600" },
  packChoices: { gap: 6, paddingTop: 3, paddingBottom: 0 }, packTile: { width: 104, height: 80, padding: 2, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: colors.green, borderRadius: 10, backgroundColor: "#FFFFFF" }, packTileUnselected: { borderColor: "#E1E7E3" }, packImage: { width: 34, height: 34 }, packName: { maxWidth: "100%", marginTop: 1, color: "#08743A", fontSize: 16, lineHeight: 19, fontWeight: "700" }, packNameUnselected: { color: "#262626" }, packHint: { marginTop: 0, color: "#858D88", fontSize: 10, lineHeight: 12, fontWeight: "700" },
  priceCards: { marginTop: 8, flexDirection: "row", gap: 7 }, tierCard: { flex: 1, minHeight: 72, padding: 6, borderWidth: 1.5, borderRadius: 11 }, retailTier: { borderColor: "#B8D4C0", backgroundColor: "#E5F0E8" }, distributorTier: { borderColor: "#E1CD8D", backgroundColor: "#F8F0D8" }, tierEyebrow: { color: "#626862", fontSize: 8, lineHeight: 10, fontWeight: "900", letterSpacing: 0.25 }, priceLine: { minHeight: 22, marginTop: 2, flexDirection: "row", alignItems: "baseline", gap: 3 }, tierPrice: { color: "#171717", fontSize: 18, fontWeight: "900" }, mrpStrike: { color: "#919891", fontSize: 8, textDecorationLine: "line-through" }, tierFoot: { marginTop: 1, color: colors.green, fontSize: 8, fontWeight: "800" }, distributorHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 2 }, lock: { paddingHorizontal: 4, paddingVertical: 2, borderRadius: 5, color: "#927824", backgroundColor: "#F8EFCB", fontSize: 7, fontWeight: "900" }, distributorAction: { flex: 1, marginTop: 5, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 4 }, bulkText: { flexShrink: 1, color: "#8D7425", fontSize: 10, fontWeight: "800" }, callNow: { minHeight: 25, paddingHorizontal: 7, alignItems: "center", justifyContent: "center", borderRadius: 7, backgroundColor: colors.green }, callNowText: { color: "#FFFFFF", fontSize: 8, fontWeight: "900" },
  packagingRow: { minHeight: 68, marginTop: 12, paddingVertical: 7, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, borderTopWidth: 1, borderBottomWidth: 1, borderColor: "#DCEBDD" }, packagingCopy: { flex: 1, minWidth: 80 }, packagingValue: { marginTop: 4, color: colors.green, fontSize: 13, fontWeight: "900" }, packagingActions: { flexDirection: "row", alignItems: "center", gap: 7 }, stepper: { minWidth: 105, height: 38, paddingHorizontal: 4, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 12, backgroundColor: colors.green }, stepButton: { width: 30, height: 32, alignItems: "center", justifyContent: "center" }, stepGlyph: { color: "#FFFFFF", fontSize: 21, lineHeight: 23, fontWeight: "700" }, quantity: { minWidth: 23, color: "#FFFFFF", textAlign: "center", fontSize: 16, fontWeight: "900" }, inlineAdd: { minWidth: 62, height: 38, paddingHorizontal: 10, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: colors.green }, inlineAddText: { color: "#FFFFFF", fontSize: 12, fontWeight: "900" },
  rateTable: { marginTop: 11, overflow: "hidden", borderWidth: 1, borderColor: colors.line, borderRadius: 13, backgroundColor: "#FFFFFF" }, rateRow: { minHeight: 43, paddingHorizontal: 11, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6, borderBottomWidth: 1, borderColor: "#DCEBDD" }, rateHeader: { minHeight: 36, backgroundColor: colors.surface }, rateHeaderText: { flex: 1, color: "#666B68", fontSize: 9, fontWeight: "900" }, statusColumn: { textAlign: "right" }, rateLabel: { flex: 1, color: "#363B38", fontSize: 12, fontWeight: "700" }, rateValue: { flex: 1, color: "#161816", textAlign: "center", fontSize: 13, fontWeight: "900" }, rateStatus: { minWidth: 65, marginLeft: 4, paddingVertical: 5, borderRadius: 6, textAlign: "center", fontSize: 9, fontWeight: "900" }, rateStatusAvailable: { color: colors.green, backgroundColor: "#EAF8F0" }, rateStatusLocked: { color: "#917A33", backgroundColor: "#FFF8E7" }, lastRateRow: { borderBottomWidth: 0 }, distributorText: { color: "#957C32" },
  bottomBar: { minHeight: 76, paddingHorizontal: 17, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 13, borderTopWidth: 1, borderColor: colors.line, backgroundColor: "#FFFFFF" }, cartSummary: { minWidth: 95 }, cartCount: { color: "#727975", fontSize: 10, fontWeight: "700" }, cartTotal: { marginTop: 2, color: "#191919", fontSize: 22, fontWeight: "900" }, cartButton: { flex: 1, minHeight: 52, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: colors.green }, cartButtonContent: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }, cartButtonDisabled: { backgroundColor: "#98B6A7" }, cartButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "900", letterSpacing: 0.3 }, pressed: { opacity: 0.82 }, spinner: { marginTop: 50 },
});
