import { Controller, Get, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from './common/decorators/auth.decorators';
import { PrismaService } from './prisma/prisma.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @SkipThrottle()
  @Get()
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException({
        status: 'error',
        service: 'babar-community-api',
        database: 'disconnected',
        schemaReady: false,
        timestamp: new Date().toISOString(),
      });
    }

    let schemaReady = false;
    try {
      const rows = await this.prisma.$queryRaw<Array<{ schemaReady: boolean }>>`
        SELECT (to_regclass('public."site_settings"') IS NOT NULL AND to_regclass('public."cities"') IS NOT NULL) AS "schemaReady"
      `;
      schemaReady = Boolean(rows?.[0]?.schemaReady);
    } catch (err) {
      this.logger.error(
        `Database schema readiness check failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    if (!schemaReady) {
      this.logger.error(
        'PostgreSQL connection succeeded, but required Prisma schema tables are missing. Run "pnpm exec prisma migrate deploy --schema=prisma/schema.prisma".',
      );
      throw new ServiceUnavailableException({
        status: 'error',
        service: 'babar-community-api',
        database: 'schema_not_migrated',
        schemaReady: false,
        timestamp: new Date().toISOString(),
      });
    }

    return {
      status: 'ok',
      service: 'babar-community-api',
      database: 'connected',
      schemaReady: true,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }
}
