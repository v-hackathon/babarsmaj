'use client';

import React, { useEffect, useState } from 'react';
import { Home, RefreshCw, ServerCrash } from 'lucide-react';
import { BRAND_LOGO_ALT, BRAND_LOGO_SRC } from '@/components/brand/BrandLogo';
import { API_BASE } from '@/lib/api';

export default function RootGlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [referenceId, setReferenceId] = useState<string | undefined>(error?.digest);

  useEffect(() => {
    fetch(`${API_BASE}/system/client-error`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        errorType: error?.name || 'RootGlobalError',
        errorCode: 'CLIENT_RUNTIME_ERROR',
        route: typeof window !== 'undefined' ? window.location.pathname : '/',
        message: error?.message || 'Root layout error boundary triggered',
      }),
    })
      .then((r) => r.json())
      .then((json) => {
        const ref = json?.data?.referenceId || json?.referenceId;
        if (ref) setReferenceId(ref);
      })
      .catch(() => undefined);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-[#F7F6F2] text-[#17243A] font-sans">
        <div className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="w-full max-w-2xl rounded-3xl bg-white border border-[#e5dfd0] shadow-xl overflow-hidden">
            <div className="bg-[#101D35] px-6 py-4 border-b-4 border-[#D6AA48] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={BRAND_LOGO_SRC}
                  alt={BRAND_LOGO_ALT}
                  className="h-10 w-auto rounded bg-white p-0.5 object-contain"
                />
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#D6AA48]">
                    Babar Community
                  </div>
                  <div className="text-xs text-slate-200">Official Digital Platform</div>
                </div>
              </div>
              <span className="rounded-full bg-[#172744] border border-[#D6AA48]/50 px-3 py-1 text-xs font-bold text-[#D6AA48]">
                500 • System Recovery
              </span>
            </div>

            <div className="p-7 sm:p-10 text-center space-y-4">
              <div className="mx-auto h-16 w-16 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center text-[#991B1B]">
                <ServerCrash className="h-8 w-8" />
              </div>
              <h1 className="text-2xl font-bold text-[#101D35]">Unexpected Platform Error</h1>
              <p className="text-sm text-[#475569] max-w-lg mx-auto leading-relaxed">
                A temporary interruption prevented the page from loading cleanly. Try reloading or return to the homepage.
              </p>
              {referenceId && (
                <div className="inline-flex items-center gap-2 rounded-lg bg-[#F7F6F2] border border-[#d6cfc0] px-3 py-1.5 text-xs text-[#475569]">
                  <span>Reference ID:</span>
                  <code className="font-mono font-bold text-[#101D35]">{referenceId}</code>
                </div>
              )}
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => reset()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#D6AA48] hover:bg-[#c59a3a] px-5 py-2.5 text-sm font-bold text-[#101D35] cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" /> Try Again
                </button>
                <a
                  href="/"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#101D35] hover:bg-[#1a2c4f] px-5 py-2.5 text-sm font-semibold text-white"
                >
                  <Home className="h-4 w-4" /> Go to Homepage
                </a>
              </div>
            </div>
          </div>
        </div>
        <footer className="mt-auto border-t-2 border-[#D6AA48]/60 bg-[#101D35] text-white px-6 py-4 text-center text-xs">
          © {new Date().getFullYear()}{' '}
          <strong className="text-[#D6AA48]">Babar Community</strong> | Developed by{' '}
          <strong className="text-[#D6AA48]">Therynox</strong>
        </footer>
      </body>
    </html>
  );
}
