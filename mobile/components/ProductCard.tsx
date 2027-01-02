import { AgriText as Text } from "./AgriText";
import { useMemo, useRef, useState } from "react";
import { Alert, Animated, Easing, Modal, Platform, Pressable, Share, StyleSheet, useWindowDimensions, View, type ImageSourcePropType, type ViewInstance } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { imageSource, money, type Offer, type Product } from "../src/api";
import { colors } from "../src/theme";
import { CachedImage } from "./CachedImage";
import { useProductCardStore } from "../src/store";

const categoryImages: Record<string, number> = {
  fertilizers: require("../assets/images/products/fertilizer-urea.webp"),
  seeds: require("../assets/images/products/seed-variety.webp"),
  pesticides: require("../assets/images/products/pesticide-hamla.webp"),
  equipment: require("../assets/images/products/pesticide-field.webp"),
};

export function productFallbackImage(categorySlug?: string): ImageSourcePropType {
  return categoryImages[categorySlug ?? ""] ?? categoryImages.equipment;
}

export function productImageSource(product: Product): ImageSourcePropType {
  return imageSource(product.images?.[0] ?? product.imageUrl) ?? productFallbackImage(product.category.slug);
}

export function bestOffer(product: Product): Offer | undefined {
  return [...(product.offers ?? [])]
    .filter(offer => offer.availableStock >= offer.minimumOrderQuantity)
    .sort((a, b) => Number(a.price) - Number(b.price))[0];
}

