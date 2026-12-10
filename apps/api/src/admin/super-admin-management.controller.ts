import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUserSummary, RoleCode } from '@babar/shared-types';
import { CurrentUser, Roles } from '../common/decorators/auth.decorators';
import { SuperAdminManagementService } from './super-admin-management.service';

@ApiTags('Super Admin Management')
@ApiBearerAuth()
@Roles(RoleCode.SUPER_ADMIN)
@Controller('admin/super-admins')
export class SuperAdminManagementController {
  constructor(private readonly service: SuperAdminManagementService) {}

  @Get()
  listSuperAdmins(@CurrentUser() actor: AuthUserSummary) {
    return this.service.listSuperAdmins(actor);
  }

  @Get('eligible-members')
  searchMembers(
    @CurrentUser() actor: AuthUserSummary,
    @Query('search') search?: string,
    @Query('verificationFilter') verificationFilter?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.searchMembersForSuperAdmin(actor, {
      search,
      verificationFilter,
      page,
      limit,
    });
  }

  @Post('promote')
  promoteMember(
    @CurrentUser() actor: AuthUserSummary,
    @Body()
    body: {
      userId: string;
      reason?: string;
      confirmPassword?: string;
      confirmationText?: string;
    },
  ) {
    return this.service.promoteMemberToSuperAdmin(actor, body);
  }

  @Post('demote')
  demoteSuperAdmin(
    @CurrentUser() actor: AuthUserSummary,
    @Body()
    body: {
      userId: string;
      reason: string;
      confirmPassword?: string;
      confirmationText?: string;
    },
  ) {
    return this.service.demoteSuperAdmin(actor, body);
  }

  @Get('members/:userId/impact')
  memberImpact(@CurrentUser() actor: AuthUserSummary, @Param('userId') userId: string) {
    return this.service.getMemberRemovalImpact(actor, userId);
  }

  @Post('members/:userId/remove')
  removeMember(
    @CurrentUser() actor: AuthUserSummary,
    @Param('userId') userId: string,
    @Body()
    body: {
      mode?: 'SUSPEND' | 'SOFT_DELETE';
      reason: string;
      confirmPassword?: string;
      confirmationText?: string;
    },
  ) {
    return this.service.removeMemberAccount(actor, userId, body);
  }

  @Post('members/:userId/reactivate')
  reactivateMember(
    @CurrentUser() actor: AuthUserSummary,
    @Param('userId') userId: string,
    @Body()
    body: {
      reason: string;
      confirmPassword?: string;
      confirmationText?: string;
    },
  ) {
    return this.service.reactivateMemberAccount(actor, userId, body);
  }

  @Get('history')
  history(
    @CurrentUser() actor: AuthUserSummary,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('action') action?: string,
    @Query('targetUserId') targetUserId?: string,
    @Query('search') search?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
  ) {
    return this.service.listSuperAdminHistory(actor, {
      page,
      limit,
      action,
      targetUserId,
      search,
      dateFrom,
      dateTo,
    });
  }
}
