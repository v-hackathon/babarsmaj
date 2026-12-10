'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Clock, Globe, Mail, Phone, ShieldCheck, Sparkles, Wrench } from 'lucide-react';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { Button } from '@/components/ui/primitives';
import { API_BASE } from '@/lib/api';
import { sanitizeSafeHref } from '@/lib/sanitize';

type PublicMaintenancePayload = {
  enabled: boolean;
  heading?: string;
  announcement?: string;
  illustrationStyle?: 'wrench' | 'shield' | 'upgrade' | 'clock' | 'custom';
  illustrationUrl?: string | null;
  expectedCompletionAt?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  contactNote?: string | null;
  showSocialLinks?: boolean;
  socialLinks?: Record<string, string>;
  updatedAt?: string | null;
};

export default function MaintenancePage() {
  const [info, setInfo] = useState<PublicMaintenancePayload | null>(null);

  useEffect(() => {
    fetch(`${API_BASE}/system/maintenance`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => {
        const d = json?.data || json;
        if (d) setInfo(d);
      })
      .catch(() => undefined);
  }, []);

  const etaFormatted = info?.expectedCompletionAt
    ? new Date(info.expectedCompletionAt).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : null;

  const IllustrationIcon =
    info?.illustrationStyle === 'shield'
      ? ShieldCheck
      : info?.illustrationStyle === 'upgrade'
        ? Sparkles
        : info?.illustrationStyle === 'clock'
          ? Clock
          : Wrench;

  const activeSocials = Object.entries(info?.socialLinks || {}).filter(
    ([, url]) => typeof url === 'string' && url.trim().length > 0,
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2] text-[#101D35]">
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-2xl rounded-2xl border border-[#e7e1d3] bg-white shadow-xl overflow-hidden">
          <div className="bg-[#111D35] px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-b-4 border-[#D6AA48]">
            <BrandLogo variant="portal" priority />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-[#D6AA48]/50 px-3 py-1 text-xs font-bold text-[#D6AA48]">
              <Clock className="h-3.5 w-3.5" />
              Scheduled Maintenance • 503
            </span>
          </div>

          <div className="p-6 sm:p-10 text-center space-y-5">
            {info?.illustrationStyle === 'custom' && sanitizeSafeHref(info.illustrationUrl, '') ? (
              <div className="mx-auto max-w-sm rounded-2xl overflow-hidden border border-[#e7e1d3] bg-[#FDFCF9]">
                <img
                  src={sanitizeSafeHref(info.illustrationUrl, '')}
                  alt="Babar Community maintenance illustration"
                  className="w-full h-44 object-cover"
                />
              </div>
            ) : (
              <div className="mx-auto h-16 w-16 rounded-2xl bg-[#111D35] text-[#D6AA48] border-2 border-[#D6AA48] flex items-center justify-center shadow-md">
                <IllustrationIcon className="h-8 w-8" />
              </div>
            )}

            <div className="space-y-2">
              <h1 className="text-2xl sm:text-3xl font-bold text-[#101D35]">
                {info?.heading || 'Platform Under Scheduled Maintenance'}
              </h1>
              <p className="text-sm sm:text-base text-[#475569] leading-relaxed max-w-xl mx-auto">
                {info?.announcement ||
                  'The Babar Community Digital Platform is undergoing scheduled upgrades to serve you better. Please check back shortly.'}
              </p>
            </div>

            {etaFormatted && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-[#D6AA48]/60 bg-[#FDFCF9] px-4 py-2 text-xs sm:text-sm font-semibold text-[#101D35]">
                <Clock className="h-4 w-4 text-[#D6AA48]" />
                Estimated Reopening: <span className="text-[#237A5B]">{etaFormatted}</span>
              </div>
            )}

            {(info?.contactEmail || info?.contactPhone || info?.contactNote) && (
              <div className="rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-4 text-left space-y-1.5 text-xs text-[#475569]">
                <div className="font-bold text-[#101D35] text-sm">Need Urgent Assistance?</div>
                {info.contactNote && <p>{info.contactNote}</p>}
                <div className="flex flex-wrap gap-4 pt-1 font-medium text-[#101D35]">
                  {info.contactEmail && (
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-[#D6AA48]" />
                      {info.contactEmail}
                    </span>
                  )}
                  {info.contactPhone && (
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-[#237A5B]" />
                      {info.contactPhone}
                    </span>
                  )}
                </div>
              </div>
            )}

            {info?.showSocialLinks && activeSocials.length > 0 && (
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {activeSocials.map(([network, url]) => (
                  <a
                    key={network}
                    href={sanitizeSafeHref(url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#e5dfd0] bg-white px-3 py-1.5 text-xs font-semibold text-[#101D35] hover:border-[#D6AA48]"
                  >
                    <Globe className="h-3.5 w-3.5 text-[#D6AA48]" />
                    <span className="capitalize">{network}</span>
                  </a>
                ))}
              </div>
            )}

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Button variant="gold" onClick={() => window.location.reload()}>
                Check Status Again
              </Button>
              <Link href="/login">
                <Button variant="outline">
                  <ShieldCheck className="h-4 w-4" />
                  Authorized Administrator Sign In
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </main>

      <footer className="bg-[#101D35] text-white border-t border-white/10 py-3.5 px-4 text-center text-xs">
        © {new Date().getFullYear()}{' '}
        <span className="font-bold text-[#D6AA48]">Babar Community</span>
        <span className="mx-2 text-slate-400">|</span>
        <span className="text-slate-300">Developed by</span>{' '}
        <span className="font-bold text-[#D6AA48]">Therynox</span>
      </footer>
    </div>
  );
}
