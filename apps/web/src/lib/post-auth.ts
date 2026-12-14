import { AuthUserSummary } from '@babar/shared-types';

export function resolvePostAuthDestination(
  user: AuthUserSummary | null | undefined,
  options?: { appTarget?: 'member' | 'admin'; fallback?: string },
): string {
  const onboarding = user?.onboarding;
  const appTarget = options?.appTarget;

  if (appTarget === 'admin') {
    if (!onboarding?.isAdminPortalUser) {
      return '/admin/error/unauthorized-admin-access';
    }
    if (onboarding.adminOnboardingRequired) {
      return '/admin/onboarding';
    }
    return '/admin';
  }

  if (onboarding?.isAdminPortalUser) {
    if (onboarding.adminOnboardingRequired) {
      return '/admin/onboarding';
    }
    if (options?.fallback?.startsWith('/admin')) {
      return options.fallback;
    }
    // Admins using the member login/dashboard flow enter dashboard unless onboarding incomplete
    if (onboarding && !onboarding.profileCompleted && user?.memberId) {
      return '/onboarding/profile';
    }
    return options?.fallback || '/admin';
  }

  if (onboarding && !onboarding.profileCompleted) {
    return '/onboarding/profile';
  }

  return options?.fallback || '/dashboard';
}

export function extractOtpCooldownSeconds(err: unknown, fallback = 60): number {
  if (!err || typeof err !== 'object') return fallback;
  const msg = 'message' in err ? String((err as { message?: unknown }).message ?? '') : '';
  const match = msg.match(/(\d+)\s+second/i);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return fallback;
}
