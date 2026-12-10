import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { AdminAuthSettingsController, AuthController } from './auth.controller';
import { AuthSettingsService } from './auth-settings.service';

@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController, AdminAuthSettingsController],
  providers: [AuthService, AuthSettingsService],
  exports: [AuthService, AuthSettingsService, JwtModule],
})
export class AuthModule {}
