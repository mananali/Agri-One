import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, Res, UploadedFile, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { randomUUID } from 'node:crypto';
import type { HomeOfferPoster } from '../../common/home-offer-posters';
import { Roles } from '../../common/auth.decorator';
import type { AuthenticatedRequest } from '../../common/auth.types';
import { CloudinaryService } from '../../common/cloudinary.service';
import { imageUploadOptions } from '../../common/image-upload';
import { AdminCatalogStatusDto, AdminListQueryDto, AdminNamedRecordDto, AdminNotificationDto, AdminOfferDto, AdminOrganizationsQueryDto, AdminOrderDeliveryAddressDto, AdminOrderStatusDto, AdminPaymentStatusDto, AdminPermissionsDto, AdminProductDto, AdminPromotionDto, AdminSettingDto, AdminShipmentAssignmentDto, AdminShipmentStatusDto, AdminUserStatusDto, CloudinaryImageUploadDto, DeleteCloudinaryImageDto, MobileHomeProductSectionsDto, MobileHomeTopSellingDto, ReorderHomeOfferPostersDto, ReviewCertificateApplicationDto, ReviewKycDocumentDto, ReviewOrganizationDto, ReviewProductDto, ReviewReturnRequestDto, RetailerCreditLimitDto, SupplierPermissionsDto, UpdateHomeOfferPosterDto } from './admin.dto';
import { AdminService } from './admin.service';
import { UpdateShopDetailsDto } from '../auth/shop-details.dto';

