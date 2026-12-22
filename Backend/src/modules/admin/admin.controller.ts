import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, Res, ServiceUnavailableException, UploadedFile, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import type { HomeOfferPoster } from '../../common/home-offer-posters';
import { Roles } from '../../common/auth.decorator';
import type { AuthenticatedRequest } from '../../common/auth.types';
import { AdminCatalogStatusDto, AdminListQueryDto, AdminNamedRecordDto, AdminNotificationDto, AdminOfferDto, AdminOrganizationsQueryDto, AdminOrderDeliveryAddressDto, AdminOrderStatusDto, AdminPaymentStatusDto, AdminPermissionsDto, AdminProductDto, AdminPromotionDto, AdminSettingDto, AdminShipmentAssignmentDto, AdminShipmentStatusDto, AdminUserStatusDto, MobileHomeProductSectionsDto, MobileHomeTopSellingDto, ReorderHomeOfferPostersDto, ReviewCertificateApplicationDto, ReviewKycDocumentDto, ReviewOrganizationDto, ReviewProductDto, ReviewReturnRequestDto, RetailerCreditLimitDto, SupplierPermissionsDto, UpdateHomeOfferPosterDto } from './admin.dto';
import { AdminService } from './admin.service';
import { UpdateShopDetailsDto } from '../auth/shop-details.dto';

const publicUploadsRoot = resolve(process.env.UPLOADS_DIR || join(process.cwd(), 'uploads'));
const productImageBucket = 'product-images';

function productImageStorageConfig() {
  const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!supabaseUrl || !secretKey) return null;
  return { supabaseUrl, secretKey };
}

function encodedStoragePath(path: string) {
  return path.split('/').map(encodeURIComponent).join('/');
}

async function uploadProductImageToStorage(file: { mimetype: string; buffer: Buffer }, extension: string) {
  const objectPath = `products/${randomUUID()}${extension}`;
  const config = productImageStorageConfig();
  if (!config) {
    const directory = join(publicUploadsRoot, 'products');
    const filename = basename(objectPath);
    try {
      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, filename), file.buffer, { flag: 'wx' });
      return `/uploads/products/${filename}`;
    } catch {
      throw new ServiceUnavailableException('Product image storage is unavailable; configure Supabase Storage or a writable UPLOADS_DIR');
    }
  }
  const { supabaseUrl, secretKey } = config;
  const response = await fetch(`${supabaseUrl}/storage/v1/object/${productImageBucket}/${encodedStoragePath(objectPath)}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${secretKey}`,
      apikey: secretKey,
      'content-type': file.mimetype,
      'cache-control': 'max-age=3600',
      'x-upsert': 'false',
    },
    body: new Uint8Array(file.buffer),
  }).catch(() => {
    throw new ServiceUnavailableException('Could not connect to Supabase Storage');
  });
  if (!response.ok) throw new ServiceUnavailableException(`Supabase Storage rejected the product image upload (${response.status})`);
  return `${supabaseUrl}/storage/v1/object/public/${productImageBucket}/${encodedStoragePath(objectPath)}`;
}

async function uploadHomepageHeroBannerToStorage(file: { mimetype: string; buffer: Buffer }, extension: string) {
  const objectPath = `home-hero-banners/${randomUUID()}${extension}`;
  const config = productImageStorageConfig();
  if (config) {
    const { supabaseUrl, secretKey } = config;
    const response = await fetch(`${supabaseUrl}/storage/v1/object/${productImageBucket}/${encodedStoragePath(objectPath)}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${secretKey}`,
        apikey: secretKey,
        'content-type': file.mimetype,
        'cache-control': 'max-age=3600',
        'x-upsert': 'false',
      },
      body: new Uint8Array(file.buffer),
    }).catch(() => {
      throw new ServiceUnavailableException('Could not connect to Supabase Storage');
    });
    if (!response.ok) throw new ServiceUnavailableException(`Supabase Storage rejected the homepage banner upload (${response.status})`);
    return `${supabaseUrl}/storage/v1/object/public/${productImageBucket}/${encodedStoragePath(objectPath)}`;
  }

  const directory = join(publicUploadsRoot, 'home-hero-banners');
  const filename = basename(objectPath);
  try {
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, filename), file.buffer, { flag: 'wx' });
    return `/uploads/${objectPath}`;
  } catch {
    throw new ServiceUnavailableException('Homepage banner storage is unavailable; configure Supabase Storage or a writable UPLOADS_DIR');
  }
}

