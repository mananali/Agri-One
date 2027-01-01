import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error('DATABASE_URL is required');

    const connectionUrl = new URL(connectionString);
    if (connectionUrl.hostname.endsWith('.pooler.supabase.com')) {
      connectionUrl.searchParams.set('sslmode', 'require');
      connectionUrl.searchParams.set('uselibpqcompat', 'true');
    }

    super({ adapter: new PrismaPg({ connectionString: connectionUrl.toString() }) });
  }

  async onModuleInit() {
    try {
      await this.$connect();
    } catch (error) {
      this.logger.warn(JSON.stringify({ event: 'database_connection_unavailable', errorType: error instanceof Error ? error.name : 'UnknownError' }));
    }
  }
  async onModuleDestroy() { await this.$disconnect(); }
}
