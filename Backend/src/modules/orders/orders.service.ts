import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { FulfillmentSource, FulfillmentStatus, InventoryMovementType, OrderStatus, OrganizationType, PaymentStatus, Prisma, ProductStatus, ShipmentStatus, UserRole, VerificationStatus } from '@prisma/client';
import { randomInt, randomUUID } from 'node:crypto';
import type { AuthUser } from '../../common/auth.types';
import { GUEST_ORDER_ORGANIZATION_ID } from '../../common/guest-orders';
import { PrismaService } from '../../prisma/prisma.service';
import { CheckoutDto, CreateReturnRequestDto, ReplaceRetailerCartDto } from './orders.dto';
import { DeliveryAddressDto, UpdateDeliveryAddressDto } from './account.dto';
import { StatementQueryDto } from './statement.dto';

type GroupedLine = { offer: { id: string; sellerOrganizationId: string; source: FulfillmentSource; sellerSku: string; price: Prisma.Decimal; taxRate: Prisma.Decimal; commissionRate: Prisma.Decimal; productName: string; productStatus: ProductStatus; hsnCode: string | null; taxInclusivePrice: boolean }; quantity: number; discountAmount: Prisma.Decimal; taxableAmount: Prisma.Decimal; taxAmount: Prisma.Decimal; cgstAmount: Prisma.Decimal; sgstAmount: Prisma.Decimal; igstAmount: Prisma.Decimal };

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async listAddresses(user: AuthUser) {
    const organizationId = this.retailerOrganization(user);
    return this.prisma.deliveryAddress.findMany({ where: { organizationId }, orderBy: { updatedAt: 'desc' }, select: { id: true, shopName: true, phone: true, area: true, district: true, pinCode: true, createdAt: true, updatedAt: true } });
  }

  async createAddress(user: AuthUser, dto: DeliveryAddressDto) {
    const organizationId = this.retailerOrganization(user);
    return this.prisma.deliveryAddress.create({ data: { organizationId, shopName: dto.shopName.trim(), phone: dto.phone, area: dto.area.trim(), district: dto.district.trim(), pinCode: dto.pinCode }, select: { id: true, shopName: true, phone: true, area: true, district: true, pinCode: true, createdAt: true, updatedAt: true } });
  }

  async getCart(user: AuthUser) {
    const organizationId = this.retailerOrganization(user);
    const rows = await this.prisma.retailerCartItem.findMany({
      where: { organizationId, offer: { isActive: true, product: { status: ProductStatus.APPROVED }, seller: { verificationStatus: VerificationStatus.APPROVED } } },
      include: {
        offer: {
          include: {
            product: { include: { category: true, brand: true } },
            seller: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(({ offer, quantity }) => ({
      offerId: offer.id,
      quantity,
      product: {
        id: offer.product.id,
        slug: offer.product.slug,
        name: offer.product.name,
        description: offer.product.description,
        packSize: offer.product.packSize,
        unit: offer.product.unit,
        imageUrl: offer.product.imageUrl,
        category: { name: offer.product.category.name, slug: offer.product.category.slug },
        brand: offer.product.brand ? { name: offer.product.brand.name } : null,
      },
      offer: {
        id: offer.id,
        source: offer.source,
        price: offer.price,
        mrp: offer.mrp,
        availableStock: Math.max(0, offer.stockOnHand - offer.reservedQuantity),
        minimumOrderQuantity: offer.minimumOrderQuantity,
        seller: { id: offer.seller.id, name: offer.seller.name },
      },
    }));
  }

  async replaceCart(user: AuthUser, dto: ReplaceRetailerCartDto) {
    const organizationId = this.retailerOrganization(user);
    const requested = new Map<string, number>();
    for (const item of dto.items) requested.set(item.offerId, (requested.get(item.offerId) ?? 0) + item.quantity);
    if (requested.size > 50) throw new BadRequestException('A cart can contain at most 50 offers');

    await this.prisma.$transaction(async (tx) => {
      const offers = requested.size ? await tx.productOffer.findMany({
        where: { id: { in: [...requested.keys()] }, isActive: true, product: { status: ProductStatus.APPROVED }, seller: { verificationStatus: VerificationStatus.APPROVED } },
        include: { product: { select: { name: true } }, seller: { select: { verificationStatus: true } } },
      }) : [];
      if (offers.length !== requested.size) throw new BadRequestException('One or more cart offers are no longer available');
      for (const offer of offers) {
        const quantity = requested.get(offer.id)!;
        if (quantity < offer.minimumOrderQuantity) throw new BadRequestException(`${offer.product.name} requires a minimum order quantity of ${offer.minimumOrderQuantity}`);
        if (quantity > offer.stockOnHand - offer.reservedQuantity) throw new ConflictException(`Only ${Math.max(0, offer.stockOnHand - offer.reservedQuantity)} units of ${offer.product.name} are available`);
      }
      await tx.retailerCartItem.deleteMany({ where: { organizationId } });
      if (offers.length) await tx.retailerCartItem.createMany({ data: offers.map((offer) => ({ organizationId, offerId: offer.id, quantity: requested.get(offer.id)! })) });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return this.getCart(user);
  }

  async clearCart(user: AuthUser) {
    const organizationId = this.retailerOrganization(user);
    const result = await this.prisma.retailerCartItem.deleteMany({ where: { organizationId } });
    return { cleared: true, removedItems: result.count };
  }

  async updateAddress(user: AuthUser, id: string, dto: UpdateDeliveryAddressDto) {
    const organizationId = this.retailerOrganization(user);
    const current = await this.prisma.deliveryAddress.findFirst({ where: { id, organizationId } });
    if (!current) throw new NotFoundException('Delivery address not found');
    return this.prisma.deliveryAddress.update({ where: { id }, data: {
        ...(dto.shopName !== undefined ? { shopName: dto.shopName.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.area !== undefined ? { area: dto.area.trim() } : {}),
        ...(dto.district !== undefined ? { district: dto.district.trim() } : {}),
        ...(dto.pinCode !== undefined ? { pinCode: dto.pinCode } : {}),
      }, select: { id: true, shopName: true, phone: true, area: true, district: true, pinCode: true, createdAt: true, updatedAt: true } });
  }

  async deleteAddress(user: AuthUser, id: string) {
    const organizationId = this.retailerOrganization(user);
    const current = await this.prisma.deliveryAddress.findFirst({ where: { id, organizationId }, select: { id: true } });
    if (!current) throw new NotFoundException('Delivery address not found');
    await this.prisma.deliveryAddress.delete({ where: { id } });
    return { id, deleted: true };
  }

  async statement(user: AuthUser, query: StatementQueryDto) {
    const organizationId = this.retailerOrganization(user);
    if ((query.fromDate && !query.toDate) || (!query.fromDate && query.toDate)) throw new BadRequestException('Provide both fromDate and toDate');
    const startDate = query.fromDate ? new Date(`${query.fromDate}T00:00:00.000Z`) : new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
    const endDate = query.toDate ? new Date(`${query.toDate}T23:59:59.999Z`) : new Date();
    if (startDate > endDate) throw new BadRequestException('fromDate must be on or before toDate');
    const [orders, wallet] = await Promise.all([
      this.prisma.customerOrder.findMany({
        where: { retailerId: organizationId, createdAt: { gte: startDate, lte: endDate } },
        select: { id: true, orderNumber: true, status: true, subtotal: true, taxTotal: true, total: true, createdAt: true, payments: { select: { amount: true, status: true, createdAt: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.wallet.findUnique({ where: { organizationId }, select: { coinBalance: true } }),
    ]);
    const totalSpent = orders.reduce((sum, order) => sum + Number(order.total), 0);
    return {
      fromDate: startDate.toISOString().slice(0, 10),
      toDate: endDate.toISOString().slice(0, 10),
      orderCount: orders.length,
      totalSpent,
      orderValue: totalSpent,
      refunds: 0,
      profitEarned: 0,
      coins: wallet?.coinBalance ?? 0,
      paymentIntegration: 'NOT_CONNECTED',
      orders,
    };
  }

  private retailerOrganization(user: AuthUser) {
    if (user.role !== UserRole.RETAILER || !user.organizationId) throw new ForbiddenException('A retailer organization is required');
    return user.organizationId;
  }

  async checkout(user: AuthUser, dto: CheckoutDto, idempotencyKey?: string) {
    if (!user.organizationId) throw new BadRequestException('Retailer account has no organization');
    const retailer = await this.prisma.organization.findUnique({ where: { id: user.organizationId }, select: { id: true, name: true, type: true, verificationStatus: true, gstin: true, shopState: true, shopCity: true, shopDistrict: true, shopNumber: true, shopArea: true, shopPinCode: true, retailerCreditLimit: true } });
    if (!retailer || retailer.type !== 'RETAILER') throw new ForbiddenException('A retailer organization is required');
    if (retailer.verificationStatus !== VerificationStatus.APPROVED) throw new ForbiddenException('Retailer business verification must be approved before checkout');
    return this.checkoutForOrganization(user, dto, idempotencyKey, retailer, false);
  }

  async guestCheckout(dto: CheckoutDto, idempotencyKey?: string) {
    const guestRetailer = await this.prisma.organization.upsert({
      where: { id: GUEST_ORDER_ORGANIZATION_ID },
      create: { id: GUEST_ORDER_ORGANIZATION_ID, name: 'Direct Website Customers', type: OrganizationType.RETAILER, verificationStatus: VerificationStatus.APPROVED },
      update: {},
      select: { id: true, name: true, type: true, verificationStatus: true, gstin: true, shopState: true, shopCity: true, shopDistrict: true, shopNumber: true, shopArea: true, shopPinCode: true, retailerCreditLimit: true },
    });
    return this.checkoutForOrganization(null, dto, idempotencyKey, guestRetailer, true);
  }

  private async checkoutForOrganization(user: AuthUser | null, dto: CheckoutDto, idempotencyKey: string | undefined, retailer: { id: string; name: string; type: OrganizationType; verificationStatus: VerificationStatus; gstin: string | null; shopState: string | null; shopCity: string | null; shopDistrict: string | null; shopNumber: string | null; shopArea: string | null; shopPinCode: string | null; retailerCreditLimit: Prisma.Decimal | null }, guestOrder: boolean) {
    if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 128) throw new BadRequestException('Provide an Idempotency-Key header between 8 and 128 characters');
    const previous = await this.prisma.customerOrder.findFirst({ where: { retailerId: retailer.id, idempotencyKey }, include: { fulfillments: { include: { lines: true } }, payments: { orderBy: { createdAt: 'desc' }, take: 1 } } });
    if (previous) return { ...previous, payment: previous.payments[0] ?? null };

    const requested = new Map<string, number>();
    for (const item of dto.items) requested.set(item.offerId, (requested.get(item.offerId) ?? 0) + item.quantity);

    for (let confirmationAttempt = 0; confirmationAttempt < 10; confirmationAttempt += 1) {
      const confirmationCode = String(randomInt(10_000, 100_000));
      try {
        return await this.prisma.$transaction(async (tx) => {
        const offers = await tx.productOffer.findMany({
          where: { id: { in: [...requested.keys()] }, source: FulfillmentSource.AGRI_ONE_STOCK, isActive: true, product: { status: ProductStatus.APPROVED }, seller: { verificationStatus: VerificationStatus.APPROVED } },
          include: { product: { select: { name: true, packSize: true, unit: true, taxRate: true, taxInclusivePrice: true, hsnCode: true, status: true } } },
        });
        if (offers.length !== requested.size) throw new BadRequestException('One or more offers are unavailable');

        const now = new Date();
        const livePromotions = await tx.promotion.findMany({ where: { isActive: true, startsAt: { lte: now }, endsAt: { gte: now } }, select: { type: true, discountPercent: true, minimumOrderQuantity: true, coinsPer100: true } });
        const orderQuantity = [...requested.values()].reduce((sum, quantity) => sum + quantity, 0);
        const discountPercent = livePromotions
          .filter((promotion) => promotion.discountPercent && (promotion.type === 'FESTIVAL' || (promotion.type === 'BULK' && orderQuantity >= (promotion.minimumOrderQuantity ?? Number.MAX_SAFE_INTEGER))))
          .reduce((best, promotion) => Math.max(best, Number(promotion.discountPercent)), 0);
        const grossRequestedSubtotal = offers.reduce((sum, offer) => sum.add(offer.price.mul(requested.get(offer.id)!)), new Prisma.Decimal(0));
        const normalizedCouponCode = dto.couponCode?.trim().toUpperCase();
        let couponDiscountPercent = 0;
        if (normalizedCouponCode) {
          const couponSetting = await tx.platformSetting.findUnique({ where: { key: 'promotions.coupons' }, select: { value: true } });
          const couponSettings = couponSetting?.value && typeof couponSetting.value === 'object' && !Array.isArray(couponSetting.value) ? couponSetting.value as Record<string, unknown> : {};
          const coupons = Array.isArray(couponSettings.coupons) ? couponSettings.coupons as Record<string, unknown>[] : [];
          const coupon = coupons.find((item) => item.code === normalizedCouponCode && item.isActive === true);
          if (!coupon) throw new BadRequestException('This coupon code is not active or does not exist');
          if (typeof coupon.expiresAt === 'string' && new Date(`${coupon.expiresAt}T23:59:59`).getTime() < Date.now()) throw new BadRequestException('This coupon code has expired');
          if (grossRequestedSubtotal.lessThan(Number(coupon.minimumOrderValue ?? 0))) throw new BadRequestException('The order does not meet this coupon minimum value');
          couponDiscountPercent = Math.max(0, Math.min(100 - discountPercent, Number(coupon.discountPercent ?? 0)));
        }
        const checkoutDiscountPercent = discountPercent + couponDiscountPercent;
        const coinsPer100 = livePromotions.filter((promotion) => promotion.type === 'REWARDS').reduce((best, promotion) => Math.max(best, promotion.coinsPer100), 0);
        const sellerSetting = await tx.platformSetting.findUnique({ where: { key: 'invoice.seller' }, select: { value: true } });
        const sellerSettings = sellerSetting?.value && typeof sellerSetting.value === 'object' && !Array.isArray(sellerSetting.value) ? sellerSetting.value as Record<string, unknown> : {};
        const sellerState = typeof sellerSettings.state === 'string' ? sellerSettings.state.trim() : '';
        const placeOfSupply = retailer.shopState?.trim() || '';
        const taxType = !sellerState || !placeOfSupply ? 'UNDETERMINED' : sellerState.toLowerCase() === placeOfSupply.toLowerCase() ? 'INTRA_STATE' : 'INTER_STATE';

        const groups = new Map<string, { sellerOrganizationId: string; source: FulfillmentSource; lines: GroupedLine[]; subtotal: Prisma.Decimal; taxTotal: Prisma.Decimal }>();
        let subtotal = new Prisma.Decimal(0);
        let grossSubtotal = new Prisma.Decimal(0);
        let taxTotal = new Prisma.Decimal(0);
        let discountTotal = new Prisma.Decimal(0);
        for (const offer of offers) {
          const quantity = requested.get(offer.id)!;
          if (quantity < offer.minimumOrderQuantity) throw new BadRequestException(`${offer.product.name} requires a minimum order quantity of ${offer.minimumOrderQuantity}`);
          if (offer.stockOnHand - offer.reservedQuantity < quantity) throw new ConflictException(`Insufficient available stock for ${offer.product.name}`);
          const reservation = await tx.productOffer.updateMany({
            where: { id: offer.id, isActive: true, stockOnHand: { gte: quantity }, reservedQuantity: { lte: offer.stockOnHand - quantity } },
            data: { reservedQuantity: { increment: quantity } },
          });
          if (reservation.count !== 1) throw new ConflictException(`Stock changed while reserving ${offer.product.name}; retry checkout`);

          const gross = offer.price.mul(quantity).toDecimalPlaces(2);
          const discountAmount = gross.mul(checkoutDiscountPercent).div(100).toDecimalPlaces(2);
          const net = gross.sub(discountAmount);
          const taxRate = offer.product.taxRate;
          const taxableAmount = offer.product.taxInclusivePrice
            ? net.div(new Prisma.Decimal(1).add(taxRate.div(100))).toDecimalPlaces(2)
            : net;
          const tax = offer.product.taxInclusivePrice
            ? net.sub(taxableAmount)
            : taxableAmount.mul(taxRate).div(100).toDecimalPlaces(2);
          const cgstAmount = taxType === 'INTRA_STATE' ? tax.div(2).toDecimalPlaces(2) : new Prisma.Decimal(0);
          const sgstAmount = taxType === 'INTRA_STATE' ? tax.sub(cgstAmount) : new Prisma.Decimal(0);
          const igstAmount = taxType === 'INTER_STATE' ? tax : new Prisma.Decimal(0);
          // Keep each product offer in its own fulfillment so every product gets
          // a distinct fulfillment/order reference for tracking after checkout.
          const groupKey = `${offer.id}:${offer.source}:${offer.sellerOrganizationId}:${offer.warehouseCode ?? ''}`;
          const group = groups.get(groupKey) ?? { sellerOrganizationId: offer.sellerOrganizationId, source: offer.source, lines: [], subtotal: new Prisma.Decimal(0), taxTotal: new Prisma.Decimal(0) };
          const selectedPack = [offer.packSize || offer.product.packSize, offer.unit || offer.product.unit].filter(Boolean).join(' ').trim();
          group.lines.push({ offer: { id: offer.id, sellerOrganizationId: offer.sellerOrganizationId, source: offer.source, sellerSku: offer.sellerSku, price: offer.price, taxRate, commissionRate: offer.commissionRate, productName: selectedPack ? `${offer.product.name} · ${selectedPack}` : offer.product.name, productStatus: offer.product.status, hsnCode: offer.product.hsnCode, taxInclusivePrice: offer.product.taxInclusivePrice }, quantity, discountAmount, taxableAmount, taxAmount: tax, cgstAmount, sgstAmount, igstAmount });
          group.subtotal = group.subtotal.add(taxableAmount);
          group.taxTotal = group.taxTotal.add(tax);
          groups.set(groupKey, group);
          subtotal = subtotal.add(taxableAmount);
          grossSubtotal = grossSubtotal.add(gross);
          taxTotal = taxTotal.add(tax);
          discountTotal = discountTotal.add(discountAmount);
        }

        const deliveryPricingSetting = await tx.platformSetting.findUnique({ where: { key: 'delivery.pricing' }, select: { value: true } });
        const deliveryPricing = deliveryPricingSetting?.value && typeof deliveryPricingSetting.value === 'object' && !Array.isArray(deliveryPricingSetting.value) ? deliveryPricingSetting.value as Record<string, unknown> : {};
        const flatDeliveryFee = Number(deliveryPricing.flatFee ?? 0);
        const freeDeliveryAbove = Number(deliveryPricing.freeAbove ?? Number.POSITIVE_INFINITY);
        const deliveryFee = deliveryPricing.enabled === true && Number.isFinite(flatDeliveryFee) && flatDeliveryFee >= 0 && grossSubtotal.lessThan(freeDeliveryAbove) ? new Prisma.Decimal(flatDeliveryFee) : new Prisma.Decimal(0);
        const orderTotal = subtotal.add(taxTotal).add(deliveryFee);
        if (retailer.retailerCreditLimit !== null) {
          const dueRows = await tx.$queryRaw<{ due: Prisma.Decimal | null }[]>`
            SELECT COALESCE(SUM(o."total" - COALESCE(p.paid, 0) + COALESCE(rf.refunded, 0)), 0) AS due
            FROM "CustomerOrder" o
            LEFT JOIN (SELECT "customerOrderId", SUM("amount") AS paid FROM "Payment" WHERE "status" IN ('PAID','PARTIALLY_REFUNDED','REFUNDED') GROUP BY "customerOrderId") p ON p."customerOrderId"=o."id"
            LEFT JOIN (SELECT "customerOrderId", SUM("amount") AS refunded FROM "FinancialTransaction" WHERE "type"='REFUND' GROUP BY "customerOrderId") rf ON rf."customerOrderId"=o."id"
            WHERE o."retailerId"=${retailer.id} AND o."status"='DELIVERED' AND NOT EXISTS (SELECT 1 FROM "OrderReturnRequest" rr WHERE rr."customerOrderId"=o."id" AND rr."status"='COMPLETED')`;
          const currentDue = dueRows[0]?.due ?? new Prisma.Decimal(0);
          if (currentDue.add(orderTotal).greaterThan(retailer.retailerCreditLimit)) throw new BadRequestException(`This order would exceed your retailer credit limit of ₹${retailer.retailerCreditLimit.toString()}`);
        }

        const addressFields = {
          shopName: dto.deliveryName.trim(),
          phone: dto.deliveryPhone,
          area: dto.deliveryArea.trim(),
          district: dto.deliveryDistrict.trim(),
          pinCode: dto.deliveryPinCode,
        };
        if (!guestOrder) {
          const savedAddress = await tx.deliveryAddress.findFirst({
            where: { organizationId: retailer.id, shopName: addressFields.shopName, phone: addressFields.phone, area: addressFields.area, district: addressFields.district, pinCode: addressFields.pinCode },
            orderBy: { updatedAt: 'desc' },
            select: { id: true },
          });
          if (savedAddress) {
            await tx.deliveryAddress.update({ where: { id: savedAddress.id }, data: addressFields });
          } else {
            await tx.deliveryAddress.create({ data: { ...addressFields, organizationId: retailer.id } });
          }
        }

        const order = await tx.customerOrder.create({ data: {
          orderNumber: `AG-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${randomUUID().slice(0, 8).toUpperCase()}`,
          confirmationCode,
          idempotencyKey, paymentMethod: 'COD', retailerId: retailer.id, deliveryName: dto.deliveryName.trim(), deliveryPhone: dto.deliveryPhone,
          deliveryAddress: null, deliveryArea: dto.deliveryArea.trim(), deliveryDistrict: dto.deliveryDistrict.trim(), deliveryPinCode: dto.deliveryPinCode,
          deliveryState: placeOfSupply || null,
          subtotal: grossSubtotal, taxTotal, discountTotal, deliveryFee, rewardPoints: coinsPer100 > 0 ? Math.floor(Number(subtotal.add(taxTotal)) / 100) * coinsPer100 : 0, total: orderTotal,
        } });

        const cashPayment = await tx.payment.create({ data: {
          customerOrderId: order.id, amount: order.total, status: PaymentStatus.PENDING,
          provider: 'CASH_ON_DELIVERY', idempotencyKey: `cod:${retailer.id}:${idempotencyKey}`,
        } });
        if (!guestOrder) await tx.retailerCartItem.deleteMany({ where: { organizationId: retailer.id } });

        const fulfillments = [];
        for (const group of groups.values()) {
          const fulfillment = await tx.fulfillmentOrder.create({ data: {
            fulfillmentNumber: `FO-${randomUUID().slice(0, 10).toUpperCase()}`, customerOrderId: order.id,
            sellerOrganizationId: group.sellerOrganizationId, source: group.source, subtotal: group.subtotal,
            taxTotal: group.taxTotal, total: group.subtotal.add(group.taxTotal),
            lines: { create: group.lines.map(({ offer, quantity, discountAmount, taxableAmount, taxAmount, cgstAmount, sgstAmount, igstAmount }) => {
              const commission = taxableAmount.mul(offer.commissionRate).div(100).toDecimalPlaces(2);
              return { offerId: offer.id, productNameSnapshot: offer.productName, skuSnapshot: offer.sellerSku, sourceSnapshot: offer.source, unitPriceSnapshot: offer.price, quantity, hsnCodeSnapshot: offer.hsnCode, taxInclusiveSnapshot: offer.taxInclusivePrice, taxableAmount, discountAmount, taxRateSnapshot: offer.taxRate, taxAmount, cgstAmount, sgstAmount, igstAmount, commissionRateSnapshot: offer.commissionRate, commissionAmount: commission, lineTotal: taxableAmount.add(taxAmount) };
            }) },
            shipment: { create: { status: ShipmentStatus.READY_FOR_PICKUP, events: { create: { status: ShipmentStatus.READY_FOR_PICKUP, note: 'Order received · Cash on delivery' } } } },
          } });
          fulfillments.push(fulfillment);
          for (const { offer, quantity } of group.lines) await tx.inventoryMovement.create({ data: { offerId: offer.id, actorId: user?.sub ?? null, type: InventoryMovementType.RESERVATION, quantity, reason: guestOrder ? 'Website guest checkout stock reservation' : 'Checkout stock reservation', referenceId: fulfillment.id } });
        }
        await tx.auditEvent.create({ data: { actorId: user?.sub ?? null, action: guestOrder ? 'GUEST_ORDER_PLACED' : 'ORDER_PLACED', entityType: 'CustomerOrder', entityId: order.id, after: { orderNumber: order.orderNumber, fulfillmentCount: fulfillments.length, sourceTypes: [...new Set(fulfillments.map((f) => f.source))], couponCode: normalizedCouponCode ?? null, deliveryFee: deliveryFee.toString() } } });
        return { ...order, payment: cashPayment, fulfillments };
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 5000, timeout: 15000 });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === 'P2002' || error.code === 'P2034')) {
          const existing = await this.prisma.customerOrder.findFirst({ where: { retailerId: retailer.id, idempotencyKey }, include: { fulfillments: { include: { lines: true } }, payments: { orderBy: { createdAt: 'desc' }, take: 1 } } });
          if (existing) return { ...existing, payment: existing.payments[0] ?? null };
          if (error.code === 'P2002' && confirmationAttempt < 9) continue;
          throw new ConflictException('Stock changed during checkout; retry with the same idempotency key');
        }
        throw error;
      }
    }
    throw new ConflictException('Could not allocate a unique order confirmation code; retry checkout with the same idempotency key');
  }

  async listOrders(user: AuthUser) {
    if (!user.organizationId && user.role !== UserRole.ADMIN) throw new ForbiddenException();
    if (user.role === UserRole.RETAILER) return this.prisma.customerOrder.findMany({
      where: { retailerId: user.organizationId! },
      include: {
        fulfillments: {
          include: {
            lines: { include: { offer: { select: { product: { select: { imageUrl: true } } } } } },
            shipment: true,
          },
        },
        returnRequests: { orderBy: { requestedAt: 'desc' }, take: 1 },
        payments: { orderBy: { createdAt: 'desc' }, take: 1, select: { id: true, amount: true, status: true, provider: true, createdAt: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (user.role === UserRole.SUPPLIER) return this.prisma.fulfillmentOrder.findMany({ where: { sellerOrganizationId: user.organizationId! }, include: { customerOrder: { select: { orderNumber: true, deliveryDistrict: true, deliveryPinCode: true, createdAt: true } }, lines: true, shipment: true }, orderBy: { createdAt: 'desc' } });
    if (user.role === UserRole.ADMIN || user.role === UserRole.FINANCE || user.role === UserRole.SUPPORT || user.role === UserRole.WAREHOUSE || user.role === UserRole.DELIVERY) return this.prisma.customerOrder.findMany({ include: { fulfillments: { include: { lines: true, shipment: true } } }, orderBy: { createdAt: 'desc' }, take: 100 });
    throw new ForbiddenException();
  }

  async orderByNumber(user: AuthUser, orderNumber: string) {
    const order = await this.prisma.customerOrder.findUnique({
      where: { orderNumber },
      include: {
        retailer: { select: { id: true, name: true, gstin: true, phone: true, shopPinCode: true, shopCity: true, shopDistrict: true, shopState: true, shopNumber: true, shopArea: true, shopLandmark: true } },
        payments: { orderBy: { createdAt: 'desc' }, take: 1, select: { id: true, amount: true, status: true, provider: true, createdAt: true } },
        taxInvoice: true,
        fulfillments: {
          include: {
            lines: { include: { offer: { select: { product: { select: { imageUrl: true } } } } } },
            shipment: { include: { events: { orderBy: { occurredAt: 'desc' }, take: 20 } } },
            seller: { select: { id: true, name: true } },
          },
        },
        returnRequests: { orderBy: { requestedAt: 'desc' } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (user.role === UserRole.ADMIN || user.role === UserRole.FINANCE || user.role === UserRole.SUPPORT) return order;
    if (user.role === UserRole.RETAILER && order.retailerId === user.organizationId) return order;
    if (user.role === UserRole.SUPPLIER && order.fulfillments.some((item) => item.sellerOrganizationId === user.organizationId)) return order;
    throw new ForbiddenException('You cannot view this order');
  }

  async invoice(user: AuthUser, orderNumber: string) {
    const order = await this.orderByNumber(user, orderNumber);
    let invoice = order.taxInvoice;
    if (!invoice) {
      const configured = await this.prisma.platformSetting.findUnique({ where: { key: 'invoice.seller' }, select: { value: true } });
      const setting = configured?.value && typeof configured.value === 'object' && !Array.isArray(configured.value) ? configured.value as Record<string, unknown> : {};
      const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
      const seller = { businessName: text(setting.businessName), gstin: text(setting.gstin).toUpperCase(), address: text(setting.address), contactNumber: text(setting.contactNumber), state: text(setting.state) };
      const buyer = {
        retailerName: order.retailer.name,
        shopName: order.retailer.name,
        gstin: order.retailer.gstin ?? '',
        billingAddress: [order.retailer.shopNumber, order.retailer.shopArea, order.retailer.shopCity, order.retailer.shopDistrict, order.retailer.shopState, order.retailer.shopPinCode].filter(Boolean).join(', '),
        deliveryAddress: [order.deliveryName, order.deliveryAddress, order.deliveryArea, order.deliveryDistrict, order.deliveryState, order.deliveryPinCode].filter(Boolean).join(', '),
      };
      const placeOfSupplyState = order.deliveryState?.trim() || order.retailer.shopState?.trim() || '';
      const taxType = !seller.state || !placeOfSupplyState ? 'UNDETERMINED' : seller.state.toLowerCase() === placeOfSupplyState.toLowerCase() ? 'INTRA_STATE' : 'INTER_STATE';
      const allLines = order.fulfillments.flatMap((fulfillment) => fulfillment.lines);
      const lines = allLines.map((line) => {
        const gross = line.unitPriceSnapshot.mul(line.quantity).toDecimalPlaces(2);
        const discount = new Prisma.Decimal(line.discountAmount ?? 0);
        const taxable = new Prisma.Decimal(line.taxableAmount ?? 0).gt(0) ? new Prisma.Decimal(line.taxableAmount) : gross.sub(discount);
        const tax = new Prisma.Decimal(line.taxAmount ?? 0);
        let cgst = new Prisma.Decimal(line.cgstAmount ?? 0);
        let sgst = new Prisma.Decimal(line.sgstAmount ?? 0);
        let igst = new Prisma.Decimal(line.igstAmount ?? 0);
        if (tax.gt(0) && cgst.add(sgst).add(igst).isZero()) {
          if (taxType === 'INTRA_STATE') { cgst = tax.div(2).toDecimalPlaces(2); sgst = tax.sub(cgst); }
          else if (taxType === 'INTER_STATE') igst = tax;
        }
        return {
          id: line.id, productName: line.productNameSnapshot, hsnCode: line.hsnCodeSnapshot ?? '', quantity: line.quantity,
          unitPrice: line.unitPriceSnapshot.toString(), taxableAmount: taxable.toString(), discountAmount: discount.toString(),
          gstRate: line.taxRateSnapshot.toString(), gstAmount: tax.toString(), cgstAmount: cgst.toString(), sgstAmount: sgst.toString(), igstAmount: igst.toString(),
          taxInclusive: line.taxInclusiveSnapshot, totalAmount: line.lineTotal.toString(),
        };
      });
      const sum = (key: 'taxableAmount' | 'discountAmount' | 'gstAmount' | 'cgstAmount' | 'sgstAmount' | 'igstAmount') => lines.reduce((total, line) => total.add(line[key]), new Prisma.Decimal(0)).toString();
      const components = new Prisma.Decimal(sum('cgstAmount')).add(sum('sgstAmount')).add(sum('igstAmount'));
      const orderTax = new Prisma.Decimal(order.taxTotal);
      const paymentStatus = order.payments[0]?.status ?? 'PENDING';
      const snapshot = {
        isTaxInvoice: /^[0-9A-Z]{15}$/.test(seller.gstin) && !!seller.businessName && !!seller.address && !!seller.contactNumber && !!seller.state && !!placeOfSupplyState && taxType !== 'UNDETERMINED' && lines.every((line) => !!line.hsnCode),
        seller, buyer, orderNumber: order.orderNumber, orderDate: order.createdAt.toISOString(), paymentMethod: order.paymentMethod ?? 'COD', paymentStatus,
        placeOfSupplyState, taxType,
        lines,
        totals: {
          subtotal: order.subtotal.toString(), taxableAmount: sum('taxableAmount'), discountTotal: sum('discountAmount'),
          cgst: sum('cgstAmount'), sgst: sum('sgstAmount'), igst: sum('igstAmount'), unclassifiedTax: orderTax.sub(components).toString(),
          taxTotal: orderTax.toString(), grandTotal: order.total.toString(), amountPayable: paymentStatus === 'PAID' ? '0.00' : order.total.toString(),
        },
      };
      const indianDate = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
      const fyStart = indianDate.getMonth() >= 3 ? indianDate.getFullYear() : indianDate.getFullYear() - 1;
      const financialYear = `${String(fyStart).slice(-2)}-${String(fyStart + 1).slice(-2)}`;
      try {
        invoice = await this.prisma.$transaction(async (tx) => {
          const existing = await tx.taxInvoice.findUnique({ where: { customerOrderId: order.id } });
          if (existing) return existing;
          const counter = await tx.invoiceSequence.upsert({ where: { financialYear }, create: { financialYear, currentNumber: 1 }, update: { currentNumber: { increment: 1 } } });
          const serial = `AO/${financialYear}/${String(counter.currentNumber).padStart(6, '0')}`;
          return tx.taxInvoice.create({ data: { customerOrderId: order.id, invoiceNumber: serial, snapshot } });
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          invoice = await this.prisma.taxInvoice.findUnique({ where: { customerOrderId: order.id } });
        }
        if (!invoice) throw error;
      }
    }
    const snapshot = invoice.snapshot as Record<string, unknown>;
    return { invoiceNumber: invoice.invoiceNumber, issuedAt: invoice.issuedAt, ...snapshot };
  }

  async requestReturn(user: AuthUser, orderNumber: string, dto: CreateReturnRequestDto) {
    if (user.role !== UserRole.RETAILER || !user.organizationId) throw new ForbiddenException();
    const order = await this.prisma.customerOrder.findFirst({ where: { orderNumber, retailerId: user.organizationId }, include: { returnRequests: { where: { status: { in: ['REQUESTED', 'APPROVED'] } }, select: { id: true }, take: 1 } } });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== OrderStatus.DELIVERED) throw new BadRequestException('Only delivered orders can be returned');
    if (order.returnRequests.length) throw new ConflictException('A return request is already active for this order');
    return this.prisma.orderReturnRequest.create({ data: { customerOrderId: order.id, reason: dto.reason.trim() } });
  }

  async decideFulfillment(user: AuthUser, fulfillmentId: string, accept: boolean, reason?: string) {
    const organizationId = user.organizationId;
    if (!organizationId) throw new ForbiddenException();
    return this.prisma.$transaction(async (tx) => {
      const fulfillment = await tx.fulfillmentOrder.findFirst({ where: { id: fulfillmentId, sellerOrganizationId: organizationId, source: FulfillmentSource.MARKETPLACE, status: FulfillmentStatus.NEW }, include: { lines: true } });
      if (!fulfillment) throw new NotFoundException('New marketplace fulfillment not found for this supplier');
      const status = accept ? FulfillmentStatus.ACCEPTED : FulfillmentStatus.REJECTED;
      if (!accept) await this.releaseReservations(tx, fulfillment, user.sub, reason?.trim() || 'Supplier rejected the fulfillment');
      await tx.fulfillmentOrder.update({ where: { id: fulfillment.id }, data: { status, rejectionReason: accept ? null : reason?.trim() || 'Supplier rejected the fulfillment' } });
      await tx.auditEvent.create({ data: { actorId: user.sub, action: accept ? 'FULFILLMENT_ACCEPTED' : 'FULFILLMENT_REJECTED', entityType: 'FulfillmentOrder', entityId: fulfillment.id, before: { status: fulfillment.status }, after: { status, reason: accept ? null : reason?.trim() } } });
      await this.updateParentStatus(tx, fulfillment.customerOrderId);
      return tx.fulfillmentOrder.findUnique({ where: { id: fulfillment.id }, include: { lines: true } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  private async releaseReservations(tx: Prisma.TransactionClient, fulfillment: { id: string; lines: { offerId: string; quantity: number }[] }, actorId: string, reason: string) {
    for (const line of fulfillment.lines) {
      const result = await tx.productOffer.updateMany({ where: { id: line.offerId, reservedQuantity: { gte: line.quantity } }, data: { reservedQuantity: { decrement: line.quantity } } });
      if (result.count !== 1) throw new ConflictException('Reserved inventory is inconsistent; contact operations');
      await tx.inventoryMovement.create({ data: { offerId: line.offerId, actorId, type: InventoryMovementType.RELEASE, quantity: line.quantity, reason, referenceId: fulfillment.id } });
    }
  }

  private async updateParentStatus(tx: Prisma.TransactionClient, orderId: string) {
    const fulfillments = await tx.fulfillmentOrder.findMany({ where: { customerOrderId: orderId }, select: { status: true } });
    const statuses = fulfillments.map((item) => item.status);
    const terminal = statuses.every((status) => new Set<FulfillmentStatus>([FulfillmentStatus.DELIVERED, FulfillmentStatus.REJECTED, FulfillmentStatus.CANCELLED]).has(status));
    let status: OrderStatus = OrderStatus.PLACED;
    if (statuses.every((s) => s === FulfillmentStatus.REJECTED || s === FulfillmentStatus.CANCELLED)) status = OrderStatus.REJECTED;
    else if (statuses.every((s) => s === FulfillmentStatus.DELIVERED)) status = OrderStatus.DELIVERED;
    else if (statuses.every((s) => new Set<FulfillmentStatus>([FulfillmentStatus.DISPATCHED, FulfillmentStatus.DELIVERED]).has(s))) status = statuses.every((s) => s === FulfillmentStatus.DELIVERED) ? OrderStatus.DELIVERED : OrderStatus.DISPATCHED;
    else if (statuses.some((s) => s === FulfillmentStatus.ACCEPTED || s === FulfillmentStatus.PICKING) && statuses.some((s) => s === FulfillmentStatus.NEW || s === FulfillmentStatus.REJECTED)) status = OrderStatus.PARTIALLY_ACCEPTED;
    else if (statuses.every((s) => new Set<FulfillmentStatus>([FulfillmentStatus.ACCEPTED, FulfillmentStatus.PICKING, FulfillmentStatus.DISPATCHED, FulfillmentStatus.DELIVERED]).has(s))) status = OrderStatus.ACCEPTED;
    else if (terminal) status = OrderStatus.PARTIALLY_CANCELLED;
    await tx.customerOrder.update({ where: { id: orderId }, data: { status } });
  }
}
