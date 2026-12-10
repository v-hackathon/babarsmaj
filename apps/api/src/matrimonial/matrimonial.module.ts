import { Module } from '@nestjs/common';
import { MatrimonialService } from './matrimonial.service';
import { MatrimonialController } from './matrimonial.controller';

@Module({
  controllers: [MatrimonialController],
  providers: [MatrimonialService],
  exports: [MatrimonialService],
})
export class MatrimonialModule {}
