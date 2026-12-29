import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    try {
      await this.$connect();
    } catch (error) {
      this.logger.warn(JSON.stringify({ event: 'database_connection_unavailable', errorType: error instanceof Error ? error.name : 'UnknownError' }));
    }
  }
  async onModuleDestroy() { await this.$disconnect(); }
}