@ApiTags('admin')
@ApiBearerAuth()
@Roles('ADMIN', 'WAREHOUSE', 'DELIVERY', 'FINANCE', 'SUPPORT')
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService, private readonly cloudinary: CloudinaryService) {}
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
  @Post('products/image') @UseInterceptors(FileInterceptor('image', imageUploadOptions()))
  async uploadProductImage(@UploadedFile() file?: { originalname: string; mimetype: string; buffer: Buffer }) {
    if (!file) throw new BadRequestException('Choose a JPG, PNG, WebP, or AVIF image under 5 MB');
    const image = await this.cloudinary.uploadImage(file, 'agri-one/products');
    return { imageUrl: image.secureUrl, publicId: image.publicId };
  }
  @Post('products/images') @UseInterceptors(FilesInterceptor('images', 8, imageUploadOptions(8)))
  async uploadProductImages(@UploadedFiles() files?: Array<{ originalname: string; mimetype: string; buffer: Buffer }>) {
    if (!files?.length) throw new BadRequestException('Choose up to 8 JPG, PNG, WebP, or AVIF images under 5 MB each');
    const images = await this.cloudinary.uploadImages(files, 'agri-one/products');
    return { imageUrls: images.map((image) => image.secureUrl), publicIds: images.map((image) => image.publicId), images: images.map((image) => ({ imageUrl: image.secureUrl, publicId: image.publicId })) };
  }
  @Post('media/images') @UseInterceptors(FileInterceptor('file', imageUploadOptions()))
  async uploadMediaImage(@Body() dto: CloudinaryImageUploadDto, @UploadedFile() file?: { originalname: string; mimetype: string; buffer: Buffer }) {
    if (!file) throw new BadRequestException('Choose an image under 5 MB');
    const image = await this.cloudinary.uploadImage(file, `agri-one/${dto.folder}`);
    return { secureUrl: image.secureUrl, imageUrl: image.secureUrl, publicId: image.publicId };
  }
  @Post('media/images/batch') @UseInterceptors(FilesInterceptor('files', 8, imageUploadOptions(8)))
  async uploadMediaImages(@Body() dto: CloudinaryImageUploadDto, @UploadedFiles() files?: Array<{ originalname: string; mimetype: string; buffer: Buffer }>) {
    if (!files?.length) throw new BadRequestException('Choose between one and eight images under 5 MB each');
    const images = await this.cloudinary.uploadImages(files, `agri-one/${dto.folder}`);
    return { images: images.map((image) => ({ secureUrl: image.secureUrl, imageUrl: image.secureUrl, publicId: image.publicId })) };
  }
  @Delete('media/images') async deleteMediaImage(@Body() dto: DeleteCloudinaryImageDto) {
    if (await this.admin.isCloudinaryImageInUse(dto.publicId)) throw new ConflictException('Remove this image from its saved record before deleting it');
    await this.cloudinary.deleteImage(dto.publicId);
    return { publicId: dto.publicId, deleted: true };
  }
  @Get('users') users(@Query() query: AdminListQueryDto) { return this.admin.users(query); }
  @Get('users/:id') userAccountDetail(@Param('id') id: string) { return this.admin.userAccountDetail(id); }
  @Patch('users/:id/status') setUserStatus(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AdminUserStatusDto) { return this.admin.setUserStatus(req.user.sub, id, dto); }
  @Patch('users/:id/permissions') setUserPermissions(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AdminPermissionsDto) { return this.admin.setUserPermissions(req.user.sub, id, dto); }
  @Patch('suppliers/:id/permissions') setSupplierPermissions(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: SupplierPermissionsDto) { return this.admin.setSupplierPermissions(req.user.sub, id, dto); }
  @Get('orders') orders(@Query() query: AdminListQueryDto) { return this.admin.orders(query); }
  @Delete('orders/:id/confirmed-list') removeConfirmedOrder(@Req() req: AuthenticatedRequest, @Param('id') id: string) { return this.admin.removeConfirmedOrder(req.user.sub, id); }
  @Patch('orders/:id/delivery-address') updateOrderDeliveryAddress(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AdminOrderDeliveryAddressDto) { return this.admin.updateOrderDeliveryAddress(req.user.sub, id, dto); }
  @Patch('orders/:id/status') setOrderStatus(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AdminOrderStatusDto) { return this.admin.setOrderStatus(req.user.sub, id, dto); }
  @Post('orders/:id/images') @UseInterceptors(FilesInterceptor('images', 8, imageUploadOptions(8)))
  async uploadOrderImages(@Req() req: AuthenticatedRequest, @Param('id') id: string, @UploadedFiles() files?: Array<{ originalname: string; mimetype: string; buffer: Buffer }>) {
    if (!files?.length) throw new BadRequestException('Choose one to eight order images under 5 MB each');
    const images = await this.cloudinary.uploadImages(files, 'agri-one/orders');
    try { return await this.admin.addOrderImages(req.user.sub, id, images); }
    catch (error) { await Promise.allSettled(images.map((image) => this.cloudinary.deleteImage(image.publicId))); throw error; }
  }
  @Delete('orders/:id/images')
  async deleteOrderImage(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: DeleteCloudinaryImageDto) {
    const removed = await this.admin.removeOrderImage(req.user.sub, id, dto.publicId);
    await this.cloudinary.deleteImage(removed.removedPublicId);
    return { id, publicId: removed.removedPublicId, deleted: true };
  }
  @Get('catalog-structure') catalogStructure() { return this.admin.organizationsListRecords(); }
  @Get('home-category-cards') homeCategoryCards() { return this.admin.homeCategoryCards(); }
  @Delete('home-category-cards/:slug/image') async removeHomeCategoryCardImage(@Req() req: AuthenticatedRequest, @Param('slug') slug: string) {
    const result = await this.admin.removeHomeCategoryCardImage(req.user.sub, slug);
    if (result.imagePublicId) await this.cloudinary.deleteImage(result.imagePublicId).catch(() => undefined);
    return { slug: result.slug, removed: result.removed };
  }
  @Get('homepage/hero-banners') homepageHeroBanners() { return this.admin.homepageHeroBanners(); }
  @Post('homepage/hero-banners/:id/image') @UseInterceptors(FileInterceptor('image', imageUploadOptions()))
  async uploadHomepageHeroBannerImage(@Req() req: AuthenticatedRequest, @Param('id') id: string, @UploadedFile() file?: { originalname: string; mimetype: string; buffer: Buffer }) {
    if (!file) throw new BadRequestException('Choose a JPG, PNG, WebP, or AVIF image under 5 MB');
    const image = await this.cloudinary.uploadImage(file, 'agri-one/banners');
    try {
      const previous = (await this.admin.homepageHeroBanners()).find((banner) => banner.id === id);
      const banners = await this.admin.saveHomepageHeroBannerImage(req.user.sub, id, image.secureUrl, image.publicId);
      if (previous?.publicId) await this.cloudinary.deleteImage(previous.publicId).catch(() => undefined);
      return banners;
    } catch (error) {
      await this.cloudinary.deleteImage(image.publicId).catch(() => undefined);
      throw error;
    }
  }
  @Delete('homepage/hero-banners/:id/image')
  async resetHomepageHeroBannerImage(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const result = await this.admin.resetHomepageHeroBannerImage(req.user.sub, id);
    if (result.removedPublicId) await this.cloudinary.deleteImage(result.removedPublicId).catch(() => undefined);
    return result.banners;
  }
  @Get('promotions/home-posters') mobileHomeOfferPosters() { return this.admin.homeOfferPosters(); }
  @Post('promotions/home-posters') @UseInterceptors(FilesInterceptor('images', 10, imageUploadOptions(10)))
  async uploadMobileHomeOfferPosters(@Req() req: AuthenticatedRequest, @UploadedFiles() files?: Array<{ originalname: string; mimetype: string; buffer: Buffer }>) {
    if (!files?.length) throw new BadRequestException('Choose at least one poster image under 5 MB');
    const images = await this.cloudinary.uploadImages(files, 'agri-one/banners');
    const uploaded: HomeOfferPoster[] = [];
    try {
      for (const [index, image] of images.entries()) uploaded.push({ id: randomUUID(), imageUrl: image.secureUrl, publicId: image.publicId, title: files[index]?.originalname.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 120) || 'Offer poster', startsAt: null, endsAt: null, isActive: true });
      return await this.admin.addHomeOfferPosters(req.user.sub, uploaded);
    } catch (error) {
      await Promise.allSettled(images.map((image) => this.cloudinary.deleteImage(image.publicId)));
      throw error;
    }
  }
  @Delete('promotions/home-posters/:id')
  async deleteMobileHomeOfferPoster(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const removed = await this.admin.deleteHomeOfferPoster(req.user.sub, id);
    if (removed.publicId) await this.cloudinary.deleteImage(removed.publicId).catch(() => undefined);
    return { id: removed.id };
  }
  @Patch('promotions/home-posters/:id') updateMobileHomeOfferPoster(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: UpdateHomeOfferPosterDto) { return this.admin.updateHomeOfferPoster(req.user.sub, id, dto); }
  @Post('promotions/home-posters/reorder') reorderMobileHomeOfferPosters(@Req() req: AuthenticatedRequest, @Body() dto: ReorderHomeOfferPostersDto) { return this.admin.reorderHomeOfferPosters(req.user.sub, dto); }
  @Post('home-category-cards/:slug/image') @UseInterceptors(FileInterceptor('image', imageUploadOptions()))
  async uploadHomeCategoryCardImage(@Req() req: AuthenticatedRequest, @Param('slug') slug: string, @UploadedFile() file?: { originalname: string; mimetype: string; buffer: Buffer }) {
    if (!(await this.admin.isActiveHomeCategory(slug))) throw new BadRequestException('Choose an active category for the homepage card');
    if (!file) throw new BadRequestException('Choose a JPG, PNG, WebP, or AVIF image under 5 MB');
    const image = await this.cloudinary.uploadImage(file, 'agri-one/categories');
    try {
      const previous = await this.admin.homeCategoryCardPublicId(slug);
      const saved = await this.admin.saveHomeCategoryCardImage(req.user.sub, slug, image.secureUrl, image.publicId);
      if (previous && previous !== image.publicId) await this.cloudinary.deleteImage(previous).catch(() => undefined);
      return saved;
    } catch (error) {
      await this.cloudinary.deleteImage(image.publicId).catch(() => undefined);
      throw error;
    }
  }
  @Post('categories/:id/image') @UseInterceptors(FileInterceptor('image', imageUploadOptions()))
  async uploadCategoryImage(@Req() req: AuthenticatedRequest, @Param('id') id: string, @UploadedFile() file?: { originalname: string; mimetype: string; buffer: Buffer }) {
    if (!file) throw new BadRequestException('Choose an image under 5 MB');
    const image = await this.cloudinary.uploadImage(file, 'agri-one/categories');
    try {
      const saved = await this.admin.saveCategoryImage(req.user.sub, id, image.secureUrl, image.publicId);
      return saved;
    } catch (error) { await this.cloudinary.deleteImage(image.publicId).catch(() => undefined); throw error; }
  }
  @Post('categories') createCategory(@Req() req: AuthenticatedRequest, @Body() dto: AdminNamedRecordDto) { return this.admin.createCategory(req.user.sub, dto); }
  @Delete('categories/:id')
  async deleteCategory(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const removed = await this.admin.deleteCategory(req.user.sub, id);
    for (const publicId of [removed.imagePublicId, removed.homeCategoryCardPublicId]) if (publicId) await this.cloudinary.deleteImage(publicId).catch(() => undefined);
    return { id: removed.id, deleted: true };
  }
  @Patch('categories/:id/status') setCategoryStatus(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AdminCatalogStatusDto) { return this.admin.setCatalogStatus(req.user.sub, 'category', id, dto.isActive); }
  @Post('brands') createBrand(@Req() req: AuthenticatedRequest, @Body() dto: AdminNamedRecordDto) { return this.admin.createBrand(req.user.sub, dto); }
  @Delete('brands/:id')
  async deleteBrand(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const removed = await this.admin.deleteBrand(req.user.sub, id);
    if (removed.imagePublicId) await this.cloudinary.deleteImage(removed.imagePublicId).catch(() => undefined);
    return { id: removed.id, deleted: true };
  }
  @Patch('brands/:id') updateBrand(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AdminNamedRecordDto) { return this.admin.updateBrand(req.user.sub, id, dto); }
  @Post('brands/image') @UseInterceptors(FileInterceptor('image', imageUploadOptions()))
  async uploadBrandImage(@UploadedFile() file?: { originalname: string; mimetype: string; buffer: Buffer }) {
    if (!file) throw new BadRequestException('Choose a JPG, PNG, WebP, or AVIF image under 5 MB');
    const image = await this.cloudinary.uploadImage(file, 'agri-one/categories');
    return { imageUrl: image.secureUrl, publicId: image.publicId };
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
