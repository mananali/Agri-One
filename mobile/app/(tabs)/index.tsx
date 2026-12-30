import { AgriText as Text, AgriTextInput as TextInput } from "../../components/AgriText";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, Easing, Image, Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SymbolView } from "expo-symbols";
import { bestOffer, productImageSource, ProductCard } from "../../components/ProductCard";
import { useAppStore } from "../../src/store";
import { colors } from "../../src/theme";
import { CachedImage } from "../../components/CachedImage";
import { apiRequest, imageSource, money, type MobileHomeOfferPoster, type MobileHomeProductSections, type MobileHomeTopSelling, type Product } from "../../src/api";

const homeCategories = [
  { slug: "seeds", name: "Seeds", translation: "\u09ac\u09c0\u099c", image: require("../../assets/images/products/seed-variety.webp") },
  { slug: "fertilizers", name: "Fertilizers", translation: "\u09b8\u09be\u09b0", image: require("../../assets/images/products/fertilizer-urea.webp") },
  { slug: "pesticides", name: "Pesticides", translation: "\u0995\u09c0\u099f\u09a8\u09be\u09b6\u0995", image: require("../../assets/images/products/pesticide-hamla.webp") },
  { slug: "crop-nutrition", name: "Crop Nutrition", translation: "\u09aa\u09c1\u09b7\u09cd\u099f\u09bf", image: null },
  { slug: "equipment", name: "Agro Tools", translation: "\u0995\u09c3\u09b7\u09bf \u09af\u09a8\u09cd\u09a4\u09cd\u09b0\u09aa\u09be\u09a4\u09bf", image: null },
  { slug: "more", name: "More", translation: "\u0985\u09a8\u09cd\u09af\u09be\u09a8\u09cd\u09af", image: null, more: true },
];

const searchHintText = "Search Pesticides (\u0995\u09c0\u099f\u09a8\u09be\u09b6\u0995) \u00b7 Fertilizers (\u09b8\u09be\u09b0) \u00b7 Seeds (\u09ac\u09c0\u099c) \u00b7 ";
const homeCategoryOrder = ["seeds", "fertilizers", "pesticides", "equipment"] as const;
type HomeCategoryTile = { slug: string; name: string; translation: string; image: number | null; productImage?: string; more?: boolean };
const homeCategoryPatterns: Record<string, RegExp> = {
  seeds: /seed/i,
  fertilizers: /fertiliz|manure|crop.?nutrition|micronutrient|bio.?input|organic|plant.?growth|soil.?amend/i,
  pesticides: /pesticid|insecticid|fungicid|herbicid|crop.?protect/i,
  "crop-nutrition": /crop.?nutrition|micronutrient|bio.?input|organic|plant.?growth|soil.?amend/i,
  equipment: /equipment|tool|implement|irrigation/i,
};
function productMatchesHomeCategory(product: Product, category: string) {
  const pattern = homeCategoryPatterns[category];
  return pattern ? pattern.test(`${product.category.slug} ${product.category.name}`) : product.category.slug === category;
}

const defaultHomeProductSections: MobileHomeProductSections = {
  pesticides: { enabled: true, title: "Top Pesticide Products (\u0995\u09c0\u099f\u09a8\u09be\u09b6\u0995)", productIds: [] },
  equipment: { enabled: true, title: "Agri Tools (\u0995\u09c3\u09b7\u09bf \u09af\u09a8\u09cd\u09a4\u09cd\u09b0\u09aa\u09be\u09a4\u09bf)", productIds: [] },
  fertilizers: { enabled: true, title: "Popular Fertilizer (\u09b8\u09be\u09b0)", productIds: [] },
  seeds: { enabled: true, title: "Top Seeds (\u09ac\u09c0\u099c)", productIds: [] },
};

function homeSectionProducts(products: Product[], section: MobileHomeProductSections[keyof MobileHomeProductSections], pattern: RegExp) {
  const items = section.productIds.length ? section.productIds.map(id => products.find(product => product.id === id)).filter((product): product is Product => Boolean(product)) : products.filter(product => pattern.test(`${product.category.slug} ${product.category.name}`));
  return items.filter(product => Boolean(bestOffer(product)));
}

function RecentProductCard({ product, cardWidth }: { product: Product; cardWidth: number }) {
  const offer = bestOffer(product);
  const [hovered, setHovered] = useState(false);
  return <Pressable onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)} onPress={() => router.push({ pathname: "/product/[slug]", params: { slug: product.slug } })} style={({ pressed }) => [styles.recentCard, { width: cardWidth }, hovered && styles.recentCardHover, pressed && styles.recentCardPressed]}>
    <View style={styles.recentImageWrap}><CachedImage cachePolicy="memory-disk" source={productImageSource(product)} style={styles.recentImage} contentFit="contain" /></View>
    <View style={styles.recentCardBody}>
      <Text numberOfLines={2} style={styles.recentProductName}>{product.name}</Text>
      <Text numberOfLines={1} style={styles.recentProductPack}>{[product.packSize, product.unit].filter(Boolean).join(" ") || product.category.name}</Text>
      <Text style={styles.recentProductPrice}>{offer ? money(offer.price) : "Ask for price"}</Text>
    </View>
  </Pressable>;
}

