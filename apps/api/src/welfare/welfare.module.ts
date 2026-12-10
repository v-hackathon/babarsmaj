import { Module } from '@nestjs/common';
import { WelfareService } from './welfare.service';
import { WelfareController } from './welfare.controller';

@Module({
  controllers: [WelfareController],
  providers: [WelfareService],
  exports: [WelfareService],
})
export class WelfareModule {}
