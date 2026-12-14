import { describe, expect, it } from 'vitest';
import { LocaleCode, RoleCode, VerificationStatus } from '@babar/shared-types';
import { resolvePostAuthDestination } from '../lib/post-auth';

const baseUser = {
  id: 'u-1',
  email: 'user@example.com',
  fullName: 'User',
  preferredLanguage: LocaleCode.EN,
  emailVerified: true,
  isActive: true,
  verificationStatus: VerificationStatus.VERIFIED,
  permissions: [],
};

describe('resolvePostAuthDestination', () => {
  it('routes incomplete members to /onboarding/profile', () => {
    expect(
      resolvePostAuthDestination({
        ...baseUser,
        roles: [RoleCode.MEMBER],
        memberId: 'm-1',
        onboarding: {
          profileCompleted: false,
          onboardingStep: 2,
          missingFields: ['city', 'privacyConsent'],
          consentRequired: true,
          adminOnboardingRequired: false,
          isAdminPortalUser: false,
        },
      }),
    ).toBe('/onboarding/profile');
  });

  it('routes existing completed members directly to /dashboard', () => {
    expect(
      resolvePostAuthDestination({
        ...baseUser,
        roles: [RoleCode.MEMBER],
        memberId: 'm-1',
        onboarding: {
          profileCompleted: true,
          onboardingStep: 5,
          missingFields: [],
          consentRequired: false,
          adminOnboardingRequired: false,
          isAdminPortalUser: false,
        },
      }),
    ).toBe('/dashboard');
  });

  it('blocks MEMBER users targeting admin app', () => {
    expect(
      resolvePostAuthDestination(
        {
          ...baseUser,
          roles: [RoleCode.MEMBER],
          memberId: 'm-1',
          onboarding: {
            profileCompleted: true,
            onboardingStep: 5,
            missingFields: [],
            consentRequired: false,
            adminOnboardingRequired: false,
            isAdminPortalUser: false,
          },
        },
        { appTarget: 'admin' },
      ),
    ).toBe('/admin/error/unauthorized-admin-access');
  });

  it('routes admins to /admin/onboarding when required, else /admin', () => {
    expect(
      resolvePostAuthDestination(
        {
          ...baseUser,
          roles: [RoleCode.CITY_ADMIN],
          onboarding: {
            profileCompleted: true,
            onboardingStep: 5,
            missingFields: [],
            consentRequired: false,
            adminOnboardingRequired: true,
            isAdminPortalUser: true,
          },
        },
        { appTarget: 'admin' },
      ),
    ).toBe('/admin/onboarding');

    expect(
      resolvePostAuthDestination(
        {
          ...baseUser,
          roles: [RoleCode.SUPER_ADMIN],
          onboarding: {
            profileCompleted: true,
            onboardingStep: 5,
            missingFields: [],
            consentRequired: false,
            adminOnboardingRequired: false,
            isAdminPortalUser: true,
          },
        },
        { appTarget: 'admin' },
      ),
    ).toBe('/admin');
  });
});