@ApiTags('admin')
@ApiBearerAuth()
@Roles('ADMIN', 'WAREHOUSE', 'DELIVERY', 'FINANCE', 'SUPPORT')
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}
  @Get('access') access(@Req() req: AuthenticatedRequest) { return this.admin.adminAccess(req.user.sub); }
  @Get('overview') overview() { return this.admin.overview(); }
  @Get('organizations') organizations(@Query() query: AdminOrganizationsQueryDto) { return this.admin.organizations(query); }
  @Patch('organizations/:id/credit-limit') updateRetailerCreditLimit(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: RetailerCreditLimitDto) { return this.admin.updateRetailerCreditLimit(req.user.sub, id, dto.creditLimit ?? null); }
  @Patch('organizations/:id/shop-details') updateOrganizationShopDetails(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: UpdateShopDetailsDto) { return this.admin.updateOrganizationShopDetails(req.user.sub, id, dto); }
  @Patch('organizations/:id/verification') verifyOrganization(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: ReviewOrganizationDto) { return this.admin.reviewOrganization(req.user.sub, id, dto); }
  @Get('organizations/:organizationId/documents/:documentId/file') async complianceDocumentFile(@Param('organizationId') organizationId: string, @Param('documentId') documentId: string, @Res() response: Response) { const file = await this.admin.complianceDocumentFile(organizationId, documentId); response.setHeader('Cache-Control', 'private, no-store'); response.type(file.mimeType); response.download(file.path, file.originalName); }
  @Patch('organizations/:organizationId/documents/:documentId/review') reviewComplianceDocument(@Req() req: AuthenticatedRequest, @Param('organizationId') organizationId: string, @Param('documentId') documentId: string, @Body() dto: ReviewKycDocumentDto) { return this.admin.reviewComplianceDocument(req.user.sub, organizationId, documentId, dto); }
  @Patch('organizations/:organizationId/certificate-applications/:applicationId/review') reviewCertificateApplication(@Req() req: AuthenticatedRequest, @Param('organizationId') organizationId: string, @Param('applicationId') applicationId: string, @Body() dto: ReviewCertificateApplicationDto) { return this.admin.reviewCertificateApplication(req.user.sub, organizationId, applicationId, dto); }
  @Patch('orders/:orderNumber/returns/:returnId/review') reviewOrderReturn(@Req() req: AuthenticatedRequest, @Param('orderNumber') orderNumber: string, @Param('returnId') returnId: string, @Body() dto: ReviewReturnRequestDto) { return this.admin.reviewReturnRequest(req.user.sub, orderNumber, returnId, dto); }
  @Get('products/pending') pendingProducts(@Query('page') page?: string) {
    const pageNumber = page === undefined ? 1 : Number(page);
    if (!Number.isInteger(pageNumber) || pageNumber < 1) throw new BadRequestException('page must be a positive integer');
    return this.admin.pendingProducts(pageNumber);
  }
  @Get('products') products(@Query() query: AdminListQueryDto) { return this.admin.listProducts(query); }
  @Post('products') createProduct(@Req() req: AuthenticatedRequest, @Body() dto: AdminProductDto) { return this.admin.createProduct(req.user.sub, dto); }
  @Patch('products/:id') updateProduct(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AdminProductDto) { return this.admin.updateProduct(req.user.sub, id, dto); }
  @Delete('products/:id') deleteProduct(@Req() req: AuthenticatedRequest, @Param('id') id: string) { return this.admin.deleteProduct(req.user.sub, id); }
  @Patch('products/:id/archive') archiveProduct(@Req() req: AuthenticatedRequest, @Param('id') id: string) { return this.admin.archiveProduct(req.user.sub, id); }
  @Patch('offers/:id') updateOffer(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AdminOfferDto) { return this.admin.updateOffer(req.user.sub, id, dto); }
  @Patch('products/:id/review') reviewProduct(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: ReviewProductDto) { return this.admin.reviewProduct(req.user.sub, id, dto); }
  @Post('products/image') @UseInterceptors(FileInterceptor('image', { limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (_req, file, callback) => callback(null, ['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.mimetype)) }))
  async uploadProductImage(@UploadedFile() file?: { originalname: string; mimetype: string; buffer: Buffer }) {
    if (!file) throw new BadRequestException('Choose a JPG, PNG, WebP, or AVIF image under 5 MB');
    const extension = ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/avif': '.avif' } as Record<string, string>)[file.mimetype];
    if (!extension) throw new BadRequestException('Unsupported image type');
    return { imageUrl: await uploadProductImageToStorage(file, extension) };
  }
  @Post('products/images') @UseInterceptors(FilesInterceptor('images', 8, { limits: { files: 8, fileSize: 5 * 1024 * 1024 }, fileFilter: (_req, file, callback) => callback(null, ['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.mimetype)) }))
  async uploadProductImages(@UploadedFiles() files?: Array<{ originalname: string; mimetype: string; buffer: Buffer }>) {
    if (!files?.length) throw new BadRequestException('Choose up to 8 JPG, PNG, WebP, or AVIF images under 5 MB each');
    const imageUrls: string[] = [];
    for (const file of files) {
      const extension = ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/avif': '.avif' } as Record<string, string>)[file.mimetype];
      if (!extension) throw new BadRequestException('Unsupported image type');
      imageUrls.push(await uploadProductImageToStorage(file, extension));
    }
    return { imageUrls };
  }
  @Get('users') users(@Query() query: AdminListQueryDto) { return this.admin.users(query); }
  @Get('users/:id') userAccountDetail(@Param('id') id: string) { return this.admin.userAccountDetail(id); }
  @Patch('users/:id/status') setUserStatus(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AdminUserStatusDto) { return this.admin.setUserStatus(req.user.sub, id, dto); }
  @Patch('users/:id/permissions') setUserPermissions(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AdminPermissionsDto) { return this.admin.setUserPermissions(req.user.sub, id, dto); }
  @Patch('suppliers/:id/permissions') setSupplierPermissions(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: SupplierPermissionsDto) { return this.admin.setSupplierPermissions(req.user.sub, id, dto); }
  @Get('orders') orders(@Query() query: AdminListQueryDto) { return this.admin.orders(query); }
  @Patch('orders/:id/delivery-address') updateOrderDeliveryAddress(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AdminOrderDeliveryAddressDto) { return this.admin.updateOrderDeliveryAddress(req.user.sub, id, dto); }
  @Patch('orders/:id/status') setOrderStatus(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AdminOrderStatusDto) { return this.admin.setOrderStatus(req.user.sub, id, dto); }
  @Get('catalog-structure') catalogStructure() { return this.admin.organizationsListRecords(); }
  @Get('home-category-cards') homeCategoryCards() { return this.admin.homeCategoryCards(); }
  @Get('homepage/hero-banners') homepageHeroBanners() { return this.admin.homepageHeroBanners(); }
  @Post('homepage/hero-banners/:id/image') @UseInterceptors(FileInterceptor('image', { limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (_req, file, callback) => callback(null, ['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.mimetype)) }))
  async uploadHomepageHeroBannerImage(@Req() req: AuthenticatedRequest, @Param('id') id: string, @UploadedFile() file?: { originalname: string; mimetype: string; buffer: Buffer }) {
    if (!file) throw new BadRequestException('Choose a JPG, PNG, WebP, or AVIF image under 5 MB');
    const extension = ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/avif': '.avif' } as Record<string, string>)[file.mimetype];
    if (!extension) throw new BadRequestException('Unsupported image type');
    const imageUrl = await uploadHomepageHeroBannerToStorage(file, extension);
    try {
      const previousImageUrl = (await this.admin.homepageHeroBanners()).find((banner) => banner.id === id)?.imageUrl;
      const banners = await this.admin.saveHomepageHeroBannerImage(req.user.sub, id, imageUrl);
      const prefix = '/uploads/home-hero-banners/';
      if (previousImageUrl?.startsWith(prefix)) await unlink(join(publicUploadsRoot, 'home-hero-banners', basename(previousImageUrl))).catch(() => undefined);
      return banners;
    } catch (error) {
      const prefix = '/uploads/home-hero-banners/';
      if (imageUrl.startsWith(prefix)) await unlink(join(publicUploadsRoot, 'home-hero-banners', basename(imageUrl))).catch(() => undefined);
      throw error;
    }
  }
  @Delete('homepage/hero-banners/:id/image')
  async resetHomepageHeroBannerImage(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const result = await this.admin.resetHomepageHeroBannerImage(req.user.sub, id);
    const prefix = '/uploads/home-hero-banners/';
    const removedImageUrl = result.removedImageUrl;
    if (removedImageUrl?.startsWith(prefix)) await unlink(join(publicUploadsRoot, 'home-hero-banners', basename(removedImageUrl))).catch(() => undefined);
    return result.banners;
  }
  @Get('promotions/home-posters') mobileHomeOfferPosters() { return this.admin.homeOfferPosters(); }
  @Post('promotions/home-posters') @UseInterceptors(FilesInterceptor('images', 10, { limits: { files: 10, fileSize: 5 * 1024 * 1024 }, fileFilter: (_req, file, callback) => callback(['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.mimetype) ? null : new BadRequestException('Choose JPG, PNG, WebP, or AVIF posters'), ['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.mimetype)) }))
  async uploadMobileHomeOfferPosters(@Req() req: AuthenticatedRequest, @UploadedFiles() files?: Array<{ originalname: string; mimetype: string; buffer: Buffer }>) {
    if (!files?.length) throw new BadRequestException('Choose at least one poster image under 5 MB');
    const directory = join(publicUploadsRoot, 'home-offer-posters');
    await mkdir(directory, { recursive: true });
    const uploaded: HomeOfferPoster[] = [];
    try {
      for (const file of files) {
        const extension = ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/avif': '.avif' } as Record<string, string>)[file.mimetype];
        const id = randomUUID();
        const imageUrl = `/uploads/home-offer-posters/${id}${extension}`;
        await writeFile(join(directory, `${id}${extension}`), file.buffer, { flag: 'wx' });
        uploaded.push({ id, imageUrl, title: file.originalname.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 120) || 'Offer poster', startsAt: null, endsAt: null, isActive: true });
      }
      return await this.admin.addHomeOfferPosters(req.user.sub, uploaded);
    } catch (error) {
      await Promise.all(uploaded.map((poster) => unlink(join(directory, basename(poster.imageUrl))).catch(() => undefined)));
      throw error;
    }
  }
  @Delete('promotions/home-posters/:id')
  async deleteMobileHomeOfferPoster(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const removed = await this.admin.deleteHomeOfferPoster(req.user.sub, id);
    const prefix = '/uploads/home-offer-posters/';
    if (removed.imageUrl.startsWith(prefix)) await unlink(join(publicUploadsRoot, 'home-offer-posters', basename(removed.imageUrl))).catch(() => undefined);
    return { id: removed.id };
  }
  @Patch('promotions/home-posters/:id') updateMobileHomeOfferPoster(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: UpdateHomeOfferPosterDto) { return this.admin.updateHomeOfferPoster(req.user.sub, id, dto); }
  @Post('promotions/home-posters/reorder') reorderMobileHomeOfferPosters(@Req() req: AuthenticatedRequest, @Body() dto: ReorderHomeOfferPostersDto) { return this.admin.reorderHomeOfferPosters(req.user.sub, dto); }
  @Post('home-category-cards/:slug/image') @UseInterceptors(FileInterceptor('image', { limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (_req, file, callback) => callback(null, ['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.mimetype)) }))
  async uploadHomeCategoryCardImage(@Req() req: AuthenticatedRequest, @Param('slug') slug: string, @UploadedFile() file?: { originalname: string; mimetype: string; buffer: Buffer }) {
    if (!(await this.admin.isActiveHomeCategory(slug))) throw new BadRequestException('Choose an active category for the homepage card');
    if (!file) throw new BadRequestException('Choose a JPG, PNG, WebP, or AVIF image under 5 MB');
    const extension = ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/avif': '.avif' } as Record<string, string>)[file.mimetype];
    if (!extension) throw new BadRequestException('Unsupported image type');
    const directory = join(publicUploadsRoot, 'category-cards');
    await mkdir(directory, { recursive: true });
    const filename = `${slug}-${randomUUID()}${extension}`;
    await writeFile(join(directory, filename), file.buffer, { flag: 'wx' });
    return this.admin.saveHomeCategoryCardImage(req.user.sub, slug, `/uploads/category-cards/${filename}`);
  }
  @Post('categories') createCategory(@Req() req: AuthenticatedRequest, @Body() dto: AdminNamedRecordDto) { return this.admin.createCategory(req.user.sub, dto); }
  @Patch('categories/:id/status') setCategoryStatus(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AdminCatalogStatusDto) { return this.admin.setCatalogStatus(req.user.sub, 'category', id, dto.isActive); }
  @Post('brands') createBrand(@Req() req: AuthenticatedRequest, @Body() dto: AdminNamedRecordDto) { return this.admin.createBrand(req.user.sub, dto); }
  @Patch('brands/:id') updateBrand(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AdminNamedRecordDto) { return this.admin.updateBrand(req.user.sub, id, dto); }
  @Post('brands/image') @UseInterceptors(FileInterceptor('image', { limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (_req, file, callback) => callback(null, ['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.mimetype)) }))
  async uploadBrandImage(@UploadedFile() file?: { originalname: string; mimetype: string; buffer: Buffer }) {
    if (!file) throw new BadRequestException('Choose a JPG, PNG, WebP, or AVIF image under 5 MB');
    const extension = ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/avif': '.avif' } as Record<string, string>)[file.mimetype];
    if (!extension) throw new BadRequestException('Unsupported image type');
    const directory = join(publicUploadsRoot, 'brands');
    await mkdir(directory, { recursive: true });
    const filename = `${randomUUID()}${extension}`;
    await writeFile(join(directory, filename), file.buffer, { flag: 'wx' });
    return { imageUrl: `/uploads/brands/${filename}` };
  }
  @Patch('brands/:id/status') setBrandStatus(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AdminCatalogStatusDto) { return this.admin.setCatalogStatus(req.user.sub, 'brand', id, dto.isActive); }
  @Get('inventory') inventory() { return this.admin.inventory(); }
  @Get('deliveries') deliveries() { return this.admin.deliveries(); }
  @Patch('deliveries/:id/assignment') assignDelivery(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AdminShipmentAssignmentDto) { return this.admin.assignDelivery(req.user.sub, id, dto.assignedUserId); }
  @Patch('deliveries/:id/status') setDeliveryStatus(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AdminShipmentStatusDto) { return this.admin.setDeliveryStatus(req.user.sub, id, dto); }
  @Get('ledger') ledger() { return this.admin.ledger(); }
  @Patch('payments/:id/status') setPaymentStatus(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AdminPaymentStatusDto) { return this.admin.setPaymentStatus(req.user.sub, id, dto); }
  @Get('reports') reports() { return this.admin.reports(); }
  @Get('notifications') notifications() { return this.admin.notifications(); }
  @Post('notifications') createNotification(@Req() req: AuthenticatedRequest, @Body() dto: AdminNotificationDto) { return this.admin.createNotification(req.user.sub, dto); }
  @Patch('notifications/:id/status') setNotificationStatus(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AdminCatalogStatusDto) { return this.admin.setNotificationStatus(req.user.sub, id, dto.isActive); }
  @Get('settings') settings() { return this.admin.settings(); }
  @Put('settings/:key') updateSetting(@Req() req: AuthenticatedRequest, @Param('key') key: string, @Body() dto: AdminSettingDto) { return this.admin.updateSetting(req.user.sub, key, dto.value); }
  @Put('homepage/product-sections') saveHomepageProductSections(@Req() req: AuthenticatedRequest, @Body() dto: MobileHomeProductSectionsDto) { return this.admin.saveMobileHomeProductSections(req.user.sub, dto); }
  @Put('homepage/top-selling') saveHomepageTopSelling(@Req() req: AuthenticatedRequest, @Body() dto: MobileHomeTopSellingDto) { return this.admin.updateSetting(req.user.sub, 'mobile.home.top-selling', { enabled: dto.enabled, title: dto.title, subtitle: dto.subtitle, productIds: dto.productIds }); }
  @Put('mobile-home/product-sections') saveMobileHomeProductSections(@Req() req: AuthenticatedRequest, @Body() dto: MobileHomeProductSectionsDto) { return this.admin.saveMobileHomeProductSections(req.user.sub, dto); }
  @Put('mobile-home/top-selling') saveMobileHomeTopSelling(@Req() req: AuthenticatedRequest, @Body() dto: MobileHomeTopSellingDto) { return this.admin.updateSetting(req.user.sub, 'mobile.home.top-selling', { enabled: dto.enabled, title: dto.title, subtitle: dto.subtitle, productIds: dto.productIds }); }
  @Get('promotions') promotions() { return this.admin.promotions(true); }
  @Post('promotions') createPromotion(@Req() req: AuthenticatedRequest, @Body() dto: AdminPromotionDto) { return this.admin.createPromotion(req.user.sub, dto); }
  @Patch('promotions/:id/status') setPromotionStatus(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AdminCatalogStatusDto) { return this.admin.setPromotionStatus(req.user.sub, id, dto.isActive); }
}
