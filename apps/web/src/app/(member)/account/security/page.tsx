'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Lock, Play, Shield, Trash2 } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { triggerWelcomeReplay } from '@/components/loading';
import { AppVersionCard } from '@/components/pwa/AppVersionCard';
import { Button, Card, ConfirmDialog, Input } from '@/components/ui/primitives';

export default function AccountSecurityPage() {
  const { dict, logout, toast } = useApp();
  const router = useRouter();
  const qc = useQueryClient();
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [changingPw, setChangingPw] = useState(false);

  const {
    data: sessions,
    isLoading: sessionsLoading,
    isError: sessionsError,
    refetch: refetchSessions,
  } = useQuery({
    queryKey: ['my-sessions'],
    queryFn: () => apiFetch<Array<any>>('/auth/sessions'),
  });

  async function handlePasswordChange(e: React.FormEvent) {
    e.preventDefault();
    setChangingPw(true);
    try {
      await apiFetch('/auth/password/change', {
        method: 'POST',
        body: JSON.stringify(pwForm),
      });
      toast('Password updated securely.', 'success');
      setPwForm({ currentPassword: '', newPassword: '' });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to change password', 'error');
    } finally {
      setChangingPw(false);
    }
  }

  async function revokeSession(id: string) {
    await apiFetch(`/auth/sessions/${id}`, { method: 'DELETE' });
    toast('Session revoked.', 'success');
    qc.invalidateQueries({ queryKey: ['my-sessions'] });
  }

  async function exportMyData() {
    try {
      const data = await apiFetch('/auth/me/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'babar-community-my-data.json';
      a.click();
      URL.revokeObjectURL(url);
      toast('DPDP personal data export downloaded.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Export failed', 'error');
    }
  }

  async function handleDeactivate() {
    await apiFetch('/auth/me/deactivate', { method: 'POST' });
    await logout();
    toast('Account deactivated.', 'info');
    router.push('/');
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-[#101D35] flex items-center gap-2">
        <Shield className="h-6 w-6 text-[#28745B]" /> {dict.portal.security}
      </h1>

      <Card className="p-5 space-y-3">
        <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
          <Lock className="h-4 w-4 text-[#D6A84B]" /> {dict.portal.changePassword}
        </h2>
        <form onSubmit={handlePasswordChange} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold mb-1">Current Password</label>
            <Input
              type="password"
              required
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">New Password (min 8 characters)</label>
            <Input
              type="password"
              required
              minLength={8}
              value={pwForm.newPassword}
              onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
            />
          </div>
          <Button type="submit" disabled={changingPw}>
            {changingPw ? 'Updating...' : dict.portal.changePassword}
          </Button>
        </form>
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="text-base font-bold text-[#101D35]">Active Sessions</h2>
        {sessionsLoading ? (
          <p className="text-sm text-[#475569]">{dict.portal.loading}</p>
        ) : sessionsError ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-[#991B1B]">
            <span>Unable to load active sessions.</span>
            <Button size="sm" variant="outline" onClick={() => refetchSessions()} className="min-h-[40px]">
              Retry
            </Button>
          </div>
        ) : !sessions?.length ? (
          <p className="text-sm text-[#475569]">No active sessions found.</p>
        ) : (
          sessions.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F7F6F2] p-3 text-sm">
              <div>
                <div className="font-medium text-[#101D35]">{s.userAgent || 'Browser Session'}</div>
                <div className="text-xs text-[#475569]">
                  IP: {s.ipAddress || 'local'} • Expires {new Date(s.expiresAt).toLocaleDateString()}
                </div>
              </div>
              <Button size="sm" variant="outline" onClick={() => revokeSession(s.id)}>Revoke</Button>
            </div>
          ))
        )}
      </Card>

      <AppVersionCard appTarget="member" />

      <Card className="p-5 space-y-3">
        <h2 className="text-base font-bold text-[#101D35]">{dict.welcomeIntro.settingsTitle}</h2>
        <p className="text-xs text-[#475569]">{dict.welcomeIntro.settingsDesc}</p>
        <div>
          <Button variant="gold" size="sm" onClick={() => triggerWelcomeReplay()}>
            <Play className="h-3.5 w-3.5" /> {dict.welcomeIntro.replay}
          </Button>
        </div>
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="text-base font-bold text-[#101D35]">Data Protection & Account Lifecycle</h2>
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={exportMyData}>
            <Download className="h-4 w-4" /> Export My Data (JSON)
          </Button>
          <Button variant="danger" onClick={() => setConfirmDeactivate(true)}>
            <Trash2 className="h-4 w-4" /> Deactivate Account
          </Button>
        </div>
      </Card>

      <ConfirmDialog
        open={confirmDeactivate}
        title="Deactivate your Babar Community account?"
        description="Your active sessions will be revoked immediately and your profile will no longer be accessible until reactivated by administrators."
        confirmLabel="Deactivate Account"
        onCancel={() => setConfirmDeactivate(false)}
        onConfirm={handleDeactivate}
      />
    </div>
  );
}
