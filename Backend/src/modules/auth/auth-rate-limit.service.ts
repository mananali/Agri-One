import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomUUID } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';

const WINDOW_MS = 15 * 60 * 1000;
const IP_LIMITS = { LOGIN: 60, TEST_LOGIN: 20, OTP_SEND: 20, OTP_RESEND: 20, OTP_VERIFY: 60, GUEST_CHECKOUT: 12, WEBSITE_COMPLAINT: 20, WEBSITE_COMPLAINT_STATUS: 120 } as const;
const IDENTIFIER_LIMITS = { LOGIN: 10, TEST_LOGIN: 5, OTP_SEND: 3, OTP_RESEND: 3, OTP_VERIFY: 10, GUEST_CHECKOUT: 12, WEBSITE_COMPLAINT: 5, WEBSITE_COMPLAINT_STATUS: 120 } as const;
type AuthRateScope = keyof typeof IP_LIMITS;

@Injectable()
export class AuthRateLimitService {
  private readonly logger = new Logger(AuthRateLimitService.name);
  private lastCleanupAt = 0;

  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {}

  async checkLogin(ipAddress: string, identifier: string) {
    await this.check('LOGIN', ipAddress, identifier.trim().toLowerCase(), '/auth/login');
  }

  async checkGuestCheckout(ipAddress: string) {
    await this.check('GUEST_CHECKOUT', ipAddress, 'website-guest-orders', '/orders/guest-checkout');
  }

  async checkWebsiteComplaint(ipAddress: string, email: string) {
    await this.check('WEBSITE_COMPLAINT', ipAddress, email.trim().toLowerCase(), '/support/contact');
  }

  async checkWebsiteComplaintStatus(ipAddress: string, trackingToken: string) {
    await this.check('WEBSITE_COMPLAINT_STATUS', ipAddress, trackingToken, '/support/contact/:trackingToken');
  }

  async checkTestLogin(ipAddress: string, phoneNumber: string) {
    await this.check('TEST_LOGIN', ipAddress, phoneNumber.replace(/\D/g, ''), '/auth/test-retailer-login');
  }

  async checkPhoneOtp(ipAddress: string, phoneNumber: string, action: 'SEND' | 'RESEND' | 'VERIFY') {
    const scope = `OTP_${action}` as const;
    await this.check(scope, ipAddress, phoneNumber.replace(/\D/g, ''), `/auth/phone-otp/${action.toLowerCase()}`);
  }

  private async check(scope: AuthRateScope, ipAddress: string, identifier: string, path: string) {
    const windowStart = new Date(Date.now() - WINDOW_MS);
    const ipKey = this.hash(`${scope}:ip:${ipAddress}`);
    const identityKey = this.hash(`${scope}:identity:${ipAddress}:${identifier}`);
    const limits = [
      { keyHash: ipKey, limit: IP_LIMITS[scope], kind: 'ip' as const },
      { keyHash: identityKey, limit: IDENTIFIER_LIMITS[scope], kind: 'identity' as const },
    ];

    for (const entry of limits) {
      const [bucket] = await this.prisma.$queryRaw<{ hitCount: number; windowStartedAt: Date }[]>`
        INSERT INTO "AuthRateLimitBucket" ("keyHash", "windowStartedAt", "hitCount", "updatedAt")
        VALUES (${entry.keyHash}, CURRENT_TIMESTAMP, 1, CURRENT_TIMESTAMP)
        ON CONFLICT ("keyHash") DO UPDATE SET
          "hitCount" = CASE WHEN "AuthRateLimitBucket"."windowStartedAt" <= ${windowStart} THEN 1 ELSE "AuthRateLimitBucket"."hitCount" + 1 END,
          "windowStartedAt" = CASE WHEN "AuthRateLimitBucket"."windowStartedAt" <= ${windowStart} THEN CURRENT_TIMESTAMP ELSE "AuthRateLimitBucket"."windowStartedAt" END,
          "updatedAt" = CURRENT_TIMESTAMP
        RETURNING "hitCount", "windowStartedAt"
      `;

      if (bucket.hitCount > entry.limit) {
        const retryAfterSeconds = Math.max(1, Math.ceil((bucket.windowStartedAt.getTime() + WINDOW_MS - Date.now()) / 1000));
        const requestId = randomUUID();
        this.logger.warn(JSON.stringify({ event: 'auth_rate_limited', requestId, scope, keyHash: entry.keyHash }));
        await this.prisma.errorLog.create({
          data: { requestId, method: 'POST', path, statusCode: 429, errorType: 'AuthRateLimitExceeded' },
        }).catch(() => undefined);
        throw new HttpException({
          statusCode: 429,
          message: scope.startsWith('OTP_')
            ? entry.kind === 'identity'
              ? 'Too many verification code requests for this number. Wait 15 minutes before trying again.'
              : 'Too many verification code requests from this connection. Wait 15 minutes before trying again.'
          : scope === 'GUEST_CHECKOUT'
            ? 'Too many order attempts from this connection. Wait 15 minutes before trying again.'
            : 'Too many sign-in attempts. Wait before trying again.',
          retryAfterSeconds,
          requestId,
        }, HttpStatus.TOO_MANY_REQUESTS);
      }
    }

    this.cleanupExpiredBuckets();
  }

  private hash(value: string) {
    const secret = this.config.get<string>('RATE_LIMIT_HASH_SECRET') || this.config.getOrThrow<string>('JWT_SECRET');
    return createHmac('sha256', secret).update(value).digest('hex');
  }

  private cleanupExpiredBuckets() {
    const now = Date.now();
    if (now - this.lastCleanupAt < 60 * 60 * 1000) return;
    this.lastCleanupAt = now;
    void this.prisma.authRateLimitBucket.deleteMany({ where: { windowStartedAt: { lt: new Date(now - 24 * 60 * 60 * 1000) } } })
      .catch(() => { this.lastCleanupAt = 0; });
  }
}
