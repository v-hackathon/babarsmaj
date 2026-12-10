import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@babar/shared-types';
import { CurrentUser, RequirePermissions } from '../common/decorators/auth.decorators';
import { NotificationService } from './notifications.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get()
  list(@CurrentUser('id') userId: string) {
    return this.notificationService.listForUser(userId);
  }

  @Patch(':id/read')
  markRead(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.notificationService.markRead(userId, id);
  }

  @Post('read-all')
  markAll(@CurrentUser('id') userId: string) {
    return this.notificationService.markAllRead(userId);
  }

  @Get('preferences')
  getPrefs(@CurrentUser('id') userId: string) {
    return this.notificationService.getPreferences(userId);
  }

  @Post('preferences')
  setPref(
    @CurrentUser('id') userId: string,
    @Body() body: { channel: string; category: string; isEnabled: boolean },
  ) {
    return this.notificationService.setPreference(userId, body);
  }

  @RequirePermissions(PERMISSIONS.NOTIFICATIONS_SEND)
  @Post('broadcast')
  broadcast(@Body() body: { title: string; body: string; linkUrl?: string }) {
    return this.notificationService.broadcastToVerifiedMembers(
      body.title,
      body.body,
      body.linkUrl,
    );
  }
}
