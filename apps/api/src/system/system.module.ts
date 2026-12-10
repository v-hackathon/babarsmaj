import { Global, Module } from '@nestjs/common';
import { ErrorMonitoringService } from './error-monitoring.service';
import { MaintenanceService } from './maintenance.service';
import { SystemController } from './system.controller';

@Global()
@Module({
  controllers: [SystemController],
  providers: [ErrorMonitoringService, MaintenanceService],
  exports: [ErrorMonitoringService, MaintenanceService],
})
export class SystemModule {}
