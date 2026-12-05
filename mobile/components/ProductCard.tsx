import { AgriText as Text } from "./AgriText";
import { useState } from "react";
import { Alert, Image, Pressable, StyleSheet, View, type ImageSourcePropType } from "react-native";
import { router } from "expo-router";
import { imageSource, money, type Offer, type Product } from "../src/api";
import { colors } from "../src/theme";
import { useAppStore } from "../src/store";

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
  return imageSource(product.imageUrl) ?? productFallbackImage(product.category.slug);
}

export function bestOffer(product: Product): Offer | undefined {
  return [...(product.offers ?? [])]
    .filter(offer => offer.availableStock >= offer.minimumOrderQuantity && (offer.serviceAreas?.length ?? 0) > 0)
    .sort((a, b) => Number(a.price) - Number(b.price))[0];
}

export function ProductCard({ product, cardWidth }: { product: Product; cardWidth?: number }) {
  const { addToCart, savedProductIds, toggleSavedProduct } = useAppStore();
  const [hovered, setHovered] = useState(false);
  const offer = bestOffer(product);
  const available = (offer?.availableStock ?? 0) >= (offer?.minimumOrderQuantity ?? 1);
  const source = productImageSource(product);
  const sample = product.id.startsWith("demo-product-");
  return <Pressable onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)} onPress={() => router.push({ pathname: "/product/[slug]", params: { slug: product.slug } })} style={({ pressed }) => [styles.card, cardWidth != null && { width: cardWidth }, hovered && styles.hovered, pressed && styles.pressed]}>
    <View style={styles.imageWrap}><Image source={source} style={styles.image} resizeMode="contain"/><View style={[styles.badge, (!available || sample) && styles.badgeOut]}><Text style={[styles.badgeText, (!available || sample) && styles.badgeTextOut]}>{sample ? "Sample" : available ? "In stock" : "Out of stock"}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={savedProductIds.includes(product.id) ? "Remove from saved products" : "Save product"} onPress={event => { event.stopPropagation(); toggleSavedProduct(product.id); }} style={styles.save}><Text style={[styles.saveText, savedProductIds.includes(product.id) && styles.saved]}>♥</Text></Pressable></View>
    <View style={styles.body}><Text numberOfLines={2} style={styles.name}>{product.name}</Text>
      <View style={styles.priceRow}><Text style={styles.price}>{offer ? money(offer.price) : "Price on request"}</Text>{offer?.mrp && Number(offer.mrp) > Number(offer.price) && <Text style={styles.mrp}>{money(offer.mrp)}</Text>}</View>
      <Pressable disabled={!available} onPress={event => { event.stopPropagation(); if (offer) { addToCart(product, offer); if (sample) Alert.alert("Added to preview cart", "Sample listings are for browsing only. Connect the live catalogue to place a real order."); } }} style={({ pressed }) => [styles.add, !available && styles.addDisabled, pressed && available && styles.pressed]}><Text style={[styles.addText, !available && styles.addTextDisabled]}>{available ? sample ? "+  Add to preview cart" : "+  Add to cart" : "Unavailable"}</Text></Pressable>
    </View>
  </Pressable>;
}

const styles = StyleSheet.create({
  card: { width: "48.4%", marginBottom: 12, overflow: "hidden", borderRadius: 15, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, shadowColor: colors.shadow, shadowOpacity: .08, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  hovered: { zIndex: 2, borderColor: colors.green, shadowOpacity: .14, shadowRadius: 11, elevation: 4, transform: [{ scale: 1.015 }] }, pressed: { opacity: .94, transform: [{ scale: .985 }] }, imageWrap: { height: 104, overflow: "hidden", backgroundColor: "#F1F7EF", alignItems: "center", justifyContent: "center" }, image: { width: "100%", height: "100%", transform: [{ scale: 1.25 }] }, save: { position: "absolute", top: 8, right: 8, width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFFE8" }, saveText: { color: "#758277", fontSize: 16 }, saved: { color: colors.red },
  badge: { position: "absolute", top: 10, left: 10, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 20, backgroundColor: "#EAF6EC" }, badgeOut: { backgroundColor: "#FCEBE8" }, badgeText: { color: colors.green, fontSize: 9, fontWeight: "800" }, badgeTextOut: { color: colors.red },
  body: { padding: 8 }, name: { minHeight: 40, marginTop: 0, color: colors.dark, fontSize: 16, lineHeight: 21, fontWeight: "800" }, priceRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 4 }, price: { color: colors.dark, fontSize: 16, fontWeight: "900" }, mrp: { color: "#7B8B7E", fontSize: 12, textDecorationLine: "line-through" }, add: { height: 36, marginTop: 6, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: colors.greenTint }, addDisabled: { backgroundColor: "#F1F3F1" }, addText: { color: colors.green, fontSize: 13, fontWeight: "900" }, addTextDisabled: { color: "#89958D" },
});
