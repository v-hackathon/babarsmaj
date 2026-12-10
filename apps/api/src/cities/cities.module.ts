import { Global, Module } from '@nestjs/common';
import { CitiesController } from './cities.controller';
import { CityRoutingService } from './cities.service';

@Global()
@Module({
  controllers: [CitiesController],
  providers: [CityRoutingService],
  exports: [CityRoutingService],
})
export class CitiesModule {}
