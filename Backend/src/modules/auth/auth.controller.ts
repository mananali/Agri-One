import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public, Roles } from '../../common/auth.decorator';
import type { AuthenticatedRequest } from '../../common/auth.types';
import { AuthService } from './auth.service';
import { AuthRateLimitService } from './auth-rate-limit.service';
import { LoginDto, PrincipalCertificateApplicationDto, RegisterDto, RetailerBusinessProfileDto, SendPhoneOtpDto, TestRetailerLoginDto, UpdateProfileDto, UploadComplianceDocumentDto, VerifyPhoneOtpDto } from './auth.dto';
import { UpdateShopDetailsDto } from './shop-details.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly authRateLimit: AuthRateLimitService) {}

  @Post('register') @Public()
  @ApiOperation({ summary: 'Register a retailer or supplier business. Admin roles cannot self-register.' })
  register(@Body() dto: RegisterDto) { return this.auth.register(dto); }

  @Post('login') @Public()
  @ApiOperation({ summary: 'Sign in and receive a bearer token' })
  async login(@Req() request: Request, @Body() dto: LoginDto) {
    await this.authRateLimit.checkLogin(request.ip ?? request.socket.remoteAddress ?? 'unknown', dto.email);
    return this.auth.login(dto, request.ip ?? request.socket.remoteAddress ?? null);
  }

  @Post('test-retailer-login') @Public()
  @ApiOperation({ summary: 'Development-only login for the configured retailer test phone; disabled in production' })
  async testRetailerLogin(@Req() request: Request, @Body() dto: TestRetailerLoginDto) {
    await this.authRateLimit.checkTestLogin(request.ip ?? request.socket.remoteAddress ?? 'unknown', dto.phoneNumber);
    return this.auth.testRetailerLogin(dto.phoneNumber);
  }

  @Post('phone-otp/send') @Public()
  @ApiOperation({ summary: 'Send a phone verification code using the configured SMS provider' })
  async sendPhoneOtp(@Req() request: Request, @Body() dto: SendPhoneOtpDto) {
    this.auth.ensurePhoneVerificationConfigured();
    await this.authRateLimit.checkPhoneOtp(request.ip ?? request.socket.remoteAddress ?? 'unknown', dto.phoneNumber, 'SEND');
    return this.auth.sendPhoneOtp(dto.phoneNumber);
  }

  @Post('phone-otp/resend') @Public()
  @ApiOperation({ summary: 'Resend the current phone verification code' })
  async resendPhoneOtp(@Req() request: Request, @Body() dto: SendPhoneOtpDto) {
    this.auth.ensurePhoneVerificationConfigured();
    await this.authRateLimit.checkPhoneOtp(request.ip ?? request.socket.remoteAddress ?? 'unknown', dto.phoneNumber, 'RESEND');
    return this.auth.resendPhoneOtp(dto.phoneNumber);
  }

  @Post('phone-otp/verify') @Public()
  @ApiOperation({ summary: 'Verify a phone verification code' })
  async verifyPhoneOtp(@Req() request: Request, @Body() dto: VerifyPhoneOtpDto) {
    this.auth.ensurePhoneVerificationConfigured();
    await this.authRateLimit.checkPhoneOtp(request.ip ?? request.socket.remoteAddress ?? 'unknown', dto.phoneNumber, 'VERIFY');
    return this.auth.verifyPhoneOtp(dto.phoneNumber, dto.code);
  }

  @Get('me') @ApiBearerAuth()
  current(@Req() request: AuthenticatedRequest) { return this.auth.currentUser(request.user.sub); }

  @Post('me/profile-photo') @ApiBearerAuth() @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_request, file, callback) => callback(null, ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)),
  }))
  @ApiOperation({ summary: 'Upload the signed-in user profile photo' })
  uploadProfilePhoto(@Req() request: AuthenticatedRequest, @UploadedFile() file?: { originalname: string; mimetype: string; buffer: Buffer }) {
    if (!file) throw new BadRequestException('Choose a JPG, PNG, or WebP photo under 5 MB');
    const validSignature = file.mimetype === 'image/jpeg'
      ? file.buffer.subarray(0, 3).toString('hex') === 'ffd8ff'
      : file.mimetype === 'image/png'
        ? file.buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
        : file.buffer.subarray(0, 4).toString() === 'RIFF' && file.buffer.subarray(8, 12).toString() === 'WEBP';
    if (!validSignature) throw new BadRequestException('The photo contents do not match the selected image type');
    return this.auth.uploadProfilePhoto(request.user.sub, file);
  }

  @Get('me/profile-photo') @ApiBearerAuth()
  async profilePhoto(@Req() request: AuthenticatedRequest, @Res() response: Response) {
    const photo = await this.auth.getProfilePhoto(request.user.sub);
    response.setHeader('Cache-Control', 'private, no-store');
    response.type(photo.mimeType);
    return response.sendFile(photo.path);
  }

  @Patch('me') @ApiBearerAuth()
  @ApiOperation({ summary: 'Update the signed-in user and organization profile details' })
  updateCurrent(@Req() request: AuthenticatedRequest, @Body() dto: UpdateProfileDto) {
    return this.auth.updateProfile(request.user.sub, request.user.organizationId, dto);
  }

  @Get('me/shop-details') @ApiBearerAuth() @Roles('RETAILER')
  @ApiOperation({ summary: 'Read retailer shop details and verification lock status' })
  shopDetails(@Req() request: AuthenticatedRequest) {
    return this.auth.shopDetails(request.user.sub, request.user.organizationId);
  }

  @Patch('me/shop-details') @ApiBearerAuth() @Roles('RETAILER')
  @ApiOperation({ summary: 'Update retailer shop details before verification is approved' })
  updateShopDetails(@Req() request: AuthenticatedRequest, @Body() dto: UpdateShopDetailsDto) {
    return this.auth.updateShopDetails(request.user.sub, request.user.organizationId, dto);
  }

  @Get('me/retailer-profile') @ApiBearerAuth() @Roles('RETAILER')
  retailerBusinessProfile(@Req() request: AuthenticatedRequest) { return this.auth.retailerBusinessProfile(request.user.sub, request.user.organizationId); }

  @Patch('me/retailer-profile') @ApiBearerAuth() @Roles('RETAILER')
  updateRetailerBusinessProfile(@Req() request: AuthenticatedRequest, @Body() dto: RetailerBusinessProfileDto) { return this.auth.updateRetailerBusinessProfile(request.user.sub, request.user.organizationId, dto); }

  @Get('me/documents') @ApiBearerAuth()
  @ApiOperation({ summary: 'List compliance document review statuses for the signed-in organization' })
  documents(@Req() request: AuthenticatedRequest) {
    return this.auth.listDocuments(request.user.sub, request.user.organizationId);
  }

  @Post('me/documents') @ApiBearerAuth() @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: 8 * 1024 * 1024 },
    fileFilter: (_request, file, callback) => callback(null, ['application/pdf', 'image/jpeg', 'image/png'].includes(file.mimetype)),
  }))
  @ApiOperation({ summary: 'Upload a private supporting ID or business license document' })
  uploadDocument(@Req() request: AuthenticatedRequest, @Body() dto: UploadComplianceDocumentDto, @UploadedFile() file?: { originalname: string; mimetype: string; buffer: Buffer }) {
    if (!file) throw new BadRequestException('Choose a PDF, JPG, or PNG document under 8 MB');
    const validSignature = file.mimetype === 'application/pdf' ? file.buffer.subarray(0, 5).toString() === '%PDF-' : file.mimetype === 'image/png' ? file.buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' : file.buffer.subarray(0, 3).toString('hex') === 'ffd8ff';
    if (!validSignature) throw new BadRequestException('The file contents do not match the selected document type');
    return this.auth.uploadDocument(request.user.sub, request.user.organizationId, dto.documentType, file);
  }

  @Get('me/documents/:id/file') @ApiBearerAuth()
  async downloadDocument(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Res() response: Response) {
    const file = await this.auth.getDocumentFile(request.user.sub, request.user.organizationId, id);
    response.setHeader('Cache-Control', 'private, no-store');
    response.download(file.path, file.originalName);
  }

  @Delete('me/documents/:id') @ApiBearerAuth()
  deleteDocument(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.auth.deleteDocument(request.user.sub, request.user.organizationId, id);
  }

  @Get('me/certificate-applications') @ApiBearerAuth()
  listCertificateApplications(@Req() request: AuthenticatedRequest) {
    return this.auth.listCertificateApplications(request.user.sub, request.user.organizationId);
  }

  @Post('me/certificate-applications') @ApiBearerAuth()
  applyForPrincipalCertificate(@Req() request: AuthenticatedRequest, @Body() dto: PrincipalCertificateApplicationDto) {
    return this.auth.applyForPrincipalCertificate(request.user.sub, request.user.organizationId, dto);
  }

  @Get('me/wallet') @ApiBearerAuth()
  wallet(@Req() request: AuthenticatedRequest) {
    return this.auth.wallet(request.user.sub, request.user.organizationId);
  }
}
