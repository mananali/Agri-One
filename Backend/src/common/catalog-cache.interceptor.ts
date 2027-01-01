import { Injectable, Logger, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { createHash } from 'node:crypto';
import { from, mergeMap, of, type Observable } from 'rxjs';
import { RedisRestCacheService } from './redis-rest-cache.service';

@Injectable()
export class CatalogCacheInterceptor implements NestInterceptor {
  private readonly logger = new Logger(CatalogCacheInterceptor.name);

  constructor(private readonly cache: RedisRestCacheService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();
    const routePath = request.route?.path;
    const route = typeof routePath === 'string'
      ? `${request.baseUrl}${routePath}`.replace(/\/{2,}/g, '/')
      : request.path;

    if (request.method === 'GET') {
      const ttlSeconds = this.catalogTtl(route, request);
      if (ttlSeconds) {
        response.setHeader('X-Agri-Cache', this.cache.enabled ? 'MISS' : 'BYPASS');
        const searchParams = [...new URLSearchParams(request.originalUrl.split('?')[1] ?? '').entries()].sort(([a], [b]) => a.localeCompare(b));
        const routeParams = Object.entries(request.params ?? {}).sort(([a], [b]) => a.localeCompare(b));
        const fingerprint = createHash('sha256').update(JSON.stringify([route, routeParams, searchParams])).digest('hex');
        const key = `agri-one:v1:catalog:${this.cacheKind(route)}:${fingerprint}`;
        return from(this.cache.get<unknown>(key)).pipe(mergeMap((cached) => {
          if (cached !== null) {
            response.setHeader('X-Agri-Cache', 'HIT');
            return of(cached);
          }
          return next.handle().pipe(mergeMap(async (value: unknown) => {
            await this.cache.set(key, value, ttlSeconds);
            return value;
          }));
        }));
      }
    }

    if (this.shouldInvalidate(request.method, route)) {
      return next.handle().pipe(mergeMap(async (value: unknown) => {
        if (this.isProductAvailabilityMutation(request.method, route)) await this.cache.invalidateProductAvailability();
        else await this.cache.invalidateCatalog();
        if (this.cache.enabled) this.logger.log(JSON.stringify({ event: 'catalog_cache_invalidated', method: request.method, route }));
        return value;
      }));
    }
    return next.handle();
  }

  private catalogTtl(route: string, request: Request): number {
    if (/\/catalog\/products\/:slug$/.test(route)) return 600;
    if (/\/catalog\/products$/.test(route)) return typeof request.query.search === 'string' && request.query.search.trim() ? 120 : 300;
    if (/\/catalog\/(categories|brands)$/.test(route)) return 1800;
    if (/\/catalog\/homepage\/top-selling$/.test(route)) return 120;
    if (/\/catalog\/(delivery-pricing|promotions|home-category-cards|home-offer-posters|homepage\/hero-banners|homepage\/community-stats|homepage\/product-sections)$/.test(route)) return 300;
    return 0;
  }

  private cacheKind(route: string): string {
    if (route.endsWith('/products/:slug')) return 'product';
    if (route.endsWith('/categories')) return 'categories';
    if (route.endsWith('/brands')) return 'brands';
    return route.split('/catalog/').at(-1)?.replaceAll('/', '-') ?? 'catalog';
  }

  private shouldInvalidate(method: string, route: string): boolean {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) return false;
    return /\/admin\/(products|offers|categories|brands|organizations|inventory|erp|promotions|settings|homepage)(\/|$)/.test(route)
      || /\/supplier\/(products|offers)(\/|$)/.test(route)
      || /\/orders(\/|$)/.test(route)
      || /\/admin\/deliveries(\/|$)/.test(route);
  }

  private isProductAvailabilityMutation(method: string, route: string): boolean {
    return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)
      && (/\/orders(\/|$)/.test(route) || /\/admin\/deliveries(\/|$)/.test(route));
  }
}