export function ProductCard({ product, cardWidth }: { product: Product; cardWidth?: number }) {
  const { addToCart, savedProductIds, toggleSavedProduct } = useProductCardStore();
  const [hovered, setHovered] = useState(false);
  const [addHovered, setAddHovered] = useState(false);
  const [flyingImage, setFlyingImage] = useState<{ left: number; top: number; size: number; deltaX: number; deltaY: number } | null>(null);
  const imageWrapRef = useRef<ViewInstance | null>(null);
  const flightProgress = useRef(new Animated.Value(0)).current;
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const offer = useMemo(() => bestOffer(product), [product]);
  const available = (offer?.availableStock ?? 0) >= (offer?.minimumOrderQuantity ?? 1);
  const source = productImageSource(product);
  const sample = product.id.startsWith("demo-product-");
  const flyToCart = () => {
    imageWrapRef.current?.measureInWindow((x, y, width, height) => {
      const size = Math.max(64, Math.min(width, height) * 0.86);
      const left = x + (width - size) / 2;
      const top = y + (height - size) / 2;
      const cartX = screenWidth / 2;
      const cartY = screenHeight - Math.max(insets.bottom, 5) - 58 + 19;
      flightProgress.setValue(0);
      setFlyingImage({ left, top, size, deltaX: cartX - (left + size / 2), deltaY: cartY - (top + size / 2) });
      requestAnimationFrame(() => Animated.timing(flightProgress, { toValue: 1, duration: 620, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(({ finished }) => {
        if (finished) setFlyingImage(null);
      }));
    });
  };
  const addProductToCart = () => {
    if (!offer) return;
    addToCart(product, offer);
    flyToCart();
    if (sample) Alert.alert("Added to preview cart", "Sample listings are for browsing only. Connect the live catalogue to place a real order.");
  };
  const shareProduct = async () => {
    const websiteBase = (process.env.EXPO_PUBLIC_WEBSITE_URL?.trim() || "https://agri-one.in").replace(/\/+$/, "");
    const productUrl = `${websiteBase}/products/${encodeURIComponent(product.slug)}`;
    const message = `Check out ${product.name} on Agri-One:`;
    try {
      if (Platform.OS === "web") {
        const shareData = { title: `${product.name} | Agri-One`, text: message, url: productUrl };
        if (typeof navigator !== "undefined" && navigator.share) {
          try {
            await navigator.share(shareData);
            return;
          } catch (error) {
            if (error instanceof DOMException && error.name === "AbortError") return;
          }
        }
        try {
          await navigator.clipboard.writeText(`${message}\n${productUrl}`);
          window.alert("Product link copied. You can share it anywhere.");
        } catch {
          window.prompt("Copy this product link to share it", productUrl);
        }
        return;
      }
      await Share.share({ title: `${product.name} | Agri-One`, message: `${message}\n${productUrl}` });
    } catch {
      Alert.alert("Unable to share", "Please try sharing this product again.");
    }
  };
  const translateX = flightProgress.interpolate({ inputRange: [0, 1], outputRange: [0, flyingImage?.deltaX ?? 0] });
  const arcHeight = Math.min(72, screenHeight * 0.09);
  const translateY = flightProgress.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, (flyingImage?.deltaY ?? 0) * 0.45 - arcHeight, flyingImage?.deltaY ?? 0] });
  const scale = flightProgress.interpolate({ inputRange: [0, 0.2, 0.72, 1], outputRange: [1, 1.16, 0.66, 0.1] });
  const rotate = flightProgress.interpolate({ inputRange: [0, 0.5, 1], outputRange: ["0deg", "9deg", "0deg"] });
  const opacity = flightProgress.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0.1] });
  return <Pressable onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)} onPress={() => router.push({ pathname: "/product/[slug]", params: { slug: product.slug } })} style={({ pressed }) => [styles.card, cardWidth != null && { width: cardWidth }, hovered && styles.hovered, pressed && styles.pressed]}>
    <View ref={imageWrapRef} collapsable={false} style={styles.imageWrap}><CachedImage cachePolicy="memory-disk" source={source} style={styles.image} resizeMode="contain"/><View style={[styles.badge, (!available || sample) && styles.badgeOut]}><Text style={[styles.badgeText, (!available || sample) && styles.badgeTextOut]}>{sample ? "Sample" : available ? "In stock" : "Out of stock"}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={savedProductIds.includes(product.id) ? "Remove from saved products" : "Save product"} onPress={event => { event.stopPropagation(); toggleSavedProduct(product.id); }} style={styles.save}><Text style={[styles.saveText, savedProductIds.includes(product.id) && styles.saved]}>♥</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Share ${product.name}`} onPress={event => { event.stopPropagation(); void shareProduct(); }} style={styles.share}><View style={styles.shareMark}><View style={styles.shareLineTop}/><View style={styles.shareLineBottom}/><View style={[styles.shareNode, styles.shareNodeLeft]}/><View style={[styles.shareNode, styles.shareNodeTop]}/><View style={[styles.shareNode, styles.shareNodeBottom]}/></View></Pressable></View>
    <View style={styles.body}><Text numberOfLines={2} style={styles.name}>{product.name}</Text>
      <View style={styles.priceRow}><Text style={styles.price}>{offer ? money(offer.price) : "Price on request"}</Text>{offer?.mrp && Number(offer.mrp) > Number(offer.price) && <Text style={styles.mrp}>{money(offer.mrp)}</Text>}</View>
      <Pressable disabled={!available} onHoverIn={() => setAddHovered(true)} onHoverOut={() => setAddHovered(false)} onPress={event => { event.stopPropagation(); addProductToCart(); }} style={({ pressed }) => [styles.add, !available && styles.addDisabled, addHovered && available && styles.addHover, pressed && available && styles.addPressed]}><Text style={[styles.addText, !available && styles.addTextDisabled]}>{available ? sample ? "+  Add to preview cart" : "+  Add to cart" : "Unavailable"}</Text></Pressable>
    </View>
    {flyingImage && <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={() => setFlyingImage(null)}>
      <View pointerEvents="none" style={styles.flightOverlay}><Animated.Image source={source} resizeMode="contain" style={[styles.flyingImage, { left: flyingImage.left, top: flyingImage.top, width: flyingImage.size, height: flyingImage.size, opacity, transform: [{ translateX }, { translateY }, { rotate }, { scale }] }]} /></View>
    </Modal>
    }
  </Pressable>;
}

const styles = StyleSheet.create({
  card: { width: "48.4%", marginBottom: 12, overflow: "hidden", borderRadius: 15, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, shadowColor: colors.shadow, shadowOpacity: .08, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  hovered: { zIndex: 2, borderColor: colors.green, shadowOpacity: .14, shadowRadius: 11, elevation: 4, transform: [{ scale: 1.015 }] }, pressed: { opacity: .94, transform: [{ scale: .985 }] }, imageWrap: { height: 104, overflow: "hidden", backgroundColor: "#F1F7EF", alignItems: "center", justifyContent: "center" }, image: { width: "100%", height: "100%", transform: [{ scale: 1.25 }] }, save: { position: "absolute", top: 8, right: 8, width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFFE8" }, saveText: { color: "#758277", fontSize: 16 }, saved: { color: colors.red }, share: { position: "absolute", top: 44, right: 8, width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white }, shareMark: { width: 19, height: 19, position: "relative" }, shareLineTop: { position: "absolute", left: 5, top: 5, width: 10, height: 2, borderRadius: 1, backgroundColor: colors.greenDark, transform: [{ rotate: "-34deg" }] }, shareLineBottom: { position: "absolute", left: 5, top: 12, width: 10, height: 2, borderRadius: 1, backgroundColor: colors.greenDark, transform: [{ rotate: "34deg" }] }, shareNode: { position: "absolute", width: 6, height: 6, borderRadius: 3, backgroundColor: colors.greenDark }, shareNodeLeft: { left: 0, top: 7 }, shareNodeTop: { right: 0, top: 0 }, shareNodeBottom: { right: 0, bottom: 0 },
  badge: { position: "absolute", top: 10, left: 10, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 20, backgroundColor: "#EAF6EC" }, badgeOut: { backgroundColor: "#FCEBE8" }, badgeText: { color: colors.green, fontSize: 9, fontWeight: "800" }, badgeTextOut: { color: colors.red },
  body: { padding: 8 }, name: { minHeight: 40, marginTop: 0, color: colors.dark, fontSize: 16, lineHeight: 21, fontWeight: "800" }, priceRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 4 }, price: { color: colors.dark, fontSize: 16, fontWeight: "900" }, mrp: { color: "#7B8B7E", fontSize: 12, textDecorationLine: "line-through" }, add: { height: 36, marginTop: 6, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: colors.green }, addHover: { backgroundColor: "#0A8A50", shadowColor: colors.greenDark, shadowOpacity: 0.2, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 3, transform: [{ scale: 1.025 }] }, addPressed: { backgroundColor: "#B8440C", transform: [{ scale: 0.98 }] }, addDisabled: { backgroundColor: "#F1F3F1" }, addText: { color: colors.white, fontSize: 13, fontWeight: "900" }, addTextDisabled: { color: "#89958D" },
  flightOverlay: { ...StyleSheet.absoluteFill, zIndex: 10000, elevation: 10000 }, flyingImage: { position: "absolute", zIndex: 10001, elevation: 10001 },
});
