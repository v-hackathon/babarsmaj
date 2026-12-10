import { Module } from '@nestjs/common';
import { CommunityShareService } from './community-share.service';
import { CommunityShareController } from './community-share.controller';

@Module({
  controllers: [CommunityShareController],
  providers: [CommunityShareService],
  exports: [CommunityShareService],
})
export class CommunityShareModule {}
