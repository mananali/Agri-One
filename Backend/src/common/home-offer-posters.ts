export const HOME_OFFER_POSTER_SETTING_KEY = 'mobile.home.offer-posters';
export const MAX_HOME_OFFER_POSTERS = 10;

export type HomeOfferPoster = { id: string; imageUrl: string; publicId?: string | null; title: string; startsAt: string | null; endsAt: string | null; isActive: boolean };

export function readHomeOfferPosters(value: unknown): HomeOfferPoster[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  const posters = (value as Record<string, unknown>).posters;
  if (!Array.isArray(posters)) return [];
  return posters.filter((poster): poster is Record<string, unknown> => Boolean(
    poster && typeof poster === 'object' && !Array.isArray(poster) &&
    typeof (poster as Record<string, unknown>).id === 'string' &&
    typeof (poster as Record<string, unknown>).imageUrl === 'string',
  )).slice(0, MAX_HOME_OFFER_POSTERS).map((poster) => ({
    id: poster.id as string,
    imageUrl: poster.imageUrl as string,
    publicId: typeof poster.publicId === 'string' ? poster.publicId : null,
    title: typeof poster.title === 'string' && poster.title.trim() ? poster.title.trim().slice(0, 120) : 'Offer poster',
    startsAt: typeof poster.startsAt === 'string' ? poster.startsAt : null,
    endsAt: typeof poster.endsAt === 'string' ? poster.endsAt : null,
    isActive: typeof poster.isActive === 'boolean' ? poster.isActive : true,
  }));
}
