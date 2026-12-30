import { AgriText as Text, AgriTextInput as TextInput } from "../../components/AgriText";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, FlatList, Image, Platform, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { ProductCard } from "../../components/ProductCard";
import { useAppStore } from "../../src/store";
import { colors } from "../../src/theme";
import { useCatalogProductsQuery } from "../../src/catalog-query";
import { ProductGridSkeleton } from "../../components/ProductGridSkeleton";

const homeCategoryPatterns: Record<string, RegExp> = {
  seeds: /seed/i,
  fertilizers: /fertiliz|manure|crop.?nutrition|micronutrient|bio.?input|organic|plant.?growth|soil.?amend/i,
  pesticides: /pesticid|insecticid|fungicid|herbicid|crop.?protect/i,
  "crop-nutrition": /crop.?nutrition|micronutrient|bio.?input|organic|plant.?growth|soil.?amend/i,
  equipment: /equipment|tool|implement|irrigation/i,
};
const categoryFilters = [
  { slug: "fertilizers", label: "Fertilizers" },
  { slug: "pesticides", label: "Pesticides" },
  { slug: "seeds", label: "Seeds" },
  { slug: "equipment", label: "Agro Tools" },
];
function matchesHomeCategory(category: { slug: string; name: string }, filter: string) {
  const pattern = homeCategoryPatterns[filter];
  return pattern ? pattern.test(`${category.slug} ${category.name}`) : category.slug === filter;
}

