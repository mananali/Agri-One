import { AgriText as Text, AgriTextInput as TextInput } from "../../components/AgriText";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, Platform, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { bestOffer, productImageSource } from "../../components/ProductCard";
import { money, type Product } from "../../src/api";
import { useAppStore } from "../../src/store";
import { colors } from "../../src/theme";
import { CachedImage } from "../../components/CachedImage";
import { useCatalogProductsQuery } from "../../src/catalog-query";
import { ProductGridSkeleton } from "../../components/ProductGridSkeleton";

const categoryDetails: Record<string, { title: string; translation: string; pattern: RegExp }> = {
  seeds: { title: "Seeds", translation: "\u09ac\u09c0\u099c", pattern: /seed/i },
  fertilizers: { title: "Fertilizers", translation: "\u09b8\u09be\u09b0", pattern: /fertiliz|manure|crop.?nutrition|micronutrient|bio.?input|organic|plant.?growth|soil.?amend/i },
  pesticides: { title: "Pesticides", translation: "\u0995\u09c0\u099f\u09a8\u09be\u09b6\u0995", pattern: /pesticid|insecticid|fungicid|herbicid|crop.?protect/i },
  equipment: { title: "Agro Tools", translation: "\u0995\u09c3\u09b7\u09bf \u09af\u09a8\u09cd\u09a4\u09cd\u09b0\u09aa\u09be\u09a4\u09bf", pattern: /equipment|tool|implement|irrigation/i },
};

