export const UPDATE_BANNER_MESSAGE =
  'A new version of Babar Community is available.';
export const UPDATE_CHECK_INTERVAL_MS = 5 * 60 * 1000;
export const UPDATE_CHECK_COOLDOWN_MS = 30 * 1000;
export const UPDATE_BROADCAST_CHANNEL = 'bc_sw_update_channel';

export interface UpdateAvailabilityState {
  waitingWorker: ServiceWorker | null;
  serverBuildId: string | null;
  initialBuildId: string | null;
}

export interface BusyActivitySignals {
  activeApiCount: number;
  activePageCount: number;
  hasActiveTransfer: boolean;
  hasSubmittingForm: boolean;
  hasDirtyForm: boolean;
  hasBlockingDialog: boolean;
}

/**
 * Computes a deterministic version token for deduplicating update notifications
 * across SW updatefound events, tab focus re-checks, and /api/version polls.
 */
export function resolveUpdateVersionKey(params: {
  waitingScriptUrl?: string | null;
  initialBuildId?: string | null;
  serverBuildId?: string | null;
}): string | null {
  const { waitingScriptUrl, initialBuildId, serverBuildId } = params;
  const hasNewServerBuild =
    Boolean(serverBuildId) &&
    Boolean(initialBuildId) &&
    serverBuildId !== initialBuildId;

  if (waitingScriptUrl && hasNewServerBuild) {
    return `sw:${waitingScriptUrl}|build:${serverBuildId}`;
  }
  if (waitingScriptUrl) {
    return `sw:${waitingScriptUrl}`;
  }
  if (hasNewServerBuild) {
    return `build:${serverBuildId}`;
  }
  return null;
}

/**
 * Returns true if the user is currently submitting a form, editing form data,
 * uploading/downloading files, or inside a blocking dialog (Welcome / Confirm).
 */
export function isUserPerformingCriticalAction(
  signals: BusyActivitySignals,
): boolean {
  return Boolean(
    signals.activeApiCount > 0 ||
      signals.activePageCount > 0 ||
      signals.hasActiveTransfer ||
      signals.hasSubmittingForm ||
      signals.hasDirtyForm ||
      signals.hasBlockingDialog,
  );
}

/**
 * Ensures we never show duplicate banners for the same version and never
 * interrupt users while critical actions or form submissions are in progress.
 */
export function shouldDisplayUpdateBanner(params: {
  versionKey: string | null;
  dismissedVersionKey: string | null;
  isUpdating: boolean;
  isUserBusy: boolean;
}): boolean {
  const { versionKey, dismissedVersionKey, isUpdating, isUserBusy } = params;
  if (!versionKey || isUpdating || isUserBusy) {
    return false;
  }
  if (dismissedVersionKey && dismissedVersionKey === versionKey) {
    return false;
  }
  return true;
}

/**
 * Clears obsolete runtime page and static-chunk caches while preserving the
 * active app shell cache, authentication cookies, localStorage, and sessionStorage.
 * (Older shell-* cache versions are deleted safely by the new SW's activate handler.)
 */
export async function clearObsoleteRuntimeCachesSafe(
  cacheStorage?: CacheStorage,
): Promise<void> {
  const target =
    cacheStorage ?? (typeof window !== 'undefined' && 'caches' in window ? window.caches : undefined);
  if (!target) return;
  try {
    const keys = await target.keys();
    await Promise.all(
      keys
        .filter(
          (key) =>
            key.startsWith('babar-samaj-public-') ||
            key.startsWith('babar-samaj-static-'),
        )
        .map((key) => target.delete(key)),
    );
  } catch {
    // CacheStorage may be blocked in restricted contexts; fail silently
  }
}
