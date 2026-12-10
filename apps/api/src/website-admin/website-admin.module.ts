import { Module } from '@nestjs/common';
import { WebsiteAdminController } from './website-admin.controller';
import { WebsiteAdminService } from './website-admin.service';

@Module({
  controllers: [WebsiteAdminController],
  providers: [WebsiteAdminService],
  exports: [WebsiteAdminService],
})
export class WebsiteAdminModule {}
