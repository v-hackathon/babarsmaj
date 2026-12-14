import { ServiceUnavailableException } from '@nestjs/common';
import { LocaleCode } from '@prisma/client';
import { HealthController } from '../src/health.controller';
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter';
import { CmsService } from '../src/cms/cms.service';

describe('HealthController, Schema Readiness Filter & CmsService Homepage', () => {
  it('HealthController reports connected & schemaReady=true when tables exist, and 503 schema_not_migrated when unmigrated', async () => {
    const okPrisma: any = {
      $queryRaw: jest
        .fn()
        .mockResolvedValueOnce([{ '?column?': 1 }])
        .mockResolvedValueOnce([{ schemaReady: true }]),
    };
    const okCtrl = new HealthController(okPrisma);
    const okRes = await okCtrl.check();
    expect(okRes.status).toBe('ok');
    expect(okRes.database).toBe('connected');
    expect(okRes.schemaReady).toBe(true);

    const unmigratedPrisma: any = {
      $queryRaw: jest
        .fn()
        .mockResolvedValueOnce([{ '?column?': 1 }])
        .mockResolvedValueOnce([{ schemaReady: false }]),
    };
    const unmigratedCtrl = new HealthController(unmigratedPrisma);
    await expect(unmigratedCtrl.check()).rejects.toThrow(ServiceUnavailableException);

    const downPrisma: any = {
      $queryRaw: jest.fn().mockRejectedValueOnce(new Error('ECONNREFUSED')),
    };
    const downCtrl = new HealthController(downPrisma);
    await expect(downCtrl.check()).rejects.toThrow(ServiceUnavailableException);
  });

  it('AllExceptionsFilter maps Prisma P2021 missing-table error to 503 DATABASE_SCHEMA_NOT_READY without leaking details', () => {
    const filter = new AllExceptionsFilter();
    const jsonMock = jest.fn();
    const statusMock = jest.fn().mockReturnValue({ json: jsonMock });
    const setHeaderMock = jest.fn();

    const host: any = {
      switchToHttp: () => ({
        getResponse: () => ({ status: statusMock, setHeader: setHeaderMock }),
        getRequest: () => ({
          method: 'GET',
          url: '/api/v1/cms/homepage?locale=gu',
          originalUrl: '/api/v1/cms/homepage?locale=gu',
          headers: {},
        }),
      }),
    };

    filter.catch(
      { code: 'P2021', message: 'The table `public.SiteSetting` does not exist in the current database.' },
      host,
    );

    expect(statusMock).toHaveBeenCalledWith(503);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: 503,
        errorCode: 'DATABASE_SCHEMA_NOT_READY',
        path: '/api/v1/cms/homepage',
      }),
    );
    const serialized = JSON.stringify(jsonMock.mock.calls[0][0]);
    expect(serialized).not.toContain('SiteSetting');
  });

  function makeCmsPrisma(counts: { members: number; families: number; cities: number }) {
    return {
      siteSetting: { findUnique: jest.fn().mockResolvedValue(null) },
      announcement: { findMany: jest.fn().mockResolvedValue([]) },
      event: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      leadershipProfile: { findMany: jest.fn().mockResolvedValue([]) },
      memberProfile: {
        count: jest.fn().mockResolvedValue(counts.members),
        groupBy: jest.fn().mockResolvedValue([]),
      },
      familyProfile: { count: jest.fn().mockResolvedValue(counts.families) },
      scholarship: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
      },
      scholarshipApplication: { count: jest.fn().mockResolvedValue(0) },
      bloodDonorProfile: { count: jest.fn().mockResolvedValue(0) },
      city: {
        count: jest.fn().mockResolvedValue(counts.cities),
        findMany: jest.fn().mockResolvedValue([]),
      },
      assistanceRequest: { count: jest.fn().mockResolvedValue(0) },
      volunteer: { count: jest.fn().mockResolvedValue(0) },
      jobListing: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
      },
      banner: { findMany: jest.fn().mockResolvedValue([]) },
      mediaCategory: { findMany: jest.fn().mockResolvedValue([]) },
      galleryMedia: { findMany: jest.fn().mockResolvedValue([]) },
      communityPost: { findMany: jest.fn().mockResolvedValue([]) },
      liveEvent: { findFirst: jest.fn().mockResolvedValue(null) },
      convention: { findMany: jest.fn().mockResolvedValue([]) },
      systemSetting: { findMany: jest.fn().mockResolvedValue([]) },
    };
  }

  it('CmsService.getHomepagePayload returns live statistics and handles an empty database cleanly', async () => {
    const storageMock: any = {
      refreshSignedUrlIfNeeded: jest.fn().mockImplementation(async (v: string) => v || ''),
      getSignedDownloadUrl: jest.fn(),
    };

    const populatedCms = new CmsService(
      makeCmsPrisma({ members: 142, families: 58, cities: 7 }) as any,
      storageMock,
      {} as any,
      {} as any,
    );
    const populated = await populatedCms.getHomepagePayload(LocaleCode.en);
    expect(populated.stats.verifiedMembersCount).toBe(142);
    expect(populated.stats.familiesCount).toBe(58);
    expect(populated.stats.activeCitiesCount).toBe(7);
    expect(populated.cmsHomepage.showCommunityStats).toBe(true);

    const emptyCms = new CmsService(
      makeCmsPrisma({ members: 0, families: 0, cities: 0 }) as any,
      storageMock,
      {} as any,
      {} as any,
    );
    const empty = await emptyCms.getHomepagePayload(LocaleCode.gu);
    expect(empty.stats.verifiedMembersCount).toBe(0);
    expect(empty.stats.familiesCount).toBe(0);
    expect(empty.announcements).toEqual([]);
    expect(empty.cityNetwork).toEqual([]);
    expect(empty.activeLiveEvent).toBeNull();
  });

  it('CmsService rethrows database errors without masking failures as empty statistics', async () => {
    const brokenPrisma: any = makeCmsPrisma({ members: 0, families: 0, cities: 0 });
    brokenPrisma.siteSetting.findUnique.mockRejectedValue(
      Object.assign(new Error('The table public.SiteSetting does not exist'), { code: 'P2021' }),
    );
    const storageMock: any = {
      refreshSignedUrlIfNeeded: jest.fn().mockResolvedValue(''),
    };
    const cms = new CmsService(brokenPrisma, storageMock, {} as any, {} as any);

    await expect(cms.getSiteConfigPublic()).rejects.toThrow(/SiteSetting/);
    await expect(cms.getHomepagePayload(LocaleCode.gu)).rejects.toThrow(/SiteSetting/);
  });
});
