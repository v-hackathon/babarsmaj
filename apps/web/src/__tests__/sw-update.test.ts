import { describe, expect, it, vi } from 'vitest';
import {
  clearObsoleteRuntimeCachesSafe,
  isUserPerformingCriticalAction,
  resolveUpdateVersionKey,
  shouldDisplayUpdateBanner,
} from '../components/pwa/sw-update-helpers';

describe('PWA Automatic Update Helpers', () => {
  it('computes deterministic deduplication keys across SW and build IDs', () => {
    expect(
      resolveUpdateVersionKey({
        waitingScriptUrl: null,
        initialBuildId: 'b1',
        serverBuildId: 'b1',
      }),
    ).toBeNull();

    expect(
      resolveUpdateVersionKey({
        waitingScriptUrl: 'https://babarsmaj.vercel.app/sw.js#1',
        initialBuildId: 'b1',
        serverBuildId: 'b1',
      }),
    ).toBe('sw:https://babarsmaj.vercel.app/sw.js#1');

    expect(
      resolveUpdateVersionKey({
        waitingScriptUrl: null,
        initialBuildId: 'b1',
        serverBuildId: 'b2',
      }),
    ).toBe('build:b2');

    expect(
      resolveUpdateVersionKey({
        waitingScriptUrl: 'https://babarsmaj.vercel.app/sw.js#1',
        initialBuildId: 'b1',
        serverBuildId: 'b2',
      }),
    ).toBe('sw:https://babarsmaj.vercel.app/sw.js#1|build:b2');
  });

  it('prevents interrupting users during forms, uploads, API calls, or blocking dialogs', () => {
    const idleSignals = {
      activeApiCount: 0,
      activePageCount: 0,
      hasActiveTransfer: false,
      hasSubmittingForm: false,
      hasDirtyForm: false,
      hasBlockingDialog: false,
    };
    expect(isUserPerformingCriticalAction(idleSignals)).toBe(false);
    expect(
      isUserPerformingCriticalAction({ ...idleSignals, activeApiCount: 1 }),
    ).toBe(true);
    expect(
      isUserPerformingCriticalAction({ ...idleSignals, hasActiveTransfer: true }),
    ).toBe(true);
    expect(
      isUserPerformingCriticalAction({ ...idleSignals, hasSubmittingForm: true }),
    ).toBe(true);
    expect(
      isUserPerformingCriticalAction({ ...idleSignals, hasDirtyForm: true }),
    ).toBe(true);
    expect(
      isUserPerformingCriticalAction({ ...idleSignals, hasBlockingDialog: true }),
    ).toBe(true);
  });

  it('suppresses duplicate banners for dismissed versions and busy users', () => {
    expect(
      shouldDisplayUpdateBanner({
        versionKey: 'build:v2',
        dismissedVersionKey: null,
        isUpdating: false,
        isUserBusy: false,
      }),
    ).toBe(true);

    expect(
      shouldDisplayUpdateBanner({
        versionKey: 'build:v2',
        dismissedVersionKey: 'build:v2',
        isUpdating: false,
        isUserBusy: false,
      }),
    ).toBe(false);

    expect(
      shouldDisplayUpdateBanner({
        versionKey: 'build:v2',
        dismissedVersionKey: null,
        isUpdating: false,
        isUserBusy: true,
      }),
    ).toBe(false);

    expect(
      shouldDisplayUpdateBanner({
        versionKey: 'build:v2',
        dismissedVersionKey: null,
        isUpdating: true,
        isUserBusy: false,
      }),
    ).toBe(false);
  });

  it('clears runtime public/static caches while preserving shell caches for SW activate cleanup', async () => {
    const deleted: string[] = [];
    const mockCaches = {
      keys: vi.fn().mockResolvedValue([
        'babar-samaj-shell-v11',
        'babar-samaj-shell-v12',
        'babar-samaj-static-v11',
        'babar-samaj-public-v11',
      ]),
      delete: vi.fn(async (k: string) => {
        deleted.push(k);
        return true;
      }),
    } as unknown as CacheStorage;

    await clearObsoleteRuntimeCachesSafe(mockCaches);

    expect(deleted).toContain('babar-samaj-static-v11');
    expect(deleted).toContain('babar-samaj-public-v11');
    expect(deleted).not.toContain('babar-samaj-shell-v11');
    expect(deleted).not.toContain('babar-samaj-shell-v12');
  });
});