export default function ProductsScreen() {
  const { products, cart, loadCatalog } = useAppStore();
  const params = useLocalSearchParams<{ category?: string }>();
  const { width: screenWidth } = useWindowDimensions();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState(typeof params.category === "string" ? params.category : "");
  const [hoveredCategory, setHoveredCategory] = useState<string | null>(null);
  const compactHeaderRef = useRef(false);
  const topBarHeight = useRef(new Animated.Value(68)).current;
  const topBarOpacity = topBarHeight.interpolate({ inputRange: [0, 68], outputRange: [0, 1], extrapolate: "clamp" });
  useFocusEffect(useCallback(() => { void loadCatalog(true); }, [loadCatalog]));
  useEffect(() => { if (typeof params.category === "string") setSelectedCategory(params.category); }, [params.category]);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const productsQuery = useCatalogProductsQuery({
    category: selectedCategory,
    search: debouncedSearch,
    initialProducts: !selectedCategory && !debouncedSearch ? products : undefined,
  });
  const queriedProducts = useMemo(() => productsQuery.data?.pages.flatMap(page => page.data) ?? [], [productsQuery.data]);
  const sourceProducts = queriedProducts.length || productsQuery.isSuccess ? queriedProducts : products;

  const visible = useMemo(() => {
    const searchWords = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return sourceProducts.filter(product => {
      const productText = `${product.name} ${product.brand?.name ?? ""} ${product.category.name}`.toLowerCase();
      return (!selectedCategory || matchesHomeCategory(product.category, selectedCategory)) && searchWords.every(word => productText.includes(word));
    });
  }, [sourceProducts, selectedCategory, search]);
  const cartCount = useMemo(() => cart.reduce((sum, line) => sum + line.quantity, 0), [cart]);
  const columns = screenWidth >= 680 ? 3 : 2;
  const cardWidth = Math.max(0, (screenWidth - 20 - 10 * (columns - 1)) / columns);
  const renderProduct = useCallback(({ item }: { item: (typeof visible)[number] }) => <ProductCard product={item} cardWidth={cardWidth} />, [cardWidth]);
  const loadNextPage = useCallback(() => {
    if (productsQuery.hasNextPage && !productsQuery.isFetchingNextPage) void productsQuery.fetchNextPage();
  }, [productsQuery.fetchNextPage, productsQuery.hasNextPage, productsQuery.isFetchingNextPage]);

  const fixedHeader = <View style={styles.stickyHeader}>
    <Animated.View style={[styles.topBar, { height: topBarHeight, opacity: topBarOpacity }]}>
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
    </Animated.View>

    <View style={styles.searchBox}>
      <SymbolView name={{ ios: "magnifyingglass", android: "search", web: "search" }} size={19} tintColor={colors.muted} />
      <TextInput value={search} onChangeText={setSearch} placeholder="Search product, brand or category" returnKeyType="search" autoCorrect={false} style={styles.searchInput} />
      {!!search && <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setSearch("")} hitSlop={8} style={styles.clearSearch}>
        <SymbolView name={{ ios: "xmark.circle.fill", android: "cancel", web: "cancel" }} size={18} tintColor={colors.muted} />
      </Pressable>}
    </View>

    <View style={styles.chips}>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: !selectedCategory }} onHoverIn={() => setHoveredCategory("all")} onHoverOut={() => setHoveredCategory(null)} onPress={() => setSelectedCategory("")} style={({ pressed }) => [styles.chip, !selectedCategory && styles.chipSelected, hoveredCategory === "all" && (selectedCategory ? styles.chipHover : styles.chipHoverSelected), pressed && styles.chipPressed]}>
        <Text style={[styles.chipText, !selectedCategory && styles.chipTextSelected]}>All products</Text>
      </Pressable>
      {categoryFilters.map(category => { const selected = selectedCategory === category.slug || Boolean(homeCategoryPatterns[category.slug]?.test(selectedCategory)); return <Pressable accessibilityRole="button" accessibilityState={{ selected }} key={category.slug} onHoverIn={() => setHoveredCategory(category.slug)} onHoverOut={() => setHoveredCategory(null)} onPress={() => setSelectedCategory(category.slug)} style={({ pressed }) => [styles.chip, selected && styles.chipSelected, hoveredCategory === category.slug && (selected ? styles.chipHoverSelected : styles.chipHover), pressed && styles.chipPressed]}>
        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{category.label}</Text>
      </Pressable>; })}
    </View>

  </View>;

  const resultHeader = useMemo(() => <View style={styles.resultRow}>
      <Text style={styles.result}>{visible.length} {visible.length === 1 ? "product" : "products"}</Text>
      <Pressable accessibilityRole="button" onPress={() => router.push("/brands")} style={({ pressed }) => [styles.brandsLink, pressed && styles.pressed]}>
        <Text style={styles.brands}>Browse brands</Text>
        <SymbolView name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }} size={13} tintColor={colors.green} />
      </Pressable>
    </View>, [visible.length]);

  return <SafeAreaView style={styles.safe} edges={["top"]}>
    {fixedHeader}
    <FlatList
      key={`products-${columns}`}
      style={styles.productsList}
      onScroll={event => {
        const offsetY = event.nativeEvent.contentOffset.y;
        const shouldCompact = compactHeaderRef.current ? offsetY > 12 : offsetY > 36;
        if (shouldCompact !== compactHeaderRef.current) {
          compactHeaderRef.current = shouldCompact;
          Animated.timing(topBarHeight, { toValue: shouldCompact ? 0 : 68, duration: 190, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
        }
      }}
      scrollEventThrottle={16}
      data={visible}
      keyExtractor={item => item.id}
      initialNumToRender={8}
      maxToRenderPerBatch={8}
      windowSize={7}
      removeClippedSubviews={Platform.OS === "android"}
      onEndReached={loadNextPage}
      onEndReachedThreshold={0.55}
      numColumns={columns}
      columnWrapperStyle={styles.productRow}
      contentContainerStyle={styles.list}
      ListHeaderComponent={resultHeader}
      renderItem={renderProduct}
      ListFooterComponent={productsQuery.isFetchingNextPage ? <ProductGridSkeleton columns={columns} count={columns * 2}/> : undefined}
      ListEmptyComponent={productsQuery.isPending ? <ProductGridSkeleton/> : <View style={styles.empty}>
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
  stickyHeader: { zIndex: 2, backgroundColor: colors.white, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E5ECE6" },
  productsList: { flex: 1 },
  list: { paddingBottom: 28 },
  topBar: { height: 68, overflow: "hidden", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingHorizontal: 16, backgroundColor: colors.white, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E5ECE6" },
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
  searchBox: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 16, marginTop: 16, paddingHorizontal: 14, borderWidth: 1, borderColor: "#D9E5DC", borderRadius: 14, backgroundColor: colors.white },
  searchInput: { flex: 1, minWidth: 0, height: 42, paddingVertical: 0, color: colors.dark, fontSize: 15, fontWeight: "700", backgroundColor: "transparent", borderWidth: 0, borderColor: "transparent", borderStyle: "solid", outlineWidth: 0, outlineColor: "transparent", outlineStyle: "solid" },
  clearSearch: { padding: 2 },
  chips: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 2, flexDirection: "row", gap: 5 },
  chip: { flex: 1, minWidth: 0, minHeight: 34, paddingHorizontal: 3, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#D9E5DC", borderRadius: 18, backgroundColor: colors.white },
  chipSelected: { borderColor: colors.green, backgroundColor: colors.green, shadowColor: colors.greenDark, shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  chipHover: { borderColor: "#98C9A4", backgroundColor: "#EAF5EC", transform: [{ scale: 1.025 }] },
  chipHoverSelected: { borderColor: "#075A37", backgroundColor: "#075A37", transform: [{ scale: 1.025 }] },
  chipPressed: { borderColor: "#075A37", backgroundColor: "#075A37" },
  chipText: { color: colors.muted, fontSize: 10, lineHeight: 12, fontWeight: "800", textAlign: "center" },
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
