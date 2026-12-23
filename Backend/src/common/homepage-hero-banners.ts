export const HOMEPAGE_HERO_BANNERS_SETTING_KEY = 'homepage.hero-banners';

export const HOMEPAGE_HERO_BANNER_SLOTS = [
  { id: 'banner-1', title: 'Agri-One smart farming solutions', defaultImageUrl: '/agri-one-banner.png' },
  { id: 'banner-2', title: 'Agri-One agriculture marketplace', defaultImageUrl: '/agri-one-banner1.png' },
  { id: 'banner-3', title: 'Crop protection products', defaultImageUrl: '/agri-one-banner2.png' },
  { id: 'banner-4', title: 'Seeds and crop products', defaultImageUrl: '/agri-one-banner3.png' },
] as const;

export type HomepageHeroBannerOverride = { id: string; imageUrl: string; publicId?: string | null };
export type HomepageHeroBannerSlot = typeof HOMEPAGE_HERO_BANNER_SLOTS[number] & { imageUrl: string | null; publicId?: string | null };

export function readHomepageHeroBannerOverrides(value: unknown): HomepageHeroBannerOverride[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  const banners = (value as Record<string, unknown>).banners;
  if (!Array.isArray(banners)) return [];
  const validIds = new Set<string>(HOMEPAGE_HERO_BANNER_SLOTS.map((slot) => slot.id));
  const unique = new Map<string, HomepageHeroBannerOverride>();
  for (const banner of banners) {
    if (!banner || typeof banner !== 'object' || Array.isArray(banner)) continue;
    const item = banner as Record<string, unknown>;
    if (typeof item.id !== 'string' || !validIds.has(item.id) || typeof item.imageUrl !== 'string' || !item.imageUrl.trim()) continue;
    unique.set(item.id, { id: item.id, imageUrl: item.imageUrl, publicId: typeof item.publicId === 'string' ? item.publicId : null });
  }
  return [...unique.values()];
}