function RecentProductSection({ title, products, emptyMessage, onSeeAll, horizontal = false }: { title: string; products: Product[]; emptyMessage: string; onSeeAll?: () => void; horizontal?: boolean }) {
  const { width } = useWindowDimensions();
  const rowWidth = Math.max(0, width - 16);
  const cardWidth = rowWidth * .44;
  const cardGap = rowWidth * .03;
  return <View style={styles.recentSection}>
    <View style={styles.recentHeading}><Text style={styles.recentTitle}>{title}</Text>{onSeeAll && <Pressable onPress={onSeeAll}><Text style={styles.recentSeeAll}>SEE ALL</Text></Pressable>}</View>
    {products.length ? horizontal ? <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.recentRow, { gap: cardGap }]}>{products.map(product => <RecentProductCard key={product.id} product={product} cardWidth={cardWidth} />)}</ScrollView> : <View style={styles.recentGridRow}>{products.map(product => <RecentProductCard key={product.id} product={product} cardWidth={cardWidth} />)}</View> : <View style={styles.recentEmpty}><Text style={styles.recentEmptyText}>{emptyMessage}</Text></View>}
  </View>;
}

function TopSellingSection({ section }: { section: MobileHomeTopSelling | null }) {
  if (!section?.enabled) return null;
  return <View style={styles.topSellingSection}>
    <View style={styles.topSellingHeading}><View style={styles.topSellingHeadingCopy}><Text style={styles.topSellingTitle}>{section.title}</Text><Text style={styles.topSellingSubtitle}>{section.subtitle}</Text></View><Pressable accessibilityRole="button" onPress={() => router.push("/(tabs)/explore")}><Text style={styles.topSellingSeeAll}>SEE ALL</Text></Pressable></View>
    {section.products.length ? <View style={styles.topSellingGrid}>{section.products.slice(0, 9).map((product, index) => <Pressable key={product.id} accessibilityRole="button" accessibilityLabel={`${index + 1}. ${product.name}`} onPress={() => router.push({ pathname: "/product/[slug]", params: { slug: product.slug } })} style={({ pressed }) => [styles.topSellingTile, pressed && styles.pressed]}><View style={styles.topSellingProductCard}><Text style={styles.topSellingRank}>{index + 1}</Text><CachedImage cachePolicy="memory-disk" source={productImageSource(product)} style={styles.topSellingImage} contentFit="contain" /><Text numberOfLines={2} style={styles.topSellingProductName}>{product.name}</Text></View></Pressable>)}</View> : <View style={styles.topSellingEmpty}><Text style={styles.topSellingEmptyText}>Products selected by Agri-One will appear here.</Text></View>}
  </View>;
}

function HomeOfferSection({ posters, onShopFertilizers }: { posters: MobileHomeOfferPoster[]; onShopFertilizers: () => void }) {
  const { width } = useWindowDimensions();
  const carouselWidth = Math.max(0, width - 32);
  const carouselHeight = carouselWidth * 170 / 420;
  const carouselRef = useRef<ScrollViewInstance | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);
    carouselRef.current?.scrollTo({ x: 0, animated: false });
  }, [posters.map(poster => poster.id).join("|")]);

  useEffect(() => {
    if (posters.length < 2) return;
    const timer = setInterval(() => {
      setActiveIndex(current => {
        const next = (current + 1) % posters.length;
        carouselRef.current?.scrollTo({ x: next * carouselWidth, animated: true });
        return next;
      });
    }, 5000);
    return () => clearInterval(timer);
  }, [posters.length, carouselWidth]);

  return <View style={styles.offerSection}>
    <View style={styles.offerHeading}><Text style={styles.offerTitle}>Today's Offers</Text>{posters.length > 1 && <Text accessibilityLabel={`Offer ${activeIndex + 1} of ${posters.length}`} style={styles.offerProgress}>{activeIndex + 1} / {posters.length}</Text>}</View>
    {posters.length ? <ScrollView ref={carouselRef} horizontal pagingEnabled nestedScrollEnabled showsHorizontalScrollIndicator={false} style={[styles.offerCarousel, { width: carouselWidth, height: carouselHeight }]} onMomentumScrollEnd={event => setActiveIndex(Math.min(posters.length - 1, Math.round(event.nativeEvent.contentOffset.x / carouselWidth)))} accessibilityLabel="Today's offer posters; swipe to see more">
      {posters.map(poster => <View key={poster.id} style={{ width: carouselWidth, height: carouselHeight }}><CachedImage cachePolicy="memory-disk" source={imageSource(poster.imageUrl)} style={styles.offerImage} contentFit="contain" /></View>)}
    </ScrollView> : <View style={styles.promoWrap}><View style={styles.promoCard}><View style={styles.promoGlow} /><View style={styles.promoCopy}><Text style={styles.promoKicker}>GROW WITH CONFIDENCE</Text><Text style={styles.promoTitle}>The right nutrition for every season.</Text><Text style={styles.promoCaption}>Explore trusted crop nutrition</Text><Pressable onPress={onShopFertilizers} style={styles.promoButton}><Text style={styles.promoButtonText}>SHOP FERTILIZERS</Text></Pressable></View><Image source={require("../../assets/images/products/fertilizer-urea.webp")} style={styles.promoProduct} resizeMode="contain" /><SymbolView name={{ ios: "leaf.fill", android: "eco", web: "eco" }} size={21} tintColor="#C7E550" style={styles.promoLeaf} /></View></View>}
    {posters.length > 1 && <View style={styles.offerDots}>{posters.map((poster, index) => <View key={poster.id} style={[styles.offerDot, index === activeIndex && styles.offerDotActive]} />)}</View>}
  </View>;
}

