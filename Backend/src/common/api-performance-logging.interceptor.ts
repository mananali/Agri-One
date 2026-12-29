import { Injectable, Logger, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { performance } from 'node:perf_hooks';
import { finalize, type Observable } from 'rxjs';

@Injectable()
export class ApiPerformanceLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(ApiPerformanceLoggingInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const startedAt = performance.now();
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();

    return next.handle().pipe(finalize(() => {
      const durationMs = Math.round(performance.now() - startedAt);
      if (durationMs < 1000 && response.statusCode < 500) return;

      const routePath = request.route?.path;
      this.logger.warn(JSON.stringify({
        event: 'slow_or_failed_http_request',
        method: request.method,
        route: typeof routePath === 'string' ? `${request.baseUrl}${routePath}` : 'unmatched',
        statusCode: response.statusCode,
        durationMs,
      }));
    }));
  }
}
