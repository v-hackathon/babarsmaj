import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CityDepartmentCode } from '@prisma/client';
import { AuthUserSummary, PERMISSIONS, RoleCode } from '@babar/shared-types';
import { CurrentUser, Public, RequirePermissions } from '../common/decorators/auth.decorators';
import { CityRoutingService } from './cities.service';

@ApiTags('City Management & Routing')
@Controller()
export class CitiesController {
  constructor(private readonly citiesService: CityRoutingService) {}

  @Public()
  @Get('cities/public')
  listPublic() {
    return this.citiesService.listPublicCities();
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CITIES_READ)
  @Get('admin/cities')
  listCities(@CurrentUser() actor: AuthUserSummary) {
    return this.citiesService.listCitiesAdmin(actor);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CITIES_MANAGE)
  @Post('admin/cities')
  createCity(
    @CurrentUser() actor: AuthUserSummary,
    @Body()
    body: {
      code: string;
      name: string;
      state?: string;
      district?: string;
      isFallbackCentral?: boolean;
    },
  ) {
    return this.citiesService.createCity(actor, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CITIES_MANAGE)
  @Patch('admin/cities/:id')
  updateCity(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      state?: string;
      district?: string;
      isActive?: boolean;
      isFallbackCentral?: boolean;
    },
  ) {
    return this.citiesService.updateCity(actor, id, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CITIES_MANAGE)
  @Get('admin/cities/staff-candidates')
  staffCandidates() {
    return this.citiesService.listStaffCandidates();
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CITIES_MANAGE)
  @Post('admin/cities/assignments')
  assignRole(
    @CurrentUser() actor: AuthUserSummary,
    @Body()
    body: {
      cityId: string;
      userId: string;
      departmentCode: CityDepartmentCode;
      roleTitle: string;
      roleCode?: RoleCode;
      permissionsJson?: string[];
    },
  ) {
    return this.citiesService.assignCityRole(actor, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CITIES_MANAGE)
  @Delete('admin/cities/assignments/:id')
  revokeAssignment(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.citiesService.revokeCityAssignment(actor, id);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CITIES_READ)
  @Get('admin/cities/requests')
  listRequests(
    @CurrentUser() actor: AuthUserSummary,
    @Query('cityId') cityId?: string,
    @Query('departmentCode') departmentCode?: CityDepartmentCode,
    @Query('status') status?: string,
    @Query('isFallbackAssigned') isFallbackAssigned?: string,
    @Query('assignedAdminId') assignedAdminId?: string,
    @Query('search') search?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.citiesService.listCityRequests(actor, {
      cityId,
      departmentCode,
      status,
      isFallbackAssigned:
        isFallbackAssigned === 'true' ? true : isFallbackAssigned === 'false' ? false : undefined,
      assignedAdminId,
      search,
      dateFrom,
      dateTo,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CITIES_MANAGE)
  @Post('admin/cities/requests/:id/transfer')
  transferRequest(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: { targetCityId: string; targetAdminId?: string; reason?: string },
  ) {
    return this.citiesService.transferRequest(actor, id, body);
  }
}
