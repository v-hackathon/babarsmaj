import { ApiError } from './api';

export function formatStatsErrorDescription(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status >= 500) {
      const refSuffix = error.referenceId ? ` (Ref: ${error.referenceId})` : '';
      return `The community service is temporarily unavailable (HTTP ${error.status})${refSuffix}.`;
    }
    if (error.kind === 'TIMEOUT') {
      return 'The request to load community statistics timed out. Please retry.';
    }
    if (error.kind === 'OFFLINE') {
      return 'Our network connection may have been interrupted.';
    }
    return error.message || 'Unable to load community statistics right now.';
  }
  return 'Our network connection may have been interrupted.';
}