export default function CategoryProductsScreen() {
  const { slug = "seeds" } = useLocalSearchParams<{ slug?: string }>();
  const detail = categoryDetails[slug] ?? { title: slug.replace(/-/g, " "), translation: "", pattern: new RegExp(slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") };
  const { products, cart, loadingCatalog, loadCatalog } = useAppStore();
  const { width } = useWindowDimensions();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const localCategoryProducts = useMemo(() => products.filter(product =>
    detail.pattern.test(`${product.category.slug} ${product.category.name}`) &&
    `${product.name} ${product.brand?.name ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()),
  ), [products, detail.pattern, search]);
  const productsQuery = useCatalogProductsQuery({ category: slug, search: debouncedSearch, initialProducts: products.filter(product => detail.pattern.test(`${product.category.slug} ${product.category.name}`)) });
  const queriedProducts = useMemo(() => productsQuery.data?.pages.flatMap(page => page.data) ?? [], [productsQuery.data]);
  const categoryProducts = useMemo(() => (queriedProducts.length || productsQuery.isSuccess ? queriedProducts : localCategoryProducts).filter(product =>
    detail.pattern.test(`${product.category.slug} ${product.category.name}`) &&
    `${product.name} ${product.brand?.name ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()),
  ), [detail.pattern, localCategoryProducts, productsQuery.isSuccess, queriedProducts, search]);
  const columns = width < 380 ? 2 : 3;
  const cardWidth = Math.max(0, (width - 40) / columns);
  const loadNextPage = useCallback(() => {
    if (productsQuery.hasNextPage && !productsQuery.isFetchingNextPage) void productsQuery.fetchNextPage();
  }, [productsQuery.fetchNextPage, productsQuery.hasNextPage, productsQuery.isFetchingNextPage]);
  const renderProduct = useCallback(({ item }: { item: Product }) => {
    const offer = bestOffer(item);
    return <Pressable accessibilityRole="button" accessibilityLabel={`View ${item.name}`} onPress={() => router.push({ pathname: "/product/[slug]", params: { slug: item.slug } })} style={({ pressed }) => [styles.productCard, { width: cardWidth }, pressed && styles.pressed]}>
      <Text numberOfLines={2} style={styles.productName}>{item.name}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.price}>{offer ? money(offer.price) : "Price on request"}</Text>
      <CachedImage cachePolicy="memory-disk" source={productImageSource(item)} style={styles.productImage} resizeMode="contain" />
    </Pressable>;
  }, [cardWidth]);

  useFocusEffect(useCallback(() => { void loadCatalog(true); }, [loadCatalog]));
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  return <SafeAreaView style={styles.safe} edges={["top"]}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} hitSlop={10} style={styles.backButton}>
        <SymbolView name={{ ios: "chevron.left", android: "arrow_back", web: "arrow_back" }} size={23} tintColor="#353B36" />
      </Pressable>
      <View style={styles.titleWrap}>
        <Text numberOfLines={1} style={styles.title}>{detail.title}</Text>
        {!!detail.translation && <Text style={styles.translation}>({detail.translation})</Text>}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={searchOpen ? "Close search" : "Search products"} onPress={() => { setSearchOpen(value => !value); setSearch(""); }} hitSlop={8} style={styles.headerIcon}>
        <SymbolView name={{ ios: "magnifyingglass", android: "search", web: "search" }} size={24} tintColor="#303631" />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open cart, ${cartCount} items`} onPress={() => router.push("/(tabs)/cart")} hitSlop={7} style={styles.headerIcon}>
        <SymbolView name={{ ios: "cart.fill", android: "shopping_cart", web: "shopping_cart" }} size={25} tintColor="#303631" />
        {cartCount > 0 && <View style={styles.cartBadge}><Text style={styles.cartBadgeText}>{cartCount > 99 ? "99+" : cartCount}</Text></View>}
      </Pressable>
    </View>
    {searchOpen && <View style={styles.searchBox}>
      <SymbolView name={{ ios: "magnifyingglass", android: "search", web: "search" }} size={18} tintColor={colors.muted} />
      <TextInput autoFocus value={search} onChangeText={setSearch} placeholder={`Search ${detail.title.toLowerCase()}`} returnKeyType="search" style={styles.searchInput} />
      {!!search && <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setSearch("")}><Text style={styles.clearSearch}>\u00D7</Text></Pressable>}
    </View>}
    <FlatList
      key={`category-grid-${columns}`}
      data={categoryProducts}
      keyExtractor={item => item.id}
      numColumns={columns}
      columnWrapperStyle={styles.row}
      contentContainerStyle={styles.grid}
      showsVerticalScrollIndicator={false}
      initialNumToRender={9}
      maxToRenderPerBatch={9}
      windowSize={7}
      removeClippedSubviews={Platform.OS === "android"}
      onEndReached={loadNextPage}
      onEndReachedThreshold={0.55}
      ListFooterComponent={productsQuery.isFetchingNextPage ? <ProductGridSkeleton columns={columns} count={columns}/> : undefined}
      renderItem={renderProduct}
      ListEmptyComponent={productsQuery.isPending || loadingCatalog ? <ProductGridSkeleton columns={columns}/> : <View style={styles.empty}><Text style={styles.emptyTitle}>{search ? "No matching products" : `No ${detail.title.toLowerCase()} available`}</Text><Text style={styles.emptyCopy}>Products added to this category will appear here.</Text></View>}
    />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F7F8F8" },
  header: { minHeight: 58, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#FFFFFF", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E5E8E6" },
  backButton: { width: 28, height: 42, alignItems: "center", justifyContent: "center" },
  titleWrap: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "baseline", gap: 7 },
  title: { color: "#202421", fontSize: 21, fontWeight: "700" },
  translation: { color: "#68716B", fontSize: 13, fontWeight: "500" },
  headerIcon: { width: 37, height: 42, alignItems: "center", justifyContent: "center", position: "relative" },
  cartBadge: { position: "absolute", top: 0, right: -1, minWidth: 17, height: 17, paddingHorizontal: 4, alignItems: "center", justifyContent: "center", borderRadius: 9, backgroundColor: "#E88A18" },
  cartBadgeText: { color: "#FFFFFF", fontSize: 9, fontWeight: "900" },
  searchBox: { height: 44, marginHorizontal: 12, marginTop: 10, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: "#DDE4DE", borderRadius: 10, backgroundColor: "#FFFFFF" },
  searchInput: { flex: 1, height: 42, color: colors.dark, fontSize: 14 },
  clearSearch: { paddingHorizontal: 3, color: colors.muted, fontSize: 22 },
  grid: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 24 },
  row: { justifyContent: "space-between", marginBottom: 12 },
  productCard: { height: 164, paddingHorizontal: 8, paddingTop: 15, paddingBottom: 8, alignItems: "center", borderWidth: 1, borderColor: "#E7E9E8", borderRadius: 15, backgroundColor: "#FFFFFF", shadowColor: "#202820", shadowOpacity: 0.035, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  productName: { width: "100%", minHeight: 39, color: "#292D2B", fontSize: 14, lineHeight: 19, fontWeight: "600", textAlign: "center" },
  price: { maxWidth: "100%", marginTop: 1, color: "#8A3D2D", fontSize: 17, lineHeight: 22, fontWeight: "800", textAlign: "center" },
  productImage: { width: "76%", height: 63, marginTop: "auto" },
  pressed: { opacity: 0.8, transform: [{ scale: 0.985 }] },
  loader: { marginTop: 46 },
  empty: { paddingHorizontal: 24, paddingTop: 48, alignItems: "center" },
  emptyTitle: { color: colors.dark, fontSize: 16, fontWeight: "800", textAlign: "center" },
  emptyCopy: { marginTop: 6, color: colors.muted, fontSize: 12, textAlign: "center" },
});
