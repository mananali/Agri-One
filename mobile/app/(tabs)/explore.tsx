import { AgriText as Text, AgriTextInput as TextInput } from "../../components/AgriText";
import { useEffect, useMemo, useState } from "react";
import { FlatList, Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { ProductCard } from "../../components/ProductCard";
import { useAppStore } from "../../src/store";
import { colors } from "../../src/theme";

const homeCategoryPatterns: Record<string, RegExp> = {
  seeds: /seed/i,
  fertilizers: /fertiliz|manure/i,
  pesticides: /pesticid|insecticid|fungicid|herbicid|crop.?protect/i,
  "crop-nutrition": /crop.?nutrition|micronutrient|bio.?input|organic|plant.?growth|soil.?amend/i,
  equipment: /equipment|tool|implement|irrigation/i,
};
function matchesHomeCategory(category: { slug: string; name: string }, filter: string) {
  const pattern = homeCategoryPatterns[filter];
  return pattern ? pattern.test(`${category.slug} ${category.name}`) : category.slug === filter;
}

export default function ProductsScreen() {
  const { categories, products, cart } = useAppStore();
  const params = useLocalSearchParams<{ category?: string }>();
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState(typeof params.category === "string" ? params.category : "");
  useEffect(() => { if (typeof params.category === "string") setSelectedCategory(params.category); }, [params.category]);

  const visible = useMemo(() => products.filter(product =>
    (!selectedCategory || matchesHomeCategory(product.category, selectedCategory)) &&
    `${product.name} ${product.brand?.name ?? ""} ${product.category.name}`.toLowerCase().includes(search.trim().toLowerCase()),
  ), [products, selectedCategory, search]);
  const cartCount = useMemo(() => cart.reduce((sum, line) => sum + line.quantity, 0), [cart]);

  const header = <View>
    <View style={styles.topBar}>
      <View style={styles.brandLockup}>
        <Image accessibilityLabel="Agri-One logo" source={require("../../assets/images/agri-one-logo-transparent.png")} resizeMode="contain" style={styles.homeLogo} />
        <View style={styles.brandCopy}>
          <Text accessibilityLabel="Agri-One" style={styles.brandName}><Text style={styles.brandNameAgri}>Agri-</Text><Text style={styles.brandNameOne}>One</Text></Text>
          <Text style={styles.brandSubtitle}>Retailer Wholesale App</Text>
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open cart, ${cartCount} items`} onPress={() => router.push("/(tabs)/cart")} style={({ pressed }) => [styles.cart, pressed && styles.pressed]}>
        <SymbolView name={{ ios: "cart.fill", android: "shopping_cart", web: "shopping_cart" }} size={18} tintColor={colors.green} />
        <Text style={styles.cartText}>Cart</Text>
        <View style={styles.cartBadge}><Text style={styles.cartBadgeText}>{cartCount > 99 ? "99+" : cartCount}</Text></View>
      </Pressable>
    </View>

    <View style={styles.heading}>
      <Text style={styles.title}>Products</Text>
      <Text style={styles.subtitle}>Find wholesale agri-inputs for your shop.</Text>
    </View>

    <View style={styles.searchBox}>
      <SymbolView name={{ ios: "magnifyingglass", android: "search", web: "search" }} size={19} tintColor={colors.muted} />
      <TextInput value={search} onChangeText={setSearch} placeholder="Search product, brand or category" returnKeyType="search" autoCorrect={false} style={styles.searchInput} />
      {!!search && <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setSearch("")} hitSlop={8} style={styles.clearSearch}>
        <SymbolView name={{ ios: "xmark.circle.fill", android: "cancel", web: "cancel" }} size={18} tintColor={colors.muted} />
      </Pressable>}
    </View>

    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: !selectedCategory }} onPress={() => setSelectedCategory("")} style={[styles.chip, !selectedCategory && styles.chipSelected]}>
        <Text style={[styles.chipText, !selectedCategory && styles.chipTextSelected]}>All products</Text>
      </Pressable>
      {categories.filter(item => item.slug).map(category => { const selected = selectedCategory === category.slug || Boolean(homeCategoryPatterns[selectedCategory]?.test(`${category.slug} ${category.name}`)); return <Pressable accessibilityRole="button" accessibilityState={{ selected }} key={category.id} onPress={() => setSelectedCategory(category.slug)} style={[styles.chip, selected && styles.chipSelected]}>
        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{category.name}</Text>
      </Pressable>; })}
    </ScrollView>

    <View style={styles.resultRow}>
      <Text style={styles.result}>{visible.length} {visible.length === 1 ? "product" : "products"}</Text>
      <Pressable accessibilityRole="button" onPress={() => router.push("/brands")} style={({ pressed }) => [styles.brandsLink, pressed && styles.pressed]}>
        <Text style={styles.brands}>Browse brands</Text>
        <SymbolView name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }} size={13} tintColor={colors.green} />
      </Pressable>
    </View>
  </View>;

  return <SafeAreaView style={styles.safe} edges={["top"]}>
    <FlatList
      data={visible}
      keyExtractor={item => item.id}
      numColumns={2}
      columnWrapperStyle={styles.productRow}
      contentContainerStyle={styles.list}
      ListHeaderComponent={header}
      renderItem={({ item }) => <ProductCard product={item} />}
      ListEmptyComponent={<View style={styles.empty}>
        <Text style={styles.emptyTitle}>No matching products</Text>
        <Text style={styles.emptySubtitle}>Try another search or category.</Text>
        <Pressable onPress={() => { setSearch(""); setSelectedCategory(""); }} style={styles.resetFilters}>
          <Text style={styles.resetFiltersText}>Clear filters</Text>
        </Pressable>
      </View>}
      showsVerticalScrollIndicator={false}
    />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F7FAF7" },
  list: { paddingBottom: 28 },
  topBar: { minHeight: 68, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingHorizontal: 16, backgroundColor: colors.white, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E5ECE6" },
  brandLockup: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8 },
  homeLogo: { width: 44, height: 38, flexShrink: 0 },
  brandCopy: { minWidth: 0, flexShrink: 1 },
  brandName: { color: colors.greenDark, fontSize: 18, lineHeight: 23, fontWeight: "900", letterSpacing: -.4 },
  brandNameAgri: { color: colors.greenDark },
  brandNameOne: { color: colors.orange },
  brandSubtitle: { marginTop: 1, color: colors.muted, fontSize: 8, lineHeight: 11, fontWeight: "700" },
  cart: { minHeight: 40, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 11, borderWidth: 1, borderColor: "#DCEBDD", borderRadius: 22, backgroundColor: "#F0F8F1" },
  cartText: { color: colors.green, fontSize: 12, fontWeight: "800" },
  cartBadge: { minWidth: 20, height: 20, paddingHorizontal: 5, alignItems: "center", justifyContent: "center", borderRadius: 11, backgroundColor: colors.green },
  cartBadgeText: { color: colors.white, fontSize: 10, fontWeight: "800" },
  heading: { paddingHorizontal: 17, paddingTop: 18 },
  title: { color: colors.dark, fontSize: 28, lineHeight: 34, fontWeight: "900", letterSpacing: -.5 },
  subtitle: { marginTop: 4, color: colors.muted, fontSize: 13, lineHeight: 19 },
  searchBox: { minHeight: 50, flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 16, marginTop: 16, paddingHorizontal: 14, borderWidth: 1, borderColor: "#D9E5DC", borderRadius: 14, backgroundColor: colors.white },
  searchInput: { flex: 1, minWidth: 0, height: 48, paddingVertical: 0, color: colors.dark, fontSize: 14 },
  clearSearch: { padding: 2 },
  chips: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4, flexDirection: "row", gap: 8 },
  chip: { minHeight: 34, paddingHorizontal: 14, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#D9E5DC", borderRadius: 18, backgroundColor: colors.white },
  chipSelected: { borderColor: colors.green, backgroundColor: colors.green },
  chipText: { color: colors.muted, fontSize: 11, fontWeight: "700" },
  chipTextSelected: { color: colors.white },
  resultRow: { marginHorizontal: 16, paddingTop: 12, paddingBottom: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  result: { color: colors.muted, fontSize: 11, fontWeight: "700" },
  brandsLink: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 4 },
  brands: { color: colors.green, fontSize: 11, fontWeight: "800" },
  productRow: { justifyContent: "space-between", paddingHorizontal: 10, gap: 10 },
  empty: { padding: 32, alignItems: "center" },
  emptyTitle: { color: colors.dark, fontSize: 17, fontWeight: "800" },
  emptySubtitle: { marginTop: 6, color: colors.muted, fontSize: 13, textAlign: "center" },
  resetFilters: { marginTop: 16, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 18, backgroundColor: colors.greenTint },
  resetFiltersText: { color: colors.green, fontSize: 12, fontWeight: "800" },
  pressed: { opacity: .78 },
});
