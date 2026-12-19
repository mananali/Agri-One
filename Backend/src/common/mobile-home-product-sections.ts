export const MOBILE_HOME_PRODUCT_SECTIONS_SETTING_KEY = 'mobile.home.product-sections';
export const MOBILE_HOME_PRODUCT_SECTION_KEYS = ['pesticides', 'equipment', 'fertilizers', 'seeds'] as const;

export type MobileHomeProductSectionKey = typeof MOBILE_HOME_PRODUCT_SECTION_KEYS[number];
export type MobileHomeProductSection = { enabled: boolean; title: string; productIds: string[] };
export type MobileHomeProductSections = Record<MobileHomeProductSectionKey, MobileHomeProductSection>;

export const DEFAULT_MOBILE_HOME_PRODUCT_SECTIONS: MobileHomeProductSections = {
  pesticides: { enabled: true, title: 'Top Pesticide Products (কীটনাশক)', productIds: [] },
  equipment: { enabled: true, title: 'Agri Tools (কৃষি যন্ত্রপাতি)', productIds: [] },
  fertilizers: { enabled: true, title: 'Popular Fertilizer (সার)', productIds: [] },
  seeds: { enabled: true, title: 'Top Seeds (বীজ)', productIds: [] },
};

export function readMobileHomeProductSections(value: unknown): MobileHomeProductSections {
  const record = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  return Object.fromEntries(MOBILE_HOME_PRODUCT_SECTION_KEYS.map((key) => {
    const raw = record[key] && typeof record[key] === 'object' && !Array.isArray(record[key]) ? record[key] as Record<string, unknown> : {};
    const productIds = Array.isArray(raw.productIds) ? [...new Set(raw.productIds.filter((id): id is string => typeof id === 'string'))].slice(0, 12) : [];
    return [key, {
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_MOBILE_HOME_PRODUCT_SECTIONS[key].enabled,
      title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim().slice(0, 100) : DEFAULT_MOBILE_HOME_PRODUCT_SECTIONS[key].title,
      productIds,
    }];
  })) as MobileHomeProductSections;
}
