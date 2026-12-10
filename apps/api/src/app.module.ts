import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { JwtModule } from '@nestjs/jwt';
import * as path from 'path';
import { PrismaModule } from './prisma/prisma.module';
import { AuditModule } from './audit/audit.module';
import { StorageModule } from './storage/storage.module';
import { StorageController } from './storage/storage.controller';
import { MailModule } from './mail/mail.module';
import { PdfModule } from './pdf/pdf.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AuthModule } from './auth/auth.module';
import { MembersModule } from './members/members.module';
import { FamiliesModule } from './families/families.module';
import { MatrimonialModule } from './matrimonial/matrimonial.module';
import { EducationModule } from './education/education.module';
import { EventsModule } from './events/events.module';
import { WelfareModule } from './welfare/welfare.module';
import { FinanceModule } from './finance/finance.module';
import { CmsModule } from './cms/cms.module';
import { AdminModule } from './admin/admin.module';
import { CitiesModule } from './cities/cities.module';
import { CommunityShareModule } from './community-share/community-share.module';
import { GalleryModule } from './gallery/gallery.module';
import { JobsModule } from './jobs/jobs.module';
import { WebsiteAdminModule } from './website-admin/website-admin.module';
import { HealthController } from './health.controller';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { MaintenanceGuard } from './common/guards/maintenance.guard';
import { RbacGuard } from './common/guards/rbac.guard';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { SystemModule } from './system/system.module';
import { AiAssistantModule } from './ai-assistant/ai-assistant.module';
import { validateEnvironment } from './config/env.validation';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnvironment,
      envFilePath: [
        path.resolve(process.cwd(), '.env'),
        path.resolve(process.cwd(), '../../.env'),
      ],
    }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
    JwtModule.register({}),
    PrismaModule,
    AuditModule,
    StorageModule,
    MailModule,
    PdfModule,
    NotificationsModule,
    AuthModule,
    MembersModule,
    FamiliesModule,
    MatrimonialModule,
    EducationModule,
    EventsModule,
    WelfareModule,
    FinanceModule,
    CmsModule,
    AdminModule,
    CitiesModule,
    CommunityShareModule,
    GalleryModule,
    JobsModule,
    WebsiteAdminModule,
    SystemModule,
    AiAssistantModule,
  ],
  controllers: [HealthController, StorageController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: MaintenanceGuard },
    { provide: APP_GUARD, useClass: RbacGuard },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
