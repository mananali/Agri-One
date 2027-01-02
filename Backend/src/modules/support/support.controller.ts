import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public, Roles } from '../../common/auth.decorator';
import type { AuthenticatedRequest } from '../../common/auth.types';
import { AuthRateLimitService } from '../auth/auth-rate-limit.service';
import { CreateSupportTicketDto, CreateWebsiteComplaintDto, UpdateSupportTicketDto } from './support.dto';
import { SupportService } from './support.service';

@ApiTags('support')
@ApiBearerAuth()
@Controller('support')
export class SupportController {
  constructor(private readonly support: SupportService, private readonly rateLimit: AuthRateLimitService) {}
  @Post('contact') @Public()
  async createWebsiteComplaint(@Req() request: Request, @Body() dto: CreateWebsiteComplaintDto) {
    await this.rateLimit.checkWebsiteComplaint(request.ip ?? request.socket.remoteAddress ?? 'unknown', dto.email);
    return this.support.createWebsiteComplaint(dto);
  }
  @Get('contact/:trackingToken') @Public()
  async getWebsiteComplaintStatus(@Req() request: Request, @Param('trackingToken') trackingToken: string) {
    await this.rateLimit.checkWebsiteComplaintStatus(request.ip ?? request.socket.remoteAddress ?? 'unknown', trackingToken);
    return this.support.getWebsiteComplaintStatus(trackingToken);
  }
  @Get('tickets') @Roles('RETAILER') list(@Req() request: AuthenticatedRequest) { return this.support.list(request.user); }
  @Post('tickets') @Roles('RETAILER') create(@Req() request: AuthenticatedRequest, @Body() dto: CreateSupportTicketDto) { return this.support.create(request.user, dto); }
  @Get('admin/tickets') @Roles('ADMIN', 'SUPPORT') listForSupport(@Req() request: AuthenticatedRequest) { return this.support.listForSupport(request.user); }
  @Patch('admin/tickets/:id') @Roles('ADMIN', 'SUPPORT') updateForSupport(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Body() dto: UpdateSupportTicketDto) { return this.support.updateForSupport(request.user, id, dto); }
}
