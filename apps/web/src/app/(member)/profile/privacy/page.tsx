'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Shield } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { ErrorState } from '@/components/loading';
import { Button, Card, Skeleton } from '@/components/ui/primitives';

export default function ProfilePrivacyPage() {
  const { dict, toast } = useApp();
  const qc = useQueryClient();
  const { data: profile, isLoading, isError, refetch } = useQuery({
    queryKey: ['my-member-profile'],
    queryFn: () => apiFetch<any>('/members/me'),
  });

  const [prefs, setPrefs] = useState({
    showInDirectory: false,
    showPhoneToMembers: false,
    showEmailToMembers: false,
    showAddressToMembers: false,
    showOccupation: true,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile?.privacyPreference) {
      const p = profile.privacyPreference;
      setPrefs({
        showInDirectory: Boolean(p.showInDirectory),
        showPhoneToMembers: Boolean(p.showPhoneToMembers),
        showEmailToMembers: Boolean(p.showEmailToMembers),
        showAddressToMembers: Boolean(p.showAddressToMembers),
        showOccupation: p.showOccupation !== false,
      });
    }
  }, [profile]);

  async function savePrivacy(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/members/me', {
        method: 'PATCH',
        body: JSON.stringify(prefs),
      });
      toast('Privacy preferences updated successfully.', 'success');
      qc.invalidateQueries({ queryKey: ['my-member-profile'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  }

  if (isLoading) return <Skeleton className="h-64" />;

  if (isError) {
    return (
      <ErrorState
        title="Unable to load privacy settings"
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-[#101D35] flex items-center gap-2">
          <Shield className="h-6 w-6 text-[#28745B]" /> {dict.portal.privacy}
        </h1>
        <Link href="/profile" className="text-xs font-semibold text-[#28745B] hover:underline inline-flex items-center gap-1">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Profile
        </Link>
      </div>

      <Card className="p-6">
        <form onSubmit={savePrivacy} className="space-y-4">
          <p className="text-sm text-[#475569]">
            Control how your verified community profile appears to fellow signed-in Babar Community members. Private documents and phone numbers are never publicly indexed.
          </p>

          <div className="space-y-3">
            {[
              {
                key: 'showInDirectory' as const,
                title: 'Show my profile in Community Member Directory',
                desc: 'Only your name, member number, city, and native village are visible when enabled.',
              },
              {
                key: 'showOccupation' as const,
                title: 'Display Education & Occupation in directory',
                desc: 'Helps community youth and professionals network with you.',
              },
              {
                key: 'showPhoneToMembers' as const,
                title: 'Allow verified signed-in members to view my mobile number',
                desc: 'Off by default to protect your mobile privacy.',
              },
              {
                key: 'showEmailToMembers' as const,
                title: 'Allow verified signed-in members to view my email address',
                desc: 'Keep off unless you want direct email contact from verified members.',
              },
              {
                key: 'showAddressToMembers' as const,
                title: 'Allow verified signed-in members to view my street address',
                desc: 'City/district remain summary-only if this is unchecked.',
              },
            ].map((item) => (
              <label key={item.key} className="flex items-start gap-3 rounded-xl border border-[#e5dfd0] bg-[#F7F6F2]/60 p-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs[item.key]}
                  onChange={(e) => setPrefs({ ...prefs, [item.key]: e.target.checked })}
                  className="mt-1"
                />
                <div>
                  <div className="text-sm font-bold text-[#101D35]">{item.title}</div>
                  <div className="text-xs text-[#475569] mt-0.5">{item.desc}</div>
                </div>
              </label>
            ))}
          </div>

          <Button type="submit" disabled={saving}>
            {saving ? 'Saving...' : dict.portal.saveChanges}
          </Button>
        </form>
      </Card>
    </div>
  );
}
