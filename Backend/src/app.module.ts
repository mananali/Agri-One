import { Module } from '@nestjs/common';
import { SentryModule } from '@sentry/nestjs/setup';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { CloudinaryModule } from './common/cloudinary.module';
import { JwtAuthGuard } from './common/jwt-auth.guard';
import { RolesGuard } from './common/roles.guard';
import { ConfigModule } from '@nestjs/config';
import { AdminModule } from './modules/admin/admin.module';
import { AuthModule } from './modules/auth/auth.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { HealthModule } from './modules/health/health.module';
import { OrdersModule } from './modules/orders/orders.module';
import { RetailerModule } from './modules/retailer/retailer.module';
import { SupportModule } from './modules/support/support.module';
import { PrismaModule } from './prisma/prisma.module';
import { ApiExceptionFilter } from './common/api-exception.filter';
import { ApiPerformanceLoggingInterceptor } from './common/api-performance-logging.interceptor';
import { CatalogCacheInterceptor } from './common/catalog-cache.interceptor';
import { CatalogCacheModule } from './common/catalog-cache.module';

@Module({
  imports: [SentryModule.forRoot(), ConfigModule.forRoot({ isGlobal: true }), CatalogCacheModule, PrismaModule, CloudinaryModule, AuthModule, CatalogModule, OrdersModule, RetailerModule, SupportModule, AdminModule, HealthModule],
  providers: [{ provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: RolesGuard }, { provide: APP_FILTER, useClass: ApiExceptionFilter }, { provide: APP_INTERCEPTOR, useClass: ApiPerformanceLoggingInterceptor }, { provide: APP_INTERCEPTOR, useClass: CatalogCacheInterceptor }],
})
export class AppModule {}
