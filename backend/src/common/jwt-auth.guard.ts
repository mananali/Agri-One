import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { AuthenticatedRequest, AuthUser } from './auth.types';
import { IS_PUBLIC_KEY } from './auth.decorator';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly reflector: Reflector, private readonly prisma: PrismaService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()])) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('A bearer access token is required');
    let claims: AuthUser;
    try {
      claims = await this.jwt.verifyAsync<AuthUser>(token);
    } catch {
      throw new UnauthorizedException('The access token is invalid or expired');
    }

    const account = await this.prisma.user.findUnique({
      where: { id: claims.sub },
      select: { role: true, status: true, organizationId: true },
    });
    if (!account || account.status !== 'ACTIVE') throw new UnauthorizedException('The account is disabled or no longer available');
    request.user = { ...claims, role: account.role, organizationId: account.organizationId };
    return true;
  }
}
