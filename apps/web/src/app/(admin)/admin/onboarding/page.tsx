'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { PageLayout } from '@/components/admin/layout/PageLayout';
import { Badge, Card, Input } from '@/components/ui/primitives';
import { ButtonLoader } from '@/components/loading';

export default function AdminOnboardingPage() {
  const { user, dict, refreshUser, toast } = useApp();
  const router = useRouter();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [designationEn, setDesignationEn] = useState('');
  const [designationGu, setDesignationGu] = useState('');
  const [designationHi, setDesignationHi] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user && !user.onboarding?.adminOnboardingRequired) {
      router.replace('/admin');
    }
  }, [user, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await apiFetch('/admin/onboarding/complete', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim() || undefined,
          designationEn: designationEn.trim() || undefined,
          designationGu: designationGu.trim() || undefined,
          designationHi: designationHi.trim() || undefined,
          mobileNumber: mobileNumber.trim() || '',
        }),
      });
      await refreshUser();
      toast('Administrator onboarding completed.', 'success');
      router.replace('/admin');
    } catch (err) {
      toast(
        err instanceof ApiError ? err.message : 'Unable to complete admin onboarding.',
        'error',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageLayout
      title={dict.onboarding.adminTitle}
      description={dict.onboarding.adminSubtitle}
    >
      <div className="mx-auto max-w-2xl">
        <Card className="p-6 space-y-5 border-[#D6A84B]">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#101D35]" />
            <span className="text-sm font-bold text-[#101D35]">Assigned Roles:</span>
            {(user?.roles || []).map((role) => (
              <Badge key={role} tone="navy">
                {role}
              </Badge>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold mb-1.5">{dict.auth.fullName}</label>
              <Input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                minLength={2}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Designation (English)</label>
                <Input
                  value={designationEn}
                  onChange={(e) => setDesignationEn(e.target.value)}
                  placeholder="City Administrator"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Designation (Gujarati)</label>
                <Input
                  value={designationGu}
                  onChange={(e) => setDesignationGu(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Designation (Hindi)</label>
                <Input
                  value={designationHi}
                  onChange={(e) => setDesignationHi(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1.5">{dict.auth.mobile} (Optional)</label>
              <Input
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value)}
                placeholder="+919876543210"
              />
            </div>

            <ButtonLoader
              type="submit"
              variant="gold"
              className="w-full min-h-[46px]"
              loading={saving}
              loadingText={dict.onboarding.saving}
            >
              <CheckCircle2 className="h-4 w-4" />
              {dict.onboarding.adminFinish}
            </ButtonLoader>
          </form>
        </Card>
      </div>
    </PageLayout>
  );
}
