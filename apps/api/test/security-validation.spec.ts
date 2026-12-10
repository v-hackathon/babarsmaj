import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { RbacGuard } from '../src/common/guards/rbac.guard';
import { StorageService } from '../src/storage/storage.module';
import {
  PERMISSIONS,
  RoleCode,
  WELFARE_ALLOWED_TRANSITIONS,
  WelfareStatus,
} from '@babar/shared-types';
import {
  extractYouTubeVideoId,
  registerSchema,
  welfareApplicationSchema,
} from '@babar/validation';

describe('Security, RBAC & Validation Unit Tests', () => {
  it('enforces RBAC permissions and prevents role escalation', () => {
    const reflector = {
      getAllAndOverride: jest
        .fn()
        .mockReturnValueOnce(undefined) // roles
        .mockReturnValueOnce([PERMISSIONS.ROLES_MANAGE]), // permissions
    } as unknown as Reflector;

    const guard = new RbacGuard(reflector);
    const memberCtx: any = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          user: { id: 'u1', roles: [RoleCode.MEMBER], permissions: [] },
        }),
      }),
    };

    expect(() => guard.canActivate(memberCtx)).toThrow(ForbiddenException);

    const adminCtx: any = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          user: { id: 'u2', roles: [RoleCode.SUPER_ADMIN], permissions: [] },
        }),
      }),
    };
    expect(guard.canActivate(adminCtx)).toBe(true);
  });

  it('rejects invalid file upload MIME types in StorageService', () => {
    const config = { get: () => undefined, getOrThrow: () => '' } as unknown as ConfigService;
    const storage = new StorageService(config);
    expect(() =>
      storage.validateUpload({
        mimetype: 'application/x-msdownload',
        size: 1024,
        originalname: 'evil.exe',
      }),
    ).toThrow(BadRequestException);
  });

  it('validates registration consent & password complexity', () => {
    const bad = registerSchema.safeParse({
      fullName: 'Test User',
      email: 'test@example.com',
      password: 'weak',
      privacyConsent: false,
      termsAccepted: true,
    });
    expect(bad.success).toBe(false);
  });

  it('validates welfare workflow state transitions strictly', () => {
    expect(WELFARE_ALLOWED_TRANSITIONS[WelfareStatus.SUBMITTED]).toContain(
      WelfareStatus.UNDER_REVIEW,
    );
    expect(WELFARE_ALLOWED_TRANSITIONS[WelfareStatus.CLOSED]).toEqual([]);

    const badWelfare = welfareApplicationSchema.safeParse({
      category: 'MEDICAL',
      title: 'Need urgent help',
      description: 'Short',
      consentToReview: true,
    });
    expect(badWelfare.success).toBe(false);
  });

  it('validates official YouTube URLs and rejects invalid/non-YouTube embeds', () => {
    expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://www.youtube.com/live/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://evil.example.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(extractYouTubeVideoId('javascript:alert(1)')).toBeNull();
  });
});
