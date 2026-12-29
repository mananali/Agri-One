import { Global, Module } from '@nestjs/common';
import { CatalogCacheInterceptor } from './catalog-cache.interceptor';
import { RedisRestCacheService } from './redis-rest-cache.service';

@Global()
@Module({ providers: [RedisRestCacheService, CatalogCacheInterceptor], exports: [RedisRestCacheService, CatalogCacheInterceptor] })
export class CatalogCacheModule {}
