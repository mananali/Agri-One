import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

type RedisRestPayload = { result?: unknown; error?: string };

@Injectable()
export class RedisRestCacheService {
  private readonly logger = new Logger(RedisRestCacheService.name);
  private readonly endpoint: string;
  private readonly token: string;
  private hasWarnedUnavailable = false;
  private unavailableUntil = 0;
  private rateLimitUnavailableUntil = 0;
  private rateLimitHasWarnedUnavailable = false;

  constructor(config: ConfigService) {
    this.endpoint = (config.get<string>('UPSTASH_REDIS_REST_URL') ?? '').trim().replace(/\/+$/, '');
    this.token = (config.get<string>('UPSTASH_REDIS_REST_TOKEN') ?? '').trim();
  }

  get enabled() { return this.isConfigured(); }

  async ping(): Promise<boolean> {
    if (!this.isConfigured()) return false;
    try {
      const result = await this.command(['PING']);
      this.unavailableUntil = 0;
      this.hasWarnedUnavailable = false;
      return result === 'PONG';
    } catch (error) {
      this.warnUnavailable(error);
      return false;
    }
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.canUseRedis()) return null;
    try {
      const value = await this.command(['GET', key]);
      this.unavailableUntil = 0;
      this.hasWarnedUnavailable = false;
      if (typeof value !== 'string') return null;
      try { return JSON.parse(value) as T; }
      catch {
        await this.command(['DEL', key]);
        return null;
      }
    } catch (error) {
      this.warnUnavailable(error);
      return null;
    }
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    if (!this.canUseRedis()) return;
    try {
      await this.command(['SET', key, JSON.stringify(value), 'EX', ttlSeconds]);
      this.unavailableUntil = 0;
      this.hasWarnedUnavailable = false;
    } catch (error) { this.warnUnavailable(error); }
  }

  async delete(key: string): Promise<void> {
    if (!this.canUseRedis()) return;
    try { await this.command(['DEL', key]); }
    catch (error) { this.warnUnavailable(error); }
  }

  async incrementRateLimit(key: string, ttlSeconds: number): Promise<number | null> {
    if (!this.isConfigured() || Date.now() < this.rateLimitUnavailableUntil) return null;
    try {
      const result = await this.command([
        'EVAL',
        "local count = redis.call('INCR', KEYS[1]); if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; return count",
        1,
        key,
        ttlSeconds,
      ]);
      const count = Number(result);
      if (!Number.isSafeInteger(count) || count < 1) throw new Error('Unexpected Redis rate-limit response');
      this.rateLimitUnavailableUntil = 0;
      this.rateLimitHasWarnedUnavailable = false;
      return count;
    } catch (error) {
      this.rateLimitUnavailableUntil = Date.now() + 30_000;
      if (!this.rateLimitHasWarnedUnavailable) {
        this.rateLimitHasWarnedUnavailable = true;
        this.logger.warn(`Upstash rate-limit command unavailable; using process-local fallback (${error instanceof Error ? error.message : 'unknown error'})`);
      }
      return null;
    }
  }

  async invalidateCatalog(): Promise<void> {
    if (!this.canUseRedis()) return;
    try { await this.deleteMatching('agri-one:v1:catalog:*'); }
    catch (error) { this.warnUnavailable(error); }
  }

  async invalidateProductAvailability(): Promise<void> {
    if (!this.canUseRedis()) return;
    for (const pattern of ['agri-one:v1:catalog:products:*', 'agri-one:v1:catalog:product:*', 'agri-one:v1:catalog:homepage-top-selling:*']) {
      try { await this.deleteMatching(pattern); }
      catch (error) { this.warnUnavailable(error); }
    }
  }

  private isConfigured() {
    return Boolean(this.endpoint && this.token);
  }

  private canUseRedis() {
    return this.isConfigured() && Date.now() >= this.unavailableUntil;
  }

  private async deleteMatching(pattern: string): Promise<void> {
    let cursor = '0';
    do {
      const result = await this.command(['SCAN', cursor, 'MATCH', pattern, 'COUNT', 250]);
      if (!Array.isArray(result) || result.length < 2 || !Array.isArray(result[1])) throw new Error('Unexpected Redis SCAN response');
      cursor = String(result[0]);
      const keys = result[1].filter((key): key is string => typeof key === 'string');
      for (let offset = 0; offset < keys.length; offset += 100) {
        await this.command(['DEL', ...keys.slice(offset, offset + 100)]);
      }
    } while (cursor !== '0');
    this.hasWarnedUnavailable = false;
  }

  private async command(args: Array<string | number>, timeoutMs = 2_000): Promise<unknown> {
    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error(`Upstash REST returned HTTP ${response.status}`);
    const payload = await response.json() as RedisRestPayload;
    if (payload.error) throw new Error('Upstash Redis command failed');
    return payload.result;
  }

  private warnUnavailable(error: unknown) {
    this.unavailableUntil = Date.now() + 30_000;
    if (this.hasWarnedUnavailable) return;
    this.hasWarnedUnavailable = true;
    this.logger.warn(`Upstash cache unavailable; using PostgreSQL fallback (${error instanceof Error ? error.message : 'unknown error'})`);
  }
}
