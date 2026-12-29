import { createHmac } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { RedisRestCacheService } from './redis-rest-cache.service';

export interface ApiRateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  resetAt: number;
}

export class ApiRateLimitService {
  private readonly localBuckets = new Map<string, { count: number; resetAt: number }>();
  private readonly maxRequests: number;
  private readonly windowSeconds: number;
  private readonly hashSecret: string;
  private nextCleanupAt = 0;

  constructor(private readonly redis: RedisRestCacheService, config: ConfigService) {
    this.maxRequests = Number(config.get<string>('API_RATE_LIMIT_MAX') ?? '600');
    this.windowSeconds = Number(config.get<string>('API_RATE_LIMIT_WINDOW_SECONDS') ?? '60');
    this.hashSecret = config.get<string>('RATE_LIMIT_HASH_SECRET') ?? 'agri-one-local-rate-limit';
    if (!Number.isInteger(this.maxRequests) || this.maxRequests < 1 || this.maxRequests > 100_000) throw new Error('API_RATE_LIMIT_MAX must be an integer from 1 to 100000');
    if (!Number.isInteger(this.windowSeconds) || this.windowSeconds < 1 || this.windowSeconds > 86_400) throw new Error('API_RATE_LIMIT_WINDOW_SECONDS must be an integer from 1 to 86400');
  }

  async check(ipAddress: string, now = Date.now()): Promise<ApiRateLimitResult> {
    const keyHash = createHmac('sha256', this.hashSecret).update(ipAddress || 'unknown').digest('hex');
    const resetAt = Math.floor(now / (this.windowSeconds * 1000)) * this.windowSeconds * 1000 + this.windowSeconds * 1000;
    const redisKey = `agri-one:v1:rate-limit:api:${keyHash}:${Math.floor(now / (this.windowSeconds * 1000))}`;
    const redisCount = await this.redis.incrementRateLimit(redisKey, this.windowSeconds + 2);
    const count = redisCount ?? this.incrementLocal(keyHash, resetAt, now);
    const retryAfterSeconds = count > this.maxRequests ? Math.max(1, Math.ceil((resetAt - now) / 1000)) : 0;
    return {
      allowed: count <= this.maxRequests,
      limit: this.maxRequests,
      remaining: Math.max(0, this.maxRequests - count),
      retryAfterSeconds,
      resetAt,
    };
  }

  private incrementLocal(key: string, resetAt: number, now: number): number {
    const current = this.localBuckets.get(key);
    const bucket = current && current.resetAt > now ? current : { count: 0, resetAt };
    bucket.count += 1;
    this.localBuckets.set(key, bucket);
    if (this.localBuckets.size > 50_000) {
      for (const [entryKey, entry] of this.localBuckets) {
        if (entry.resetAt <= now || this.localBuckets.size > 40_000) this.localBuckets.delete(entryKey);
        if (this.localBuckets.size <= 40_000) break;
      }
    }
    if (now >= this.nextCleanupAt) {
      for (const [entryKey, entry] of this.localBuckets) if (entry.resetAt <= now) this.localBuckets.delete(entryKey);
      this.nextCleanupAt = now + 60_000;
    }
    return bucket.count;
  }
}
