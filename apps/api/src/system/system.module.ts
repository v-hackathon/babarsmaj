import { Global, Module } from '@nestjs/common';
import { AppReleaseService } from './app-release.service';
import { ErrorMonitoringService } from './error-monitoring.service';
import { MaintenanceService } from './maintenance.service';
import { SystemController } from './system.controller';

@Global()
@Module({
  controllers: [SystemController],
  providers: [ErrorMonitoringService, MaintenanceService, AppReleaseService],
  exports: [ErrorMonitoringService, MaintenanceService, AppReleaseService],
})
export class SystemModule {}
