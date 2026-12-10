'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Lock, ShieldAlert, UserX, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Button, Card, Input, Skeleton, Textarea } from '@/components/ui/primitives';
import { AdminAvatar } from '@/components/admin/AdminAvatar';
import { ButtonLoader } from '@/components/loading';

export type MemberImpactResponse = {
  member: {
    userId: string;
    memberId: string | null;
    memberNumber: string | null;
    fullName: string;
    email: string;
    mobileNumber: string | null;
    city: string | null;
    photoUrl: string | null;
    verificationStatus: string | null;
    accountActive: boolean;
    roles: string[];
    joinedAt: string;
  };
  impact: {
    jobsPosted: number;
    jobApplications: number;
    eventRegistrations: number;
    scholarshipApplications: number;
    welfareRequests: number;
    matrimonialProfiles: number;
    communityPosts: number;
    donations: number;
    bloodDonorRegistered: boolean;
    activeSessions: number;
  };
  safeguards: {
    isSelf: boolean;
    isLastSuperAdmin: boolean;
    canRemove: boolean;
    blockedReason: string | null;
  };
  retentionPolicyNote: string;
};

type Props = {
  targetUserId: string | null;
  requiresPasswordConfirmation?: boolean;
  onClose: () => void;
  onCompleted?: () => void;
};

