import { Module } from '@nestjs/common';
import { AdminService } from './admin.service';
import { AdminController } from './admin.controller';
import { SuperAdminManagementService } from './super-admin-management.service';
import { SuperAdminManagementController } from './super-admin-management.controller';

@Module({
  controllers: [AdminController, SuperAdminManagementController],
  providers: [AdminService, SuperAdminManagementService],
  exports: [AdminService, SuperAdminManagementService],
})
export class AdminModule {}
