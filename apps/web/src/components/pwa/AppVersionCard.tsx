'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import { AppVersionCheckResponse } from '@babar/shared-types';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { useAppMode } from '@/components/pwa/AppModeProvider';
import { Badge, Button, Card } from '@/components/ui/primitives';

export function AppVersionCard({
  appTarget,
}: {
  appTarget: 'member' | 'admin';
}) {
  const { dict, locale } = useApp();
  const { appVersion } = useAppMode();

  const expectedPackageId =
    appTarget === 'admin' ? 'org.babarcommunity.admin' : 'org.babarcommunity.member';
  const [installedVersionCode, setInstalledVersionCode] = useState<number>(1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [snoozedVersion, setSnoozedVersion] = useState<number | null>(null);
  const [webBuildId, setWebBuildId] = useState<string | null>(null);
  const [releaseInfo, setReleaseInfo] = useState<AppVersionCheckResponse | null>(null);

  useEffect(() => {
    const bridge = (window as unknown as {
      BabarAndroidApp?: { getVersionCode?: () => number };
    }).BabarAndroidApp;
    const nativeCode = bridge?.getVersionCode?.();
    if (typeof nativeCode === 'number' && nativeCode > 0) {
      setInstalledVersionCode(nativeCode);
    }
    fetch('/api/version', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { buildId?: string } | null) => {
        if (json?.buildId) setWebBuildId(json.buildId);
      })
      .catch(() => undefined);
  }, []);

  async function checkUpdates() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<AppVersionCheckResponse>(
        `/system/app-releases/latest?app=${appTarget}&packageId=${encodeURIComponent(expectedPackageId)}&versionCode=${installedVersionCode}`,
      );
      setReleaseInfo(res);
    } catch {
      setErrorMsg(dict.appUpdates.checkError);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void checkUpdates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appTarget, installedVersionCode]);

  const releaseNotes = releaseInfo?.releaseNotes
    ? locale === 'gu'
      ? releaseInfo.releaseNotes.gu || releaseInfo.releaseNotes.en
      : locale === 'hi'
        ? releaseInfo.releaseNotes.hi || releaseInfo.releaseNotes.en
        : releaseInfo.releaseNotes.en
    : null;

  const isSnoozed =
    Boolean(releaseInfo?.latestVersionCode) &&
    !releaseInfo?.isMandatory &&
    snoozedVersion === releaseInfo?.latestVersionCode;

  return (
    <Card id="app-updates" className="p-5 space-y-4" data-testid={`app-version-card-${appTarget}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-[#28745B]" />
            <span>{dict.appUpdates.sectionTitle}</span>
          </h2>
          <p className="mt-0.5 text-xs text-[#475569]">{dict.appUpdates.webChannelNote}</p>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={checkUpdates}
          disabled={loading}
          className="min-h-[44px]"
          data-testid={`check-app-updates-${appTarget}`}
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? dict.appUpdates.checking : dict.appUpdates.checkNow}</span>
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl border border-[#e5dfd0] bg-[#F7F6F2] p-3.5">
          <div className="text-xs font-semibold text-[#475569]">{dict.appUpdates.installedVersion}</div>
          <div className="mt-1 font-bold text-[#101D35]">
            v{appVersion} (build {installedVersionCode})
          </div>
          <div className="mt-0.5 text-[11px] font-mono text-[#475569] truncate">
            {expectedPackageId}
          </div>
          {webBuildId && (
            <div className="mt-1 text-[11px] text-[#475569] truncate">
              Web PWA: <span className="font-mono">{webBuildId}</span>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#e5dfd0] bg-[#F7F6F2] p-3.5">
          <div className="text-xs font-semibold text-[#475569]">{dict.appUpdates.latestVersion}</div>
          {releaseInfo?.latestReleaseAvailable ? (
            <>
              <div className="mt-1 flex flex-wrap items-center gap-2 font-bold text-[#101D35]">
                <span>
                  v{releaseInfo.latestVersionName} (code {releaseInfo.latestVersionCode})
                </span>
                {releaseInfo.updateAvailable ? (
                  releaseInfo.isMandatory ? (
                    <Badge tone="red">{dict.appUpdates.mandatoryBadge}</Badge>
                  ) : (
                    <Badge tone="gold">{dict.appUpdates.updateAvailable}</Badge>
                  )
                ) : (
                  <Badge tone="green">{dict.appUpdates.upToDate}</Badge>
                )}
              </div>
              {releaseNotes && (
                <div className="mt-1.5 text-xs text-[#475569]">
                  <strong>{dict.appUpdates.releaseNotes}:</strong> {releaseNotes}
                </div>
              )}
            </>
          ) : (
            <div className="mt-1 flex items-center gap-1.5 text-sm font-medium text-[#28745B]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{dict.appUpdates.upToDate}</span>
            </div>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <Button size="sm" variant="outline" onClick={checkUpdates} className="min-h-[40px]">
            {dict.appUpdates.retry}
          </Button>
        </div>
      )}

      {releaseInfo?.updateAvailable && !isSnoozed && (
        <div
          className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
            releaseInfo.isMandatory
              ? 'border-red-300 bg-red-50'
              : 'border-[#D6A84B] bg-[#FDFCF9]'
          }`}
        >
          <div className="flex items-start gap-2.5 text-sm">
            {releaseInfo.isMandatory && (
              <ShieldAlert className="h-5 w-5 text-[#991B1B] shrink-0 mt-0.5" />
            )}
            <div>
              <div className="font-bold text-[#101D35]">
                {releaseInfo.isMandatory
                  ? dict.appUpdates.mandatoryBadge
                  : dict.appUpdates.updateAvailable}
              </div>
              {releaseNotes && <p className="text-xs text-[#475569] mt-0.5">{releaseNotes}</p>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {releaseInfo.apkUrl && (
              <a
                href={releaseInfo.apkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#101D35] px-4 py-2 text-sm font-semibold text-[#D6A84B] hover:bg-[#172744]"
              >
                <Download className="h-4 w-4" />
                <span>{dict.appUpdates.updateNow}</span>
              </a>
            )}
            {!releaseInfo.isMandatory && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-[44px]"
                onClick={() => setSnoozedVersion(releaseInfo.latestVersionCode ?? null)}
              >
                {dict.appUpdates.later}
              </Button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
