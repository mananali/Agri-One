import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { FulfillmentSource, InventoryMovementType, ProductStatus, VerificationStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { HOME_OFFER_POSTER_SETTING_KEY, readHomeOfferPosters } from '../../common/home-offer-posters';
import { HOMEPAGE_HERO_BANNERS_SETTING_KEY, readHomepageHeroBannerOverrides } from '../../common/homepage-hero-banners';
import { MOBILE_HOME_PRODUCT_SECTIONS_SETTING_KEY, readMobileHomeProductSections } from '../../common/mobile-home-product-sections';
import { AdjustStockDto, CatalogQueryDto, CreateSupplierProductDto } from './catalog.dto';

function packOrder(packSize?: string | null, unit?: string | null) {
  const amount = Number.parseFloat(packSize ?? '');
  const normalizedUnit = (unit ?? '').trim().toLowerCase().replace(/\./g, '');
  const weight = ['mg', 'g', 'gm', 'gram', 'grams', 'kg', 'kilogram', 'kilograms'];
  const volume = ['ml', 'milliliter', 'milliliters', 'l', 'lt', 'ltr', 'liter', 'litre', 'liters', 'litres'];
  const weightFactor: Record<string, number> = { mg: 0.001, g: 1, gm: 1, gram: 1, grams: 1, kg: 1000, kilogram: 1000, kilograms: 1000 };
  const volumeFactor: Record<string, number> = { ml: 1, milliliter: 1, milliliters: 1, l: 1000, lt: 1000, ltr: 1000, liter: 1000, litre: 1000, liters: 1000, litres: 1000 };
  if (Number.isFinite(amount) && weight.includes(normalizedUnit)) return [0, amount * weightFactor[normalizedUnit]];
  if (Number.isFinite(amount) && volume.includes(normalizedUnit)) return [1, amount * volumeFactor[normalizedUnit]];
  if (Number.isFinite(amount)) return [2, amount];
  return [3, Number.MAX_SAFE_INTEGER];
}

function sortPackOffers<T extends { packSize?: string | null; unit?: string | null; price: unknown }>(offers: T[]) {
  return [...offers].sort((a, b) => {
    const left = packOrder(a.packSize, a.unit);
    const right = packOrder(b.packSize, b.unit);
    return left[0] - right[0] || left[1] - right[1] || Number(a.price) - Number(b.price);
  });
}

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async bulkOrderContact() {
    const setting = await this.prisma.platformSetting.findUnique({ where: { key: 'contact.bulk-order' }, select: { value: true } });
    const value = setting?.value && typeof setting.value === 'object' && !Array.isArray(setting.value) ? setting.value as Record<string, unknown> : {};
    const phone = typeof value.phone === 'string' ? value.phone.trim() : '';
    return { phone: /^\+?[\d\s()-]{7,20}$/.test(phone) ? phone : '+919933329102' };
  }

  async deliveryPricing() {
    const setting = await this.prisma.platformSetting.findUnique({ where: { key: 'delivery.pricing' }, select: { value: true } });
    const value = setting?.value && typeof setting.value === 'object' && !Array.isArray(setting.value) ? setting.value as Record<string, unknown> : {};
    const rawFlatFee = Number(value.flatFee ?? 0);
    const rawFreeAbove = value.freeAbove === null || value.freeAbove === undefined || value.freeAbove === '' ? null : Number(value.freeAbove);
    return {
      enabled: value.enabled === true,
      flatFee: Number.isFinite(rawFlatFee) && rawFlatFee >= 0 ? rawFlatFee : 0,
      freeAbove: rawFreeAbove !== null && Number.isFinite(rawFreeAbove) && rawFreeAbove >= 0 ? rawFreeAbove : null,
    };
  }

  listCategories() {
    return this.prisma.category.findMany({ where: { isActive: true }, orderBy: { name: 'asc' }, select: { id: true, name: true, slug: true, description: true } });
  }

  async homeCategoryCards() {
    const cards = await this.prisma.homeCategoryCard.findMany({ select: { slug: true, imageUrl: true } });
    return Object.fromEntries(cards.map(({ slug, imageUrl }) => [slug, imageUrl]));
  }

  async homepageCommunityStats() {
    const setting = await this.prisma.platformSetting.findUnique({ where: { key: 'homepage.community-stats' }, select: { value: true } });
    const value = setting?.value && typeof setting.value === 'object' && !Array.isArray(setting.value) ? setting.value as Record<string, unknown> : {};
    const count = (key: string) => typeof value[key] === 'number' && Number.isSafeInteger(value[key]) && (value[key] as number) >= 0 ? value[key] as number : 0;
    return { farmers: count('farmers'), retailers: count('retailers'), suppliers: count('suppliers') };
  }

  async homeOfferPosters() {
    const setting = await this.prisma.platformSetting.findUnique({ where: { key: HOME_OFFER_POSTER_SETTING_KEY }, select: { value: true } });
    const now = Date.now();
    return readHomeOfferPosters(setting?.value).filter((poster) => poster.isActive && (!poster.startsAt || Date.parse(poster.startsAt) <= now) && (!poster.endsAt || Date.parse(poster.endsAt) >= now)).map(({ id, imageUrl, title }) => ({ id, imageUrl, title }));
  }

  async homepageHeroBannerOverrides() {
    const setting = await this.prisma.platformSetting.findUnique({ where: { key: HOMEPAGE_HERO_BANNERS_SETTING_KEY }, select: { value: true } });
    return readHomepageHeroBannerOverrides(setting?.value);
  }

  async mobileHomeProductSections() {
    const setting = await this.prisma.platformSetting.findUnique({ where: { key: MOBILE_HOME_PRODUCT_SECTIONS_SETTING_KEY }, select: { value: true } });
    return readMobileHomeProductSections(setting?.value);
  }

  listPromotions() {
    const now = new Date();
    return this.prisma.promotion.findMany({ where: { isActive: true, startsAt: { lte: now }, endsAt: { gte: now } }, orderBy: { startsAt: 'asc' }, select: { id: true, title: true, body: true, type: true, discountPercent: true, minimumOrderQuantity: true, coinsPer100: true, startsAt: true, endsAt: true } });
  }

  async mobileHomeTopSelling() {
    const setting = await this.prisma.platformSetting.findUnique({ where: { key: 'mobile.home.top-selling' }, select: { value: true } });
    const value = setting?.value && typeof setting.value === 'object' && !Array.isArray(setting.value) ? setting.value as Record<string, unknown> : {};
    const enabled = typeof value.enabled === 'boolean' ? value.enabled : true;
    const title = typeof value.title === 'string' && value.title.trim() ? value.title.trim() : '🔥 Top Selling';
    let subtitle = typeof value.subtitle === 'string' && value.subtitle.trim() ? value.subtitle.trim() : 'Most ordered products this week';
    const selectedIds = Array.isArray(value.productIds) ? value.productIds.filter((id): id is string => typeof id === 'string').slice(0, 9) : [];
    if (!enabled) return { enabled, title, subtitle, products: [] };

    let productIds = selectedIds;
    if (!productIds.length) {
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const sales = await this.prisma.orderLine.groupBy({
        by: ['offerId'],
        where: { fulfillmentOrder: { status: { notIn: ['CANCELLED', 'REJECTED'] }, customerOrder: { createdAt: { gte: weekAgo }, status: { notIn: ['CANCELLED', 'REJECTED'] } } } },
        _sum: { quantity: true },
      });
      const offerSales = sales.sort((a, b) => (b._sum.quantity ?? 0) - (a._sum.quantity ?? 0)).slice(0, 45);
      const productSales = new Map<string, number>();
      if (offerSales.length) {
        const offers = await this.prisma.productOffer.findMany({ where: { id: { in: offerSales.map((item) => item.offerId) } }, select: { id: true, productId: true } });
        const productByOffer = new Map(offers.map((offer) => [offer.id, offer.productId]));
        for (const sale of offerSales) {
          const id = productByOffer.get(sale.offerId);
          if (id) productSales.set(id, (productSales.get(id) ?? 0) + (sale._sum.quantity ?? 0));
        }
      }
      productIds = [...productSales.entries()].sort((a, b) => b[1] - a[1]).slice(0, 9).map(([id]) => id);
      if (!productIds.length) {
        const recentProducts = await this.prisma.product.findMany({
          where: { status: ProductStatus.APPROVED, category: { isActive: true }, offers: { some: { source: FulfillmentSource.AGRI_ONE_STOCK, isActive: true, seller: { verificationStatus: VerificationStatus.APPROVED } } } },
          orderBy: { createdAt: 'desc' }, take: 9, select: { id: true },
        });
        productIds = recentProducts.map((product) => product.id);
        if (productIds.length) subtitle = 'Popular products from Agri-One';
      }
    }
    if (!productIds.length) return { enabled, title, subtitle, products: [] };

    const records = await this.prisma.product.findMany({
      where: { id: { in: productIds }, status: ProductStatus.APPROVED, category: { isActive: true }, offers: { some: { source: FulfillmentSource.AGRI_ONE_STOCK, isActive: true, seller: { verificationStatus: VerificationStatus.APPROVED } } } },
      include: {
        category: { select: { name: true, slug: true } },
        brand: { select: { name: true, slug: true } },
        offers: { where: { source: FulfillmentSource.AGRI_ONE_STOCK, isActive: true, seller: { verificationStatus: VerificationStatus.APPROVED } }, include: { seller: { select: { id: true, name: true } } }, orderBy: { price: 'asc' } },
      },
    });
    const byId = new Map(records.map((record) => [record.id, record]));
    const products = productIds.flatMap((id) => {
      const record = byId.get(id);
      if (!record) return [];
      const offers = record.offers.map((offer) => ({ ...offer, availableStock: Math.max(0, offer.stockOnHand - offer.reservedQuantity) })).filter((offer) => offer.availableStock >= offer.minimumOrderQuantity);
      if (!offers.length) return [];
      return [{ ...record, offers }];
    });
    return { enabled, title, subtitle, products };
  }

  listBrands() {
    return this.prisma.brand.findMany({ where: { isActive: true }, orderBy: { name: 'asc' }, select: { id: true, name: true, slug: true, description: true, imageUrl: true } });
  }

  async listProducts(query: CatalogQueryDto) {
    const offerFilters = {
      source: FulfillmentSource.AGRI_ONE_STOCK,
      isActive: true,
      seller: { verificationStatus: VerificationStatus.APPROVED },
    };
    const where = {
      status: ProductStatus.APPROVED,
      category: { isActive: true, ...(query.category ? { slug: query.category } : {}) },
      ...(query.brand ? { brand: { slug: query.brand } } : {}),
      ...(query.search ? { OR: [
        { name: { contains: query.search, mode: 'insensitive' as const } },
        { description: { contains: query.search, mode: 'insensitive' as const } },
        { brand: { name: { contains: query.search, mode: 'insensitive' as const } } },
        { category: { name: { contains: query.search, mode: 'insensitive' as const } } },
      ] } : {}),
      offers: { some: offerFilters },
    };
    const [products, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        select: {
          id: true, slug: true, name: true, description: true, packSize: true, unit: true,
          imageUrl: true, images: true, createdAt: true, taxRate: true, taxInclusivePrice: true,
          category: { select: { name: true, slug: true } },
          brand: { select: { name: true, slug: true } },
          offers: {
            where: offerFilters,
            select: {
              id: true, source: true, packSize: true, unit: true, price: true, mrp: true,
              stockOnHand: true, reservedQuantity: true, minimumOrderQuantity: true,
              seller: { select: { id: true, name: true } },
            },
            orderBy: { price: 'asc' },
          },
        },
        orderBy: { name: 'asc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.product.count({ where }),
    ]);
    return {
      data: products.map((product) => ({
        ...product,
        offers: sortPackOffers(product.offers.map((offer) => ({ ...offer, packSize: offer.packSize || product.packSize, unit: offer.unit || product.unit, availableStock: Math.max(0, offer.stockOnHand - offer.reservedQuantity) }))),
      })),
      pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) },
    };
  }

  async productBySlug(slug: string) {
    const product = await this.prisma.product.findFirst({
      where: { slug, status: ProductStatus.APPROVED, category: { isActive: true } },
      include: {
        category: true,
        brand: true,
        offers: {
          where: { source: FulfillmentSource.AGRI_ONE_STOCK, isActive: true, seller: { verificationStatus: VerificationStatus.APPROVED } },
          include: { seller: { select: { id: true, name: true } } },
        },
      },
    });
    if (!product) throw new NotFoundException('Product not found');
    return { ...product, offers: sortPackOffers(product.offers.map((offer) => ({ ...offer, packSize: offer.packSize || product.packSize, unit: offer.unit || product.unit, availableStock: Math.max(0, offer.stockOnHand - offer.reservedQuantity) }))) };
  }

  async submitSupplierProduct(userId: string, organizationId: string | null, dto: CreateSupplierProductDto) {
    if (!organizationId) throw new BadRequestException('Supplier account has no organization');
    const supplier = await this.prisma.organization.findUnique({ where: { id: organizationId }, select: { id: true, type: true } });
    if (!supplier || supplier.type !== 'SUPPLIER') throw new BadRequestException('A supplier organization is required');
    const category = await this.prisma.category.findUnique({ where: { id: dto.categoryId } });
    if (!category) throw new BadRequestException('Choose an existing product category');
    if (dto.brandId && !(await this.prisma.brand.findUnique({ where: { id: dto.brandId } }))) throw new BadRequestException('Choose an existing product brand');
    const slug = `${dto.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90)}-${randomUUID().slice(0, 6)}`;
    return this.prisma.product.create({
      data: {
        name: dto.name.trim(), slug, categoryId: category.id, brandId: dto.brandId,
        description: dto.description?.trim(), packSize: dto.packSize.trim(), unit: dto.unit.trim(), status: ProductStatus.PENDING_REVIEW,
        offers: { create: {
          sellerOrganizationId: organizationId, source: FulfillmentSource.MARKETPLACE, sellerSku: dto.sellerSku.trim(),
          price: dto.price, mrp: dto.mrp, minimumOrderQuantity: dto.minimumOrderQuantity, stockOnHand: dto.initialStock,
          isActive: false,
        } },
      },
      include: { offers: true, category: { select: { name: true } }, brand: { select: { name: true } } },
    }).then(async (product) => {
      await this.prisma.auditEvent.create({ data: { actorId: userId, action: 'PRODUCT_SUBMITTED', entityType: 'Product', entityId: product.id, after: { status: product.status, sellerOrganizationId: organizationId } } });
      return product;
    });
  }

  async adjustOwnOfferStock(userId: string, organizationId: string | null, offerId: string, dto: AdjustStockDto) {
    if (!organizationId) throw new BadRequestException('Supplier account has no organization');
    return this.prisma.$transaction(async (tx) => {
      const offer = await tx.productOffer.findFirst({ where: { id: offerId, sellerOrganizationId: organizationId }, select: { id: true, stockOnHand: true, reservedQuantity: true } });
      if (!offer) throw new NotFoundException('Supplier offer not found');
      if (dto.stockOnHand < offer.reservedQuantity) throw new BadRequestException('Stock cannot be set below the quantity reserved for open orders');
      const updated = await tx.productOffer.update({ where: { id: offer.id }, data: { stockOnHand: dto.stockOnHand } });
      const difference = dto.stockOnHand - offer.stockOnHand;
      if (difference !== 0) await tx.inventoryMovement.create({ data: { offerId, actorId: userId, type: InventoryMovementType.ADJUSTMENT, quantity: difference, reason: dto.reason } });
      return { id: updated.id, stockOnHand: updated.stockOnHand, reservedQuantity: updated.reservedQuantity, availableStock: updated.stockOnHand - updated.reservedQuantity };
    });
  }
}
