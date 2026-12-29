import './instrument';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { ApiRateLimitService } from './common/api-rate-limit.service';
import { RedisRestCacheService } from './common/redis-rest-cache.service';

function isPrivateDevelopmentOrigin(origin: string) {
  try {
    const url = new URL(origin);
    const hostname = url.hostname.toLowerCase();
    if ((hostname.endsWith('.exp.direct') || hostname.endsWith('.expo.dev')) && url.protocol === 'https:') return true;
    if (url.protocol !== 'http:' || !['', '3000', '3001', '8081', '8082'].includes(url.port)) return false;
    if (hostname === 'localhost') return true;

    const octets = hostname.split('.').map(Number);
    if (octets.length !== 4 || octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
    const [first, second] = octets;
    return first === 10 || first === 127 || (first === 172 && second >= 16 && second <= 31) || (first === 192 && second === 168);
  } catch {
    return false;
  }
}

function enableJsonGzipCompression(app: NestExpressApplication) {
  app.use((request: Request, response: Response, next: NextFunction) => {
    const originalEnd = response.end.bind(response) as (...args: unknown[]) => Response;
    response.end = ((...args: unknown[]) => {
      const chunk = args[0];
      const contentType = response.getHeader('Content-Type');
      const isJson = typeof contentType === 'string' && contentType.toLowerCase().includes('application/json');
      const canCompress = request.method !== 'HEAD'
        && request.acceptsEncodings('gzip')
        && isJson
        && !response.getHeader('Content-Encoding')
        && !request.headers.range;

      if (canCompress && (typeof chunk === 'string' || Buffer.isBuffer(chunk))) {
        const body = Buffer.isBuffer(chunk)
          ? chunk
          : Buffer.from(chunk, typeof args[1] === 'string' ? args[1] as BufferEncoding : 'utf8');
        if (body.byteLength >= 1024) {
          const compressed = gzipSync(body);
          const callback = typeof args[1] === 'function' ? args[1] : args[2];
          response.setHeader('Content-Encoding', 'gzip');
          response.vary('Accept-Encoding');
          response.setHeader('Content-Length', compressed.byteLength);
          return typeof callback === 'function' ? originalEnd(compressed, callback) : originalEnd(compressed);
        }
      }
      return originalEnd(...args);
    }) as typeof response.end;
    next();
  });
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.enableShutdownHooks(['SIGTERM', 'SIGINT']);
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
  enableJsonGzipCompression(app);
  const config = app.get(ConfigService);
  const jwtSecret = config.getOrThrow<string>('JWT_SECRET');
  if (jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters long');
  const isProduction = config.get<string>('NODE_ENV') === 'production';
  const piiKey = config.get<string>('PII_ENCRYPTION_KEY') ?? '';
  if (isProduction && !/^[a-f0-9]{64}$/i.test(piiKey)) throw new Error('PII_ENCRYPTION_KEY must be a unique 64-character hexadecimal key in production');
  if (isProduction && /(replace|change[_ -]?me|example|development)/i.test(jwtSecret)) throw new Error('Replace the example JWT_SECRET before starting in production');
  const rateLimitHashSecret = config.get<string>('RATE_LIMIT_HASH_SECRET') ?? '';
  if (isProduction && (rateLimitHashSecret.length < 32 || /(replace|change[_ -]?me|example|development)/i.test(rateLimitHashSecret))) throw new Error('RATE_LIMIT_HASH_SECRET must be unique and at least 32 characters long in production');
  const trustProxyHops = Number(config.get<string>('TRUST_PROXY_HOPS') ?? '0');
  if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0 || trustProxyHops > 5) throw new Error('TRUST_PROXY_HOPS must be an integer from 0 to 5');
  app.getHttpAdapter().getInstance().set('trust proxy', trustProxyHops);
  const apiRateLimit = new ApiRateLimitService(app.get(RedisRestCacheService), config);
  app.use(async (request: Request, response: Response, next: NextFunction) => {
    const path = request.originalUrl.split('?')[0] ?? '';
    if (!path.startsWith('/api/v1/') || path.startsWith('/api/v1/health/')) return next();
    const result = await apiRateLimit.check(request.ip ?? request.socket.remoteAddress ?? 'unknown');
    response.setHeader('RateLimit-Limit', String(result.limit));
    response.setHeader('RateLimit-Remaining', String(result.remaining));
    response.setHeader('RateLimit-Reset', String(Math.ceil(result.resetAt / 1000)));
    if (!result.allowed) {
      response.setHeader('Retry-After', String(result.retryAfterSeconds));
      response.status(429).json({ statusCode: 429, message: 'Too many requests. Try again later.' });
      return;
    }
    return next();
  });
  app.setGlobalPrefix('api/v1');
  app.useStaticAssets(resolve(config.get<string>('UPLOADS_DIR') || join(process.cwd(), 'uploads')), { prefix: '/uploads/' });
  const frontendOrigins = (config.get<string>('FRONTEND_ORIGINS') ?? 'http://localhost:3000').split(',').map((origin) => origin.trim()).filter(Boolean);
  if (isProduction && (!frontendOrigins.length || frontendOrigins.some((origin) => {
    try { const url = new URL(origin); return url.protocol !== 'https:' || url.origin !== origin; }
    catch { return true; }
  }))) throw new Error('FRONTEND_ORIGINS must contain exact HTTPS origins in production');
  if (!isProduction) frontendOrigins.push('http://localhost:3001', 'http://127.0.0.1:3001', 'http://localhost:8081', 'http://127.0.0.1:8081', 'http://localhost:8082', 'http://127.0.0.1:8082');
  const allowedOrigins = new Set(frontendOrigins);
  app.enableCors({
    origin: (origin, callback) => {
      const allowed = !origin || allowedOrigins.has(origin) || (!isProduction && isPrivateDevelopmentOrigin(origin));
      callback(null, allowed);
    },
    credentials: true,
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: true } }));
  const swagger = new DocumentBuilder().setTitle('Agri-One API').setDescription('B2B agriculture marketplace API. Business and catalogue records are scoped by organization.').setVersion('1.0').addBearerAuth().build();
  if (!isProduction) SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, swagger));
  app.getHttpAdapter().getInstance().get('/', (_request: Request, response: Response) => {
    response.redirect(302, isProduction ? frontendOrigins[0] : 'http://localhost:3001');
  });
  await app.listen(config.get<number>('PORT') ?? 3001);
}

void bootstrap();
