import { describe, expect, it } from 'vitest';
import { ApiError } from '../lib/api';
import { formatStatsErrorDescription } from '../lib/homepage-error';

describe('formatStatsErrorDescription', () => {
  it('surfaces HTTP status and reference ID for 5xx backend failures', () => {
    const err = new ApiError('Unexpected error', 503, undefined, 'SERVER_UNAVAILABLE', {
      errorCode: 'DATABASE_SCHEMA_NOT_READY',
      referenceId: 'ERR-20261211-812F1D',
    });
    const text = formatStatsErrorDescription(err);
    expect(text).toContain('HTTP 503');
    expect(text).toContain('ERR-20261211-812F1D');
  });

  it('distinguishes timeout and offline failures without hiding errors', () => {
    const timeoutErr = new ApiError('Timeout', 0, undefined, 'TIMEOUT');
    expect(formatStatsErrorDescription(timeoutErr)).toContain('timed out');

    const offlineErr = new ApiError('Offline', 0, undefined, 'OFFLINE');
    expect(formatStatsErrorDescription(offlineErr)).toContain('network connection');

    const unknownErr = new Error('Socket closed');
    expect(formatStatsErrorDescription(unknownErr)).toContain('network connection');
  });
});
