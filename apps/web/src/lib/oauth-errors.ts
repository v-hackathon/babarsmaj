export const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  cancelled: 'Google sign-in was cancelled before completion. You can try again anytime.',
  registration_disabled:
    'Public registration is currently closed. Existing registered members can sign in with their email or linked Google account.',
  google_login_disabled: 'Google Sign-In is currently disabled by the platform administrator.',
  login_disabled: 'Member login is currently disabled by the platform administrator.',
  not_configured:
    'Google Sign-In is pending OAuth client configuration by the platform administrator.',
  account_suspended: 'This account has been deactivated. Contact your city or central administrator.',
  account_conflict:
    'This email address is linked to a different Google identity. Sign in using your registered method.',
  verification_failed: 'Unable to verify your Google account identity. Please try again.',
  invalid_state:
    'Your Google authentication session expired or failed security verification. Please retry.',
  oauth_failed: 'Google authentication could not be completed. Please try again.',
};

export function getOAuthErrorMessage(
  code: string | null | undefined,
  registrationDisabledFallback?: string | null,
): string | null {
  if (!code) return null;
  if (code === 'registration_disabled' && registrationDisabledFallback) {
    return registrationDisabledFallback;
  }
  return OAUTH_ERROR_MESSAGES[code] || OAUTH_ERROR_MESSAGES.oauth_failed;
}