export function MemberRemovalModal({
  targetUserId,
  requiresPasswordConfirmation = true,
  onClose,
  onCompleted,
}: Props) {
  const { toast } = useApp();
  const qc = useQueryClient();
  const [mode, setMode] = useState<'SUSPEND' | 'SOFT_DELETE'>('SUSPEND');
  const [reason, setReason] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [confirmationText, setConfirmationText] = useState('');

  const { data, isLoading, isError, error } = useQuery<MemberImpactResponse>({
    queryKey: ['member-removal-impact', targetUserId],
    queryFn: () => apiFetch<MemberImpactResponse>(`/admin/super-admins/members/${targetUserId}/impact`),
    enabled: Boolean(targetUserId),
  });

  const removeMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/admin/super-admins/members/${targetUserId}/remove`, {
        method: 'POST',
        body: JSON.stringify({
          mode,
          reason,
          confirmPassword: confirmPassword || undefined,
          confirmationText: confirmationText || undefined,
        }),
      }),
    onSuccess: () => {
      toast(
        mode === 'SUSPEND'
          ? 'Member account suspended cleanly. Historical records preserved.'
          : 'Member account soft-deleted cleanly. Historical records & audit logs preserved.',
        'success',
      );
      qc.invalidateQueries({ queryKey: ['super-admins'] });
      qc.invalidateQueries({ queryKey: ['super-admin-eligible'] });
      qc.invalidateQueries({ queryKey: ['super-admin-history'] });
      qc.invalidateQueries({ queryKey: ['central-admin-members'] });
      qc.invalidateQueries({ queryKey: ['central-member-profile'] });
      onCompleted?.();
      onClose();
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const reactivateMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/admin/super-admins/members/${targetUserId}/reactivate`, {
        method: 'POST',
        body: JSON.stringify({
          reason,
          confirmPassword: confirmPassword || undefined,
          confirmationText: confirmationText || undefined,
        }),
      }),
    onSuccess: () => {
      toast('Member account reactivated successfully.', 'success');
      qc.invalidateQueries({ queryKey: ['super-admins'] });
      qc.invalidateQueries({ queryKey: ['super-admin-history'] });
      qc.invalidateQueries({ queryKey: ['central-admin-members'] });
      qc.invalidateQueries({ queryKey: ['central-member-profile'] });
      onCompleted?.();
      onClose();
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  if (!targetUserId) return null;

  const member = data?.member;
  const impact = data?.impact;
  const safeguards = data?.safeguards;
  const isSuspended = member ? !member.accountActive : false;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-removal-dialog-title"
    >
      <Card className="w-full max-w-2xl bg-white border-[#e5dfd0] shadow-2xl overflow-hidden my-auto">
        <div className="bg-[#101D35] px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-white">
            <UserX className="h-5 w-5 text-[#D6AA48] shrink-0" />
            <h2 id="member-removal-dialog-title" className="text-base font-bold">
              {isSuspended ? 'Manage Suspended Member Account' : 'Remove / Suspend Member Account'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close member removal dialog"
            className="text-slate-300 hover:text-white p-1 rounded-lg cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[82dvh] overflow-y-auto">
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-16" />
              <Skeleton className="h-32" />
            </div>
          ) : isError || !data || !member || !impact || !safeguards ? (
            <div className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-[#991B1B]">
              {(error as Error)?.message || 'Unable to load member removal impact.'}
            </div>
          ) : (
            <>
              {/* Target Member Profile Summary */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e5dfd0] bg-[#F7F6F1] p-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <AdminAvatar fullName={member.fullName} photoUrl={member.photoUrl} size="md" />
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-[#101D35] truncate">{member.fullName}</div>
                    <div className="text-xs text-[#475569] truncate">
                      {member.memberNumber || 'No Member ID'} • {member.email}
                    </div>
                    {member.city && <div className="text-xs text-[#475569]">{member.city}</div>}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {member.roles.map((r) => (
                    <Badge key={r} tone={r === 'SUPER_ADMIN' ? 'gold' : 'navy'}>
                      {r}
                    </Badge>
                  ))}
                  <Badge tone={member.accountActive ? 'green' : 'red'}>
                    {member.accountActive ? 'ACTIVE' : 'SUSPENDED'}
                  </Badge>
                </div>
              </div>

              {/* Associated Records Impact */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#101D35] mb-2">
                  Associated Community Records &amp; Submissions
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="rounded-lg border border-[#e5dfd0] p-2.5 bg-white">
                    <div className="text-[#475569]">Jobs Posted</div>
                    <div className="text-base font-bold text-[#101D35]">{impact.jobsPosted}</div>
                  </div>
                  <div className="rounded-lg border border-[#e5dfd0] p-2.5 bg-white">
                    <div className="text-[#475569]">Job Applications</div>
                    <div className="text-base font-bold text-[#101D35]">{impact.jobApplications}</div>
                  </div>
                  <div className="rounded-lg border border-[#e5dfd0] p-2.5 bg-white">
                    <div className="text-[#475569]">Event Registrations</div>
                    <div className="text-base font-bold text-[#101D35]">{impact.eventRegistrations}</div>
                  </div>
                  <div className="rounded-lg border border-[#e5dfd0] p-2.5 bg-white">
                    <div className="text-[#475569]">Scholarships</div>
                    <div className="text-base font-bold text-[#101D35]">{impact.scholarshipApplications}</div>
                  </div>
                  <div className="rounded-lg border border-[#e5dfd0] p-2.5 bg-white">
                    <div className="text-[#475569]">Welfare Requests</div>
                    <div className="text-base font-bold text-[#101D35]">{impact.welfareRequests}</div>
                  </div>
                  <div className="rounded-lg border border-[#e5dfd0] p-2.5 bg-white">
                    <div className="text-[#475569]">Matrimonial</div>
                    <div className="text-base font-bold text-[#101D35]">{impact.matrimonialProfiles}</div>
                  </div>
                  <div className="rounded-lg border border-[#e5dfd0] p-2.5 bg-white">
                    <div className="text-[#475569]">Donations</div>
                    <div className="text-base font-bold text-[#101D35]">{impact.donations}</div>
                  </div>
                  <div className="rounded-lg border border-[#e5dfd0] p-2.5 bg-white">
                    <div className="text-[#475569]">Posts / Blood Donor</div>
                    <div className="text-base font-bold text-[#101D35]">
                      {impact.communityPosts} / {impact.bloodDonorRegistered ? 'Yes' : 'No'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Impact & Retention Explanation */}
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-[#78350F] flex gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
                <div className="space-y-1">
                  <div className="font-bold">Data Retention &amp; Safety Notice</div>
                  <p className="leading-relaxed">{data.retentionPolicyNote}</p>
                </div>
              </div>

              {!safeguards.canRemove ? (
                <div className="rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs text-[#991B1B] flex items-start gap-2">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Action Blocked by Security Safeguard</div>
                    <p>{safeguards.blockedReason}</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {!isSuspended && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setMode('SUSPEND')}
                        className={`text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                          mode === 'SUSPEND'
                            ? 'border-[#101D35] bg-[#101D35]/5 ring-1 ring-[#101D35]'
                            : 'border-[#e5dfd0] bg-white hover:border-[#D6AA48]'
                        }`}
                      >
                        <div className="text-xs font-bold text-[#101D35]">
                          Suspend Account (Recommended)
                        </div>
                        <div className="text-[11px] text-[#475569] mt-0.5">
                          Blocks login and revokes sessions immediately. Can be reactivated later.
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setMode('SOFT_DELETE')}
                        className={`text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                          mode === 'SOFT_DELETE'
                            ? 'border-red-600 bg-red-50/70 ring-1 ring-red-600'
                            : 'border-[#e5dfd0] bg-white hover:border-red-400'
                        }`}
                      >
                        <div className="text-xs font-bold text-[#991B1B]">
                          Soft Delete Member Account
                        </div>
                        <div className="text-[11px] text-[#475569] mt-0.5">
                          Archives account &amp; directory profile while preserving financial/welfare/audit logs.
                        </div>
                      </button>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="member-remove-reason"
                      className="block text-xs font-bold text-[#101D35] mb-1"
                    >
                      Reason (Required for Audit Log) *
                    </label>
                    <Textarea
                      id="member-remove-reason"
                      rows={2}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Explain why this account is being suspended, archived, or reactivated..."
                    />
                  </div>

                  {requiresPasswordConfirmation ? (
                    <div>
                      <label
                        htmlFor="member-remove-password"
                        className="block text-xs font-bold text-[#101D35] mb-1 flex items-center gap-1.5"
                      >
                        <Lock className="h-3.5 w-3.5 text-[#D6AA48]" />
                        Super Admin Password Verification *
                      </label>
                      <Input
                        id="member-remove-password"
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Enter your Super Admin password to authorize"
                      />
                    </div>
                  ) : (
                    <div>
                      <label
                        htmlFor="member-remove-confirm-text"
                        className="block text-xs font-bold text-[#101D35] mb-1"
                      >
                        Type CONFIRM or Member ID ({member.memberNumber || member.email}) *
                      </label>
                      <Input
                        id="member-remove-confirm-text"
                        value={confirmationText}
                        onChange={(e) => setConfirmationText(e.target.value)}
                        placeholder="CONFIRM"
                      />
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#e5dfd0] bg-[#F7F6F1] flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>

          {safeguards?.canRemove && !isSuspended && (
            <ButtonLoader
              type="button"
              variant="danger"
              size="sm"
              loading={removeMutation.isPending}
              loadingText="Processing..."
              disabled={
                removeMutation.isPending ||
                reason.trim().length < 5 ||
                (requiresPasswordConfirmation
                  ? !confirmPassword.trim()
                  : !confirmationText.trim())
              }
              onClick={() => removeMutation.mutate()}
            >
              {mode === 'SOFT_DELETE'
                ? 'Confirm Soft Delete Account'
                : 'Confirm Suspend Account'}
            </ButtonLoader>
          )}

          {safeguards?.canRemove && isSuspended && (
            <ButtonLoader
              type="button"
              variant="primary"
              size="sm"
              loading={reactivateMutation.isPending}
              loadingText="Reactivating..."
              disabled={
                reactivateMutation.isPending ||
                reason.trim().length < 5 ||
                (requiresPasswordConfirmation
                  ? !confirmPassword.trim()
                  : !confirmationText.trim())
              }
              onClick={() => reactivateMutation.mutate()}
            >
              <CheckCircle2 className="h-4 w-4 text-[#D6AA48]" />
              Reactivate Account
            </ButtonLoader>
          )}
        </div>
      </Card>
    </div>
  );
}