export default function ShopScreen() {
  const { products, categories, promotions, notifications, markNotificationRead, loadingCatalog, catalogError, loadCatalog } = useAppStore();
  const liveHomeCategories = useMemo(() => homeCategoryOrder.flatMap((slug): HomeCategoryTile[] => {
    const pattern = homeCategoryPatterns[slug];
    const category = categories.find((item) => pattern ? pattern.test(`${item.slug} ${item.name}`) : item.slug === slug);
    if (!category) return [];
    const tile = homeCategories.find((item) => item.slug === slug && !item.more);
    const productImage = products.find((product) => product.category.slug === category.slug && product.imageUrl)?.imageUrl ?? undefined;
    return [{ slug, name: tile?.name ?? category.name, translation: tile?.translation ?? "", image: tile?.image ?? null, productImage }];
  }), [categories, products]);
  const { width: screenWidth } = useWindowDimensions();
  const categoryColumns = screenWidth < 360 ? 2 : 4;
  const params = useLocalSearchParams<{ search?: string; category?: string }>();
  const [search, setSearch] = useState(typeof params.search === "string" ? params.search : "");
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchHintWidth, setSearchHintWidth] = useState(0);
  const searchHintX = useRef(new Animated.Value(0)).current;
  const [selectedCategory, setSelectedCategory] = useState(typeof params.category === "string" ? params.category : "");
  const [hoveredCategory, setHoveredCategory] = useState<string | null>(null);
  const [topSelling, setTopSelling] = useState<MobileHomeTopSelling | null>(null);
  const [productSections, setProductSections] = useState<MobileHomeProductSections>(defaultHomeProductSections);
  const [offerPosters, setOfferPosters] = useState<MobileHomeOfferPoster[]>([]);
  const [homeCategoryImages, setHomeCategoryImages] = useState<Record<string, string>>({});
  const [showNotifications, setShowNotifications] = useState(false);
  const lastHomeRefresh = useRef(0);
  const unreadCount = notifications.filter(item => !item.readAt).length;
  useEffect(() => {
    if (!searchHintWidth) return;
    let active = true;
    const distance = searchHintWidth;
    const scrollOnce = () => {
      searchHintX.setValue(0);
      Animated.timing(searchHintX, { toValue: -distance, duration: Math.max(10000, distance * 24), easing: Easing.linear, useNativeDriver: false }).start(({ finished }) => {
        if (finished && active) scrollOnce();
      });
    };
    scrollOnce();
    return () => { active = false; searchHintX.stopAnimation(); };
  }, [searchHintWidth, searchHintX]);
  useEffect(() => { if (typeof params.search === "string") setSearch(params.search); }, [params.search]);
  useEffect(() => { if (typeof params.category === "string") setSelectedCategory(params.category); }, [params.category]);

  useFocusEffect(useCallback(() => {
    if (Date.now() - lastHomeRefresh.current < 120_000) {
      void loadCatalog(true);
      return;
    }
    lastHomeRefresh.current = Date.now();
    let active = true;
    const refreshTopSelling = () => { void apiRequest<MobileHomeTopSelling>("/catalog/homepage/top-selling").then(section => { if (active) setTopSelling(section); }).catch(() => undefined); };
    const refreshProductSections = () => { void apiRequest<MobileHomeProductSections>("/catalog/homepage/product-sections").then(sections => { if (active) setProductSections(sections); }).catch(() => undefined); };
    const refreshOfferPosters = () => { void apiRequest<MobileHomeOfferPoster[]>("/catalog/home-offer-posters").then(posters => { if (active) setOfferPosters(posters); }).catch(() => undefined); };
    const refreshHomeCategoryImages = () => { void apiRequest<Record<string, string | null>>("/catalog/home-category-cards").then(cards => { if (active) setHomeCategoryImages(Object.fromEntries(Object.entries(cards).filter((entry): entry is [string, string] => typeof entry[1] === "string"))); }).catch(() => undefined); };
    const refreshHome = () => { refreshTopSelling(); refreshProductSections(); refreshOfferPosters(); refreshHomeCategoryImages(); };
    refreshHome();
    void loadCatalog(true);
    const timer = setInterval(refreshHome, 120_000);
    return () => { active = false; clearInterval(timer); };
  }, [loadCatalog]));
  const filteredProducts = useMemo(() => products.filter(product => (!selectedCategory || productMatchesHomeCategory(product, selectedCategory)) && `${product.name} ${product.brand?.name ?? ""} ${product.category.name}`.toLowerCase().includes(search.trim().toLowerCase())), [products, selectedCategory, search]);
  const visibleDeals = useMemo(() => [...filteredProducts].sort((a, b) => {
    const aDiscount = bestOffer(a)?.mrp ? Number(bestOffer(a)?.mrp) - Number(bestOffer(a)?.price) : 0;
    const bDiscount = bestOffer(b)?.mrp ? Number(bestOffer(b)?.mrp) - Number(bestOffer(b)?.price) : 0;
    return bDiscount - aDiscount;
  }), [filteredProducts]);
  const dealsViewportWidth = Math.max(0, screenWidth - 16);
  const dealCardWidth = Math.min(300, dealsViewportWidth * .44);
  const dealCardGap = dealsViewportWidth * .03;
  const categorySlugFor = (slug: string) => {
    return slug;
  };
  const pesticideProducts = useMemo(() => homeSectionProducts(products, productSections.pesticides, /pesticid|insecticid|fungicid|herbicid|crop.?protect/i), [products, productSections.pesticides]);
  const equipmentProducts = useMemo(() => homeSectionProducts(products, productSections.equipment, /equipment|tool|implement/i), [products, productSections.equipment]);
  const fertilizerProducts = useMemo(() => homeSectionProducts(products, productSections.fertilizers, /fertiliz|manure/i), [products, productSections.fertilizers]);
  const seedProducts = useMemo(() => homeSectionProducts(products, productSections.seeds, /seed/i), [products, productSections.seeds]);
  const openHomeCategory = (tile: HomeCategoryTile) => {
    if (tile.more) { router.push("/categories"); return; }
    router.push({ pathname: "/category/[slug]", params: { slug: tile.slug } });
  };

  return <SafeAreaView style={styles.safe} edges={["top"]}>
    <StatusBar style="light" />
    <View style={styles.fixedHomeHeader}>
      <View style={styles.hero}>
        <View style={styles.brandRow}>
          <View style={styles.brandLockup}>
            <Image accessible accessibilityLabel="Agri-One logo" source={require("../../assets/images/agri-one-logo-transparent.png")} resizeMode="contain" style={styles.headerLogo} />
            <View style={styles.brandCopy}>
              <View style={styles.brandNamePlate}>
                <Text variant="brand" accessibilityLabel="Agri-One" style={styles.brandName}><Text variant="brand" style={styles.brandNameAgri}>Agri-</Text><Text variant="brand" style={styles.brandNameOneO}>O</Text><Text variant="brand" style={styles.brandNameOneN}>n</Text><Text variant="brand" style={styles.brandNameOneE}>e</Text></Text>
              </View>
              <Text style={styles.brandSubtitle}>Retailer Wholesale App</Text>
            </View>
          </View>
          <View style={styles.headerActions}>
            <Pressable accessibilityRole="button" accessibilityLabel={"Notifications, " + unreadCount + " unread"} onPress={() => setShowNotifications(value => !value)} style={styles.notificationButton}><SymbolView name={{ ios: "bell.fill", android: "notifications", web: "notifications" }} size={27} tintColor="#FFFFFF" />{unreadCount > 0 && <View style={styles.notificationBadge}><Text style={styles.notificationBadgeText}>{unreadCount > 9 ? "9+" : unreadCount}</Text></View>}</Pressable>
            <View style={styles.headerDivider} />
            <Pressable accessibilityRole="button" accessibilityLabel="Open profile" onPress={() => router.push("/(tabs)/account")} style={styles.profileButton}><SymbolView name={{ ios: "person.crop.circle.fill", android: "account_circle", web: "account_circle" }} size={38} tintColor="#FFFFFF" /></Pressable>
          </View>
        </View>
        <View style={styles.searchRow}>
          <View style={styles.searchBox}><SymbolView name={{ ios: "magnifyingglass", android: "search", web: "search" }} size={25} tintColor="#171717" /><View style={styles.searchInputWrap}><TextInput placeholder="" placeholderTextColor="#999999" value={search} onChangeText={setSearch} onFocus={() => setSearchFocused(true)} onBlur={() => setSearchFocused(false)} style={styles.searchInput} returnKeyType="search" />{!search && !searchFocused && <View pointerEvents="none" style={styles.searchHintViewport}><Animated.View style={[styles.searchHintTrack, { transform: [{ translateX: searchHintX }] }]}><Text numberOfLines={1} onLayout={event => { const width = event.nativeEvent.layout.width; if (width && width !== searchHintWidth) setSearchHintWidth(width); }} style={styles.searchHint}>{searchHintText}</Text><Text numberOfLines={1} style={styles.searchHint}>{searchHintText}</Text></Animated.View></View>}</View>{!!search && <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setSearch("")}><Text style={styles.clearSearch}>x</Text></Pressable>}<SymbolView name={{ ios: "mic.fill", android: "mic", web: "mic" }} size={25} tintColor="#171717" /></View>
        </View>
      </View>
    </View>
    <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={loadingCatalog} onRefresh={loadCatalog} tintColor={colors.green} />} contentContainerStyle={styles.page}>
      <View style={styles.categoryGrid}>{liveHomeCategories.map(tile => {
        const active = selectedCategory === categorySlugFor(tile.slug);
        const categoryImage = homeCategoryImages[tile.slug] ? imageSource(homeCategoryImages[tile.slug]) : tile.image ?? imageSource(tile.productImage);
        return <Pressable key={tile.slug} accessibilityRole="button" accessibilityLabel={"Shop " + tile.name} onHoverIn={() => setHoveredCategory(tile.slug)} onHoverOut={() => setHoveredCategory(null)} onPress={() => openHomeCategory(tile)} style={({ pressed }) => [styles.categoryCard, { width: Math.min(190, (screenWidth - 48) / categoryColumns) }, active && styles.categoryCardActive, hoveredCategory === tile.slug && styles.categoryCardHover, pressed && styles.categoryCardPressed]}>
          <View style={styles.categoryImage}>{categoryImage ? <CachedImage cachePolicy="memory-disk" source={categoryImage} style={styles.categoryPhotoImage} contentFit="contain" /> : tile.slug === "equipment" ? <SymbolView name={{ ios: "wrench.and.screwdriver.fill", android: "handyman", web: "handyman" }} size={48} tintColor="#3F6945" /> : <SymbolView name={{ ios: "leaf.fill", android: "eco", web: "eco" }} size={48} tintColor="#48A82F" />}</View>
          <Text numberOfLines={1} style={[styles.categoryName, (hoveredCategory === tile.slug || active) && styles.categoryNameHovered]}>{tile.name}</Text>{!!tile.translation && <Text numberOfLines={1} style={[styles.categoryTranslation, (hoveredCategory === tile.slug || active) && styles.categoryTranslationHovered]}>({tile.translation})</Text>}
        </Pressable>;
      })}</View>
      {showNotifications && notifications.filter(item => !item.readAt).slice(0, 3).map(item => <Pressable key={item.id} onPress={() => void markNotificationRead(item.notification.id)} style={styles.notificationCard}><Text style={styles.notificationTitle}>{item.notification.title}</Text><Text style={styles.notificationBody}>{item.notification.body}</Text></Pressable>)}
      <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Special Deals</Text><Pressable onPress={() => router.push("/(tabs)/explore")}><Text style={styles.seeAll}>SEE ALL</Text></Pressable></View>
      {loadingCatalog && products.length === 0 ? <ActivityIndicator style={styles.loader} color={colors.green} /> : visibleDeals.length ? <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.productCarousel, { gap: dealCardGap }]}>{visibleDeals.map(product => <ProductCard key={product.id} product={product} cardWidth={dealCardWidth} />)}</ScrollView> : <View style={styles.empty}><Text style={styles.emptyTitle}>No products found</Text><Text style={styles.emptyCopy}>Try another search or category.</Text></View>}
      {!!catalogError && <Text style={styles.catalogNote}>{catalogError}</Text>}
      <HomeOfferSection posters={offerPosters} onShopFertilizers={() => setSelectedCategory(categories.find(category => category.slug === "fertilizers")?.slug ?? "")}/>
      {promotions.map(promotion => <Pressable key={promotion.id} onPress={() => router.push("/schemes")} style={styles.promotionCard}><Text style={styles.promotionTitle}>{promotion.title}</Text><Text style={styles.promotionBody}>{promotion.body}</Text><Text style={styles.promotionDate}>Offer valid until {new Date(promotion.endsAt).toLocaleDateString("en-IN")}</Text></Pressable>)}
      {productSections.pesticides.enabled && <RecentProductSection title={productSections.pesticides.title} products={pesticideProducts} emptyMessage="Pesticide products will appear here." onSeeAll={() => router.push({ pathname: "/(tabs)/explore", params: { category: categorySlugFor("pesticides") } })} horizontal />}
      {productSections.equipment.enabled && <RecentProductSection title={productSections.equipment.title} products={equipmentProducts} emptyMessage="Agri tools will appear here." onSeeAll={() => router.push({ pathname: "/(tabs)/explore", params: { category: categorySlugFor("equipment") } })} horizontal />}
      {productSections.fertilizers.enabled && <RecentProductSection title={productSections.fertilizers.title} products={fertilizerProducts} emptyMessage="Fertilizer products will appear here." onSeeAll={() => router.push({ pathname: "/(tabs)/explore", params: { category: categorySlugFor("fertilizers") } })} horizontal />}
      {productSections.seeds.enabled && <RecentProductSection title={productSections.seeds.title} products={seedProducts} emptyMessage="Seed products will appear here." onSeeAll={() => router.push({ pathname: "/(tabs)/explore", params: { category: categorySlugFor("seeds") } })} horizontal />}
      <TopSellingSection section={topSelling} />
      <Pressable onPress={() => router.push("/(tabs)/explore")} style={styles.recommendation}><View><Text style={styles.recommendationTitle}>Find products for your store</Text><Text style={styles.recommendationCopy}>Browse seeds, crop care, and more.</Text></View><Text style={styles.recommendationArrow}>{"\u203a"}</Text></Pressable>
      <View style={styles.footerBrand}><Text style={styles.footerBrandText}>Agri-One {"\u00b7"} Smart Farming Solutions</Text></View>
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FFFFFF" }, fixedHomeHeader: { zIndex: 2, backgroundColor: colors.greenDark, shadowColor: colors.shadow, shadowOpacity: .07, shadowRadius: 7, shadowOffset: { width: 0, height: 2 }, elevation: 2 }, scroll: { flex: 1, backgroundColor: "#FFFFFF" }, page: { paddingBottom: 16, backgroundColor: "#FFFFFF" },
  hero: { paddingHorizontal: 18, paddingTop: 1, paddingBottom: 4, backgroundColor: colors.greenDark }, brandRow: { minHeight: 58, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, brandLockup: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 9 }, headerLogo: { width: 52, height: 44 }, brandCopy: { minWidth: 0, flexShrink: 1, gap: 2 }, brandNamePlate: { alignSelf: "flex-start" }, brandName: { fontSize: 32, lineHeight: 38, fontWeight: "800", letterSpacing: -.35 }, brandNameAgri: { color: "#FFFFFF" }, brandNameOneO: { color: "#F5A13A" }, brandNameOneN: { color: "#F27B27" }, brandNameOneE: { color: "#E85D21" }, brandSubtitle: { flexShrink: 1, color: "#FFFFFF", fontSize: 9, fontStyle: "italic", fontWeight: "800", lineHeight: 12 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 7 }, notificationButton: { width: 34, height: 38, alignItems: "center", justifyContent: "center", position: "relative" }, notificationBadge: { position: "absolute", right: -1, top: 0, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "#E83E4C" }, notificationBadgeText: { color: "#FFFFFF", fontSize: 10, fontWeight: "900" }, headerDivider: { width: 1, height: 31, backgroundColor: "#A7C8A5", opacity: .55 }, profileButton: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  searchRow: { marginTop: 4, flexDirection: "row", alignItems: "center" }, searchBox: { flex: 1, height: 44, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", gap: 11, borderRadius: 25, backgroundColor: "#FFFFFF", shadowColor: colors.shadow, shadowOpacity: .06, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 1 }, searchInputWrap: { flex: 1, height: "100%", justifyContent: "center", position: "relative" }, searchInput: { width: "100%", height: "100%", paddingVertical: 0, color: "#303631", fontSize: 15, backgroundColor: "transparent", borderWidth: 0, borderColor: "transparent", borderStyle: "solid", outlineWidth: 0, outlineColor: "transparent", outlineStyle: "solid" }, searchHintViewport: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, overflow: "hidden", justifyContent: "center" }, searchHintTrack: { position: "absolute", left: 0, flexDirection: "row", alignItems: "center" }, searchHint: { color: "#999999", fontSize: 15, fontWeight: "500", lineHeight: 20, flexShrink: 0 }, clearSearch: { paddingHorizontal: 3, color: colors.muted, fontSize: 22 }, pressed: { opacity: .82 },
  notificationCard: { marginHorizontal: 16, marginTop: 8, padding: 13, borderWidth: 1, borderColor: colors.green, borderRadius: 12, backgroundColor: "#FFFFFF" }, notificationTitle: { color: colors.dark, fontSize: 13, fontWeight: "800" }, notificationBody: { marginTop: 4, color: colors.muted, fontSize: 11 },
  categoryGrid: { marginTop: 12, paddingHorizontal: 12, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8, backgroundColor: colors.white }, categoryCard: { height: 110, paddingHorizontal: 3, paddingTop: 5, paddingBottom: 6, alignItems: "center", justifyContent: "flex-end", borderRadius: 14, borderWidth: 1, borderColor: "#C9E2CE", backgroundColor: "#F7FAF7", shadowColor: colors.shadow, shadowOpacity: .08, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 1 }, categoryCardActive: { borderColor: "#AED8B5", backgroundColor: "#EDF7EF" }, categoryCardHover: { zIndex: 2, borderColor: "#A1CFAB", backgroundColor: "#E7F4E9", shadowOpacity: .18, shadowRadius: 9, elevation: 4, transform: [{ scale: 1.035 }] }, categoryCardPressed: { opacity: 1, borderColor: "#A5D2AE", backgroundColor: "#E3F1E5", transform: [{ scale: 1.01 }] }, categoryImage: { flex: 1, width: "100%", alignItems: "center", justifyContent: "center" }, categoryPhotoImage: { width: "68%", height: "68%" }, moreIconCircle: { width: 55, height: 55, alignItems: "center", justifyContent: "center", borderRadius: 28, backgroundColor: "#20B72D" }, categoryName: { maxWidth: "100%", color: "#15552D", fontSize: 11, lineHeight: 14, fontWeight: "900", textAlign: "center" }, categoryNameHovered: { color: "#12643C" }, categoryTranslation: { maxWidth: "100%", color: "#545B55", fontSize: 10, lineHeight: 13, fontWeight: "700", textAlign: "center" }, categoryTranslationHovered: { color: "#4C7559" },
  offerSection: { marginTop: 16 }, offerHeading: { marginBottom: 10, paddingHorizontal: 17, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, offerTitle: { color: colors.dark, fontSize: 20, fontWeight: "900", letterSpacing: -.35 }, offerProgress: { color: colors.green, fontSize: 11, fontWeight: "800" }, offerCarousel: { marginHorizontal: 16, overflow: "hidden", borderRadius: 17, borderWidth: 1, borderColor: "#4FA52D", backgroundColor: "#F1F7EF" }, offerImage: { width: "100%", height: "100%" }, offerDots: { marginTop: 8, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 5 }, offerDot: { width: 6, height: 6, borderRadius: 4, backgroundColor: "#C9DCCB" }, offerDotActive: { width: 16, backgroundColor: colors.green }, promoWrap: { marginHorizontal: 16 }, promotionCard: { marginHorizontal: 16, marginTop: 10, padding: 15, borderRadius: 14, backgroundColor: colors.green }, promotionTitle: { color: "#FFFFFF", fontSize: 15, fontWeight: "900" }, promotionBody: { marginTop: 4, color: "#EFF9F0", fontSize: 12 }, promotionDate: { marginTop: 6, color: "#D9F0DC", fontSize: 10 },
  recentSection: { marginTop: 18 }, recentHeading: { marginBottom: 10, paddingHorizontal: 17, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, recentTitle: { flexShrink: 1, color: "#171B19", fontSize: 20, fontWeight: "900", letterSpacing: -.4 }, recentSeeAll: { marginLeft: 8, flexShrink: 0, color: colors.green, fontSize: 11, fontWeight: "900", letterSpacing: .6 }, recentRow: { marginHorizontal: 8, flexDirection: "row", paddingBottom: 5 }, recentGridRow: { marginHorizontal: 8, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12, paddingBottom: 5 }, recentCard: { width: "48.4%", overflow: "hidden", borderWidth: 1, borderColor: colors.line, borderRadius: 15, backgroundColor: colors.white }, recentCardHover: { zIndex: 2, borderColor: colors.green, shadowColor: colors.shadow, shadowOpacity: .14, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 4, transform: [{ scale: 1.02 }] }, recentCardPressed: { opacity: .94, transform: [{ scale: .985 }] }, recentImageWrap: { height: 96, padding: 3, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface }, recentImage: { width: "100%", height: "100%" }, recentCardBody: { paddingHorizontal: 10, paddingTop: 6, paddingBottom: 8 }, recentProductName: { minHeight: 34, color: "#181D1A", fontSize: 12, lineHeight: 16, fontWeight: "800", textTransform: "uppercase" }, recentProductPack: { marginTop: 3, color: "#7D877F", fontSize: 9 }, recentProductPrice: { marginTop: 5, color: "#111714", fontSize: 16, fontWeight: "900" }, recentEmpty: { marginHorizontal: 16, padding: 14, borderRadius: 13, borderWidth: 1, borderColor: "#DCEBDD", backgroundColor: colors.white }, recentEmptyText: { color: colors.muted, fontSize: 11, fontWeight: "600" },
  topSellingSection: { marginHorizontal: 16, marginTop: 18, padding: 14, borderRadius: 19, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, shadowColor: colors.shadow, shadowOpacity: .04, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 1 }, topSellingHeading: { marginBottom: 13, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }, topSellingHeadingCopy: { flex: 1 }, topSellingTitle: { color: colors.dark, fontSize: 20, fontWeight: "900", letterSpacing: -.35 }, topSellingSubtitle: { marginTop: 4, color: colors.muted, fontSize: 11, fontWeight: "600" }, topSellingSeeAll: { paddingHorizontal: 5, color: colors.green, fontSize: 11, fontWeight: "900", letterSpacing: .5 }, topSellingGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 9 }, topSellingTile: { width: "31.8%", aspectRatio: 1, padding: 6, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white }, topSellingProductCard: { flex: 1, position: "relative", overflow: "hidden", alignItems: "center", justifyContent: "flex-end", paddingHorizontal: 5, paddingBottom: 7, borderRadius: 11, backgroundColor: "#FFFFFF" }, topSellingRank: { position: "absolute", zIndex: 1, left: 4, top: -11, color: "#B8D8C1", fontSize: 59, lineHeight: 68, fontWeight: "900" }, topSellingImage: { width: "82%", height: "62%", marginTop: 7, zIndex: 2 }, topSellingProductName: { width: "100%", minHeight: 31, marginTop: 3, color: colors.dark, fontSize: 10, lineHeight: 13, fontWeight: "900", textAlign: "center" }, topSellingEmpty: { padding: 13, borderRadius: 12, backgroundColor: colors.surface }, topSellingEmptyText: { color: colors.muted, fontSize: 11, textAlign: "center" },
  promoCard: { height: 148, overflow: "hidden", flexDirection: "row", alignItems: "center", borderRadius: 17, backgroundColor: "#146A20", borderWidth: 1, borderColor: "#4FA52D" }, promoCardSecond: { marginTop: 10, backgroundColor: "#075B43", borderColor: "#168263" }, promoGlow: { position: "absolute", width: 260, height: 260, left: -120, top: -150, borderRadius: 140, backgroundColor: "#339F20", opacity: .8 }, promoCopy: { zIndex: 2, width: "63%", paddingLeft: 15, paddingVertical: 10 }, promoKicker: { color: "#F6DC38", fontSize: 8, fontWeight: "900", letterSpacing: .7 }, promoTitle: { marginTop: 5, color: colors.white, fontSize: 16, lineHeight: 19, fontWeight: "900" }, promoCaption: { marginTop: 4, color: "#E5F4DC", fontSize: 9, fontWeight: "700" }, promoButton: { alignSelf: "flex-start", marginTop: 8, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 7, backgroundColor: "#F3D927" }, promoButtonText: { color: "#16431A", fontSize: 8, fontWeight: "900", letterSpacing: .25 }, promoProduct: { position: "absolute", right: 3, bottom: 1, width: "40%", height: "90%", borderRadius: 10 }, promoLeaf: { position: "absolute", top: 9, right: 12, color: "#C7E550", fontSize: 21 },
  sectionHeader: { marginTop: 16, marginBottom: 10, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, sectionTitle: { color: "#173B28", fontSize: 19, fontWeight: "900", letterSpacing: -.3, textTransform: "capitalize" }, seeAll: { color: colors.green, fontSize: 11, fontWeight: "900", letterSpacing: .6 }, productCarousel: { marginHorizontal: 8, flexDirection: "row", paddingBottom: 5 },
  loader: { marginVertical: 35 }, empty: { marginHorizontal: 17, padding: 20, borderRadius: 14, backgroundColor: colors.white }, emptyTitle: { color: colors.dark, fontSize: 14, fontWeight: "800" }, emptyCopy: { marginTop: 4, color: colors.muted, fontSize: 11 }, catalogNote: { marginHorizontal: 17, marginTop: 8, color: colors.muted, fontSize: 10 }, recommendation: { minHeight: 75, marginHorizontal: 16, marginTop: 17, paddingHorizontal: 15, borderWidth: 1, borderColor: "#064A30", borderRadius: 14, backgroundColor: "#075B3A", flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, recommendationTitle: { color: "#FFFFFF", fontSize: 14, fontWeight: "900" }, recommendationCopy: { marginTop: 4, color: "#D9F0E1", fontSize: 10 }, recommendationArrow: { color: "#FFFFFF", fontSize: 30 }, footerBrand: { paddingTop: 16, alignItems: "center" }, footerBrandText: { color: "#89958C", fontSize: 9, fontWeight: "700" },
});
