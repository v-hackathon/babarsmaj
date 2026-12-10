import { Body, Controller, Get, Param, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { EventCategory, RegistrationStatus } from '@prisma/client';
import { AuthUserSummary, PERMISSIONS } from '@babar/shared-types';
import { CurrentUser, Public, RequirePermissions } from '../common/decorators/auth.decorators';
import { EventsService } from './events.service';

@ApiTags('Events & Conventions')
@Controller()
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Public()
  @Get('conventions')
  conventions(
    @CurrentUser() actor: AuthUserSummary | undefined,
    @Query('all') all?: string,
    @Query('cityId') cityId?: string,
  ) {
    return this.eventsService.listConventions(all === 'true', actor, cityId);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CONVENTIONS_MANAGE)
  @Post('conventions')
  createConvention(@CurrentUser() actor: AuthUserSummary, @Body() body: any) {
    return this.eventsService.createConvention(body, actor);
  }

  @Public()
  @Get('events')
  events(
    @CurrentUser() actor: AuthUserSummary | undefined,
    @Query('category') category?: EventCategory,
    @Query('all') all?: string,
    @Query('includePast') includePast?: string,
    @Query('cityId') cityId?: string,
    @Query('city') city?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.eventsService.listEvents(
      {
        category,
        includeAll: all === 'true',
        includePast: includePast === 'true',
        cityId,
        city,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      },
      actor,
    );
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.EVENTS_MANAGE)
  @Post('events')
  createEvent(@CurrentUser() actor: AuthUserSummary, @Body() body: any) {
    return this.eventsService.createEvent(body, actor);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.EVENTS_MANAGE)
  @Post('events/:id/sessions')
  addSession(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.eventsService.addSession(id, body, actor);
  }

  @ApiBearerAuth()
  @Post('events/:id/register')
  register(@CurrentUser('id') userId: string, @Param('id') id: string, @Body() body: any) {
    return this.eventsService.registerForEvent(userId, id, body);
  }

  @ApiBearerAuth()
  @Get('events/registrations/me')
  myRegs(@CurrentUser('id') userId: string) {
    return this.eventsService.myRegistrations(userId);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.EVENTS_MANAGE)
  @Get('events/admin/:id/registrations')
  adminRegs(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.eventsService.listEventRegistrationsAdmin(id, actor);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.EVENTS_MANAGE)
  @Patch('events/admin/registrations/:id/status')
  updateRegStatus(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body('status') status: RegistrationStatus,
  ) {
    return this.eventsService.updateRegistrationStatusAdmin(actor, id, status);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.EVENTS_MANAGE)
  @Post('events/admin/check-in')
  checkIn(@CurrentUser() actor: AuthUserSummary, @Body('qrToken') qrToken: string) {
    return this.eventsService.checkInByQr(actor, qrToken);
  }

  @ApiBearerAuth()
  @Get('events/registrations/:id/certificate')
  async certificate(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const pdf = await this.eventsService.issueCertificate(actor, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="babar-certificate.pdf"');
    res.send(pdf);
  }
}
