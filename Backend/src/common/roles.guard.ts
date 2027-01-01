import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@prisma/client';
import { ROLES_KEY } from './auth.decorator';
import type { AuthenticatedRequest } from './auth.types';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly prisma: PrismaService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const roles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [context.getHandler(), context.getClass()]);
    if (!roles?.length) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user || !roles.includes(request.user.role)) throw new ForbiddenException('Your role cannot perform this action');
    if (['ADMIN', 'WAREHOUSE', 'DELIVERY', 'FINANCE', 'SUPPORT'].includes(request.user.role) && request.baseUrl.includes('/admin')) {
      const section = request.originalUrl.split('/admin/')[1]?.split(/[/?]/)[0] ?? '';
      const permissionBySection: Record<string, string> = { overview: 'DASHBOARD', products: 'PRODUCTS', categories: 'PRODUCTS', brands: 'PRODUCTS', media: 'PRODUCTS', homepage: 'PRODUCTS', 'home-category-cards': 'PRODUCTS', 'catalog-structure': 'PRODUCTS', promotions: 'PROMOTIONS', organizations: 'RETAILERS', users: 'STAFF', orders: 'ORDERS', returns: 'RETURNS', offers: 'PRODUCTS', inventory: 'PRODUCTS', ledger: 'FINANCE', payments: 'FINANCE', finance: 'FINANCE', deliveries: 'DELIVERY', reports: 'REPORTS', 'business-dashboard': 'REPORTS', notifications: 'NOTIFICATIONS', settings: 'SETTINGS', backups: 'SETTINGS', 'mobile-home': 'SETTINGS', purchases: 'PURCHASING', staff: 'STAFF', activity: 'ACTIVITY', errors: 'ACTIVITY' };
      const required = permissionBySection[section];
      if (required) {
        const account = await this.prisma.user.findUnique({ where: { id: request.user.sub }, select: { isSuperAdmin: true, adminPermissions: true } });
        const legacyByMenu: Record<string, string[]> = { DASHBOARD: ['REPORTS'], PRODUCTS: ['CATALOG', 'INVENTORY'], RETURNS: ['ORDERS'], SUPPORT: ['RETAILERS'], REPORTS: ['DASHBOARD'], PROMOTIONS: ['CATALOG'], SETTINGS: ['CATALOG'], PURCHASING: ['RETAILERS'], STAFF: ['USERS'] };
        const allowed = account?.isSuperAdmin || account?.adminPermissions.some((permission) => permission === required || legacyByMenu[required]?.includes(permission));
        if (!allowed) throw new ForbiddenException('Your admin account does not have permission for this menu');
      }
    }
    if (['ADMIN', 'WAREHOUSE', 'DELIVERY', 'FINANCE', 'SUPPORT'].includes(request.user.role) && request.originalUrl.split('?')[0]?.startsWith('/support/admin/')) {
      const account = await this.prisma.user.findUnique({ where: { id: request.user.sub }, select: { isSuperAdmin: true, adminPermissions: true } });
      const allowed = account?.isSuperAdmin || account?.adminPermissions.some((permission) => permission === 'SUPPORT' || permission === 'RETAILERS');
      if (!allowed) throw new ForbiddenException('Your admin account does not have support access');
    }
    if (request.user.role === 'SUPPLIER') {
      const path = request.originalUrl.split('?')[0] ?? request.originalUrl;
      const required = path.includes('/supplier/products') ? 'CATALOG' : path.includes('/supplier/offers/') ? 'INVENTORY' : path.includes('/orders') ? 'ORDERS' : undefined;
      if (required) {
        const account = await this.prisma.user.findUnique({ where: { id: request.user.sub }, select: { supplierPermissions: true } });
        if (!account?.supplierPermissions.includes(required)) throw new ForbiddenException('Your supplier account does not have permission for this module');
      }
    }
    return true;
  }
}
