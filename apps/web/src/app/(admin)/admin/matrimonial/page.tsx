'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  CheckCircle2,
  Eye,
  Flag,
  Heart,
  HeartHandshake,
  RotateCcw,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { MatrimonialPhotoImage, profileStatusTone } from '@/components/matrimonial/MatrimonialPhotoImage';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Pagination,
  Select,
  Skeleton,
  Textarea,
} from '@/components/ui/primitives';
import {
  ButtonLoader,
  SearchLoader,
  TableSkeleton,
} from '@/components/loading';

type AdminView =
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'SUSPENDED'
  | 'DELETED'
  | 'REPORTED_PROFILES'
  | 'INTERESTS'
  | 'MATCHES'
  | 'CHAT_REPORTS';

export default function AdminMatrimonialPage() {
  const { toast } = useApp();
  const qc = useQueryClient();

  const [view, setView] = useState<AdminView>('PENDING_APPROVAL');
  const [cityId, setCityId] = useState<string>('');
  const [profileFor, setProfileFor] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [page, setPage] = useState<number>(1);

  const isProfileView = ['PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'SUSPENDED', 'DELETED'].includes(view);

  const { data: cities = [] } = useQuery<Array<{ id: string; name: string; code: string }>>({
    queryKey: ['public-cities'],
    queryFn: () => apiFetch('/cities/public'),
  });

  const [reasonModal, setReasonModal] = useState<{
    id: string;
    name: string;
    action: 'REJECTED' | 'SUSPENDED';
  } | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['admin-matrimonial', view, cityId, profileFor, search, page],
    queryFn: () => {
      const qs = new URLSearchParams();
      qs.set('status', isProfileView ? view : 'PENDING_APPROVAL');
      qs.set('page', String(page));
      qs.set('limit', '12');
      if (cityId) qs.set('cityId', cityId);
      if (profileFor) qs.set('profileFor', profileFor);
      if (search.trim()) qs.set('search', search.trim());
      return apiFetch<{
        items: Array<any>;
        meta: { page: number; totalPages: number; total: number };
        counts?: Record<string, number>;
      }>(`/matrimonial/profiles?${qs.toString()}`);
    },
    enabled: isProfileView,
  });

  const { data: interests, isLoading: interestsLoading } = useQuery({
    queryKey: ['admin-matrimonial-interests'],
    queryFn: () => apiFetch<Array<any>>('/matrimonial/admin/interests'),
    enabled: view === 'INTERESTS',
  });

  const { data: matches, isLoading: matchesLoading } = useQuery({
    queryKey: ['admin-matrimonial-matches'],
    queryFn: () => apiFetch<Array<any>>('/matrimonial/admin/matches'),
    enabled: view === 'MATCHES',
  });

  const { data: reports, isLoading: reportsLoading } = useQuery({
    queryKey: ['admin-matrimonial-reports'],
    queryFn: () => apiFetch<Array<any>>('/matrimonial/admin/reports'),
    enabled: view === 'REPORTED_PROFILES' || view === 'CHAT_REPORTS',
  });

  function invalidateAll() {
    qc.invalidateQueries({ queryKey: ['admin-matrimonial'] });
    qc.invalidateQueries({ queryKey: ['matrimonial-browse'] });
    qc.invalidateQueries({ queryKey: ['matrimonial-mine'] });
  }

  async function moderate(id: string, nextStatus: string, note?: string) {
    setBusyId(id);
    try {
      await apiFetch(`/matrimonial/admin/profiles/${id}/moderate`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, moderationNote: note }),
      });
      toast(
        nextStatus === 'APPROVED'
          ? 'Profile approved along with all attached photographs.'
          : `Profile updated to ${nextStatus}.`,
        'success',
      );
      setReasonModal(null);
      setReasonText('');
      invalidateAll();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Action failed', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function restoreProfile(id: string) {
    setBusyId(id);
    try {
      await apiFetch(`/matrimonial/admin/profiles/${id}/restore`, {
        method: 'POST',
        body: JSON.stringify({ targetStatus: 'APPROVED', moderationNote: 'Restored by administrator' }),
      });
      toast('Profile restored and approved.', 'success');
      invalidateAll();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Restore failed', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDeleteProfile() {
    if (!deleteId) return;
    setBusyId(deleteId);
    try {
      await apiFetch(`/matrimonial/admin/profiles/${deleteId}`, {
        method: 'DELETE',
        body: JSON.stringify({ reason: 'Deleted from Matrimonial Profile Approvals' }),
      });
      toast('Matrimonial profile deleted safely with audit history retained.', 'info');
      setDeleteId(null);
      invalidateAll();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Delete failed', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function resolveReport(reportId: string, nextStatus: string, removeReportedPhoto = false) {
    try {
      await apiFetch(`/matrimonial/admin/reports/${reportId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          removeReportedPhoto,
          resolutionNote: removeReportedPhoto
            ? 'Inappropriate photo removed from Matrimonial profile by committee'
            : undefined,
        }),
      });
      toast(
        removeReportedPhoto
          ? 'Reported photo removed and report resolved cleanly.'
          : `Report marked ${nextStatus}.`,
        'success',
      );
      qc.invalidateQueries({ queryKey: ['admin-matrimonial-reports'] });
      invalidateAll();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed', 'error');
    }
  }

  const nineTabs: Array<{ key: AdminView; label: string; countKey?: string }> = [
    { key: 'PENDING_APPROVAL', label: 'Pending Profiles', countKey: 'PENDING_APPROVAL' },
    { key: 'APPROVED', label: 'Approved Profiles', countKey: 'APPROVED' },
    { key: 'REJECTED', label: 'Rejected Profiles', countKey: 'REJECTED' },
    { key: 'SUSPENDED', label: 'Hidden Profiles', countKey: 'SUSPENDED' },
    { key: 'DELETED', label: 'Deleted Profiles', countKey: 'DELETED' },
    { key: 'REPORTED_PROFILES', label: 'Reported Profiles' },
    { key: 'INTERESTS', label: 'Interests' },
    { key: 'MATCHES', label: 'Mutual Matches' },
    { key: 'CHAT_REPORTS', label: 'Chat Reports' },
  ];

  const cityMap = new Map(cities.map((c) => [c.id, c.name]));

  return (
    <div className="space-y-5">
      <p className="text-xs sm:text-sm text-[#475569]">
        City-routed matrimonial moderation, photograph gallery review inside View Profile, and abuse report resolution.
      </p>

      {/* 9-Tab Workflow */}
      <div className="flex flex-wrap gap-2">
        {nineTabs.map((t) => {
          const counts = data?.counts || {};
          const badgeCount = t.countKey ? counts[t.countKey] : undefined;
          const active = view === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setView(t.key);
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#101F3B] text-[#DDAA43] border-[#101F3B]'
                  : 'bg-white text-[#17243A] border-[#d6cfc0] hover:border-[#101F3B]'
              }`}
            >
              <span>{t.label}</span>
              {badgeCount !== undefined && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    active ? 'bg-[#DDAA43] text-[#101F3B]' : 'bg-[#F7F5F0] text-[#101F3B]'
                  }`}
                >
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {isProfileView && (
        <div className="space-y-4">
          {/* Search, City & Bride/Groom Filter */}
          <Card className="p-3.5 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <div className="sm:col-span-2 relative">
              <Search className="h-3.5 w-3.5 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                className="pl-8 min-h-[38px] text-sm"
                placeholder="Search full name, Matrimonial ID (BCM-...), city, education..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <Select
              className="min-h-[38px] text-sm"
              value={cityId}
              onChange={(e) => {
                setCityId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Accessible Cities</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select
              className="min-h-[38px] text-sm"
              value={profileFor}
              onChange={(e) => {
                setProfileFor(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All (Bride &amp; Groom)</option>
              <option value="BRIDE">Bride</option>
              <option value="GROOM">Groom</option>
            </Select>
          </Card>

          {isLoading ? (
            <TableSkeleton rows={5} cols={4} />
          ) : !data?.items?.length ? (
            <EmptyState title="No matrimonial profiles in this queue" />
          ) : (
            <>
              <SearchLoader active={isFetching && !isLoading} label="Refreshing queue..." />
              <div className="space-y-4">
                {data.items.map((p) => {
                  const canApprove = p.status === 'PENDING_APPROVAL';
                  const canReject = p.status !== 'REJECTED' && p.status !== 'DELETED';
                  const canSuspend = p.status === 'APPROVED' || p.status === 'PENDING_APPROVAL';
                  const canRestore = ['REJECTED', 'SUSPENDED', 'DELETED', 'DEACTIVATED'].includes(p.status);
                  const isDeleted = p.status === 'DELETED';

                  return (
                    <Card key={p.id} className="p-4 sm:p-5 space-y-4 bg-white">
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-[#efeae0] pb-3">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-lg font-bold text-[#101F3B]">{p.fullName}</h2>
                            <span className="font-mono text-xs font-semibold text-[#475569]">
                              {p.profileCode}
                            </span>
                            <Badge tone="navy">{p.profileFor}</Badge>
                            <Badge tone={profileStatusTone(p.status)}>{p.status}</Badge>
                            {p.assignedCityId && (
                              <Badge tone="slate">
                                City Team: {cityMap.get(p.assignedCityId) || p.city}
                              </Badge>
                            )}
                            {p.isFallbackAssigned && (
                              <Badge tone="gold">Fallback Assigned</Badge>
                            )}
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1 text-xs text-[#17243A] pt-1">
                            <div>
                              <span className="text-[#475569]">DOB / Age: </span>
                              <strong>
                                {p.dateOfBirth ? new Date(p.dateOfBirth).toISOString().slice(0, 10) : '-'} ({p.age} yrs)
                              </strong>
                            </div>
                            <div>
                              <span className="text-[#475569]">Education: </span>
                              <strong>{p.education}</strong>
                            </div>
                            <div>
                              <span className="text-[#475569]">Occupation: </span>
                              <strong>{p.occupation}</strong>
                            </div>
                            <div>
                              <span className="text-[#475569]">Location: </span>
                              <strong>{p.city}, {p.district}</strong>
                            </div>
                            <div>
                              <span className="text-[#475569]">Created: </span>
                              <strong>{new Date(p.createdAt).toLocaleDateString()}</strong>
                            </div>
                            <div>
                              <span className="text-[#475569]">Photographs: </span>
                              <strong>{p.photos?.length || 0} attached</strong>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Link href={`/admin/matrimonial/${p.id}`}>
                            <Button size="sm" variant="primary">
                              <Eye className="h-3.5 w-3.5" /> View Profile
                            </Button>
                          </Link>
                          {canApprove && (
                            <ButtonLoader
                              size="sm"
                              variant="secondary"
                              loading={busyId === p.id}
                              loadingText="Processing..."
                              onClick={() => moderate(p.id, 'APPROVED')}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Approve Profile
                            </ButtonLoader>
                          )}
                          {canRestore && (
                            <ButtonLoader
                              size="sm"
                              variant="secondary"
                              loading={busyId === p.id}
                              loadingText="Restoring..."
                              onClick={() => restoreProfile(p.id)}
                            >
                              <RotateCcw className="h-3.5 w-3.5" /> Restore Profile
                            </ButtonLoader>
                          )}
                          {canReject && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-red-700 border-red-200 hover:border-red-500"
                              disabled={busyId === p.id}
                              onClick={() => {
                                setReasonModal({ id: p.id, name: p.fullName, action: 'REJECTED' });
                                setReasonText('');
                              }}
                            >
                              <XCircle className="h-3.5 w-3.5" /> Reject Profile
                            </Button>
                          )}
                          {canSuspend && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busyId === p.id}
                              onClick={() => {
                                setReasonModal({ id: p.id, name: p.fullName, action: 'SUSPENDED' });
                                setReasonText('');
                              }}
                            >
                              <Ban className="h-3.5 w-3.5" /> Suspend Profile
                            </Button>
                          )}
                          {!isDeleted && (
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={busyId === p.id}
                              aria-label="Delete Profile"
                              onClick={() => setDeleteId(p.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete Profile
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Profile Photograph Gallery Strip */}
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                        <div className="lg:col-span-5">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-[#475569] mb-1.5">
                            Profile Photograph Gallery ({p.photos?.length || 0})
                          </div>
                          {p.photos?.length ? (
                            <div className="flex flex-wrap gap-2">
                              {p.photos.map((ph: any) => (
                                <Link key={ph.id} href={`/admin/matrimonial/${p.id}`} className="relative block">
                                  <MatrimonialPhotoImage
                                    src={ph.signedUrl}
                                    alt={p.fullName}
                                    fallbackText={p.fullName}
                                    containerClassName="h-20 w-16 rounded-lg border border-[#d6cfc0]"
                                    className="h-full w-full object-cover object-top"
                                  />
                                  <span
                                    className={`absolute bottom-0.5 left-0.5 right-0.5 rounded px-1 text-center text-[9px] font-bold ${
                                      ph.status === 'APPROVED'
                                        ? 'bg-[#28745B] text-white'
                                        : ph.status === 'REJECTED'
                                          ? 'bg-red-700 text-white'
                                          : 'bg-[#DDAA43] text-[#101F3B]'
                                    }`}
                                  >
                                    {ph.status}
                                  </span>
                                </Link>
                              ))}
                            </div>
                          ) : (
                            <p className="text-xs text-[#475569] italic">No photographs uploaded.</p>
                          )}
                        </div>

                        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#F7F5F0] p-3 rounded-lg">
                          <div>
                            <div className="font-bold text-[#101F3B] mb-0.5">About Candidate</div>
                            <p className="text-[#17243A] line-clamp-3">
                              {p.aboutSelf || 'No introduction provided.'}
                            </p>
                          </div>
                          <div>
                            <div className="font-bold text-[#101F3B] mb-0.5">Partner Expectations</div>
                            <p className="text-[#17243A] line-clamp-3">
                              {p.partnerExpectations || 'Not specified.'}
                            </p>
                          </div>
                        </div>
                      </div>

                      {p.moderationNote && (
                        <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-950">
                          <strong>Moderation Note / Reason:</strong> {p.moderationNote}
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>

              <Pagination
                page={data.meta.page}
                totalPages={data.meta.totalPages}
                onPageChange={(next) => setPage(next)}
              />
            </>
          )}
        </div>
      )}

      {view === 'INTERESTS' && (
        interestsLoading ? <Skeleton className="h-40" /> : !interests?.length ? (
          <EmptyState title="No matrimonial interests recorded yet" />
        ) : (
          <Card className="p-4 divide-y divide-[#efeae0]">
            {interests.map((it) => (
              <div key={it.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  <strong>{it.fromProfile?.fullName}</strong> ({it.fromProfile?.profileCode}) →{' '}
                  <strong>{it.toProfile?.fullName}</strong> ({it.toProfile?.profileCode})
                </span>
                <div className="flex items-center gap-2">
                  <Badge tone={it.status === 'ACCEPTED' ? 'green' : it.status === 'REJECTED' ? 'red' : 'gold'}>
                    {it.status}
                  </Badge>
                  <span className="text-[#475569]">{new Date(it.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
            ))}
          </Card>
        )
      )}

      {view === 'MATCHES' && (
        matchesLoading ? <Skeleton className="h-40" /> : !matches?.length ? (
          <EmptyState title="No mutual matches formed yet" />
        ) : (
          <Card className="p-4 divide-y divide-[#efeae0]">
            {matches.map((m) => (
              <div key={m.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  <strong>{m.profileA?.fullName}</strong> ({m.profileA?.profileCode}) ↔{' '}
                  <strong>{m.profileB?.fullName}</strong> ({m.profileB?.profileCode})
                </span>
                <div className="flex items-center gap-2">
                  <Badge tone={m.status === 'ACTIVE' ? 'green' : 'slate'}>{m.status}</Badge>
                  <span className="text-[#475569]">{m.conversation?._count?.messages ?? 0} message(s)</span>
                </div>
              </div>
            ))}
          </Card>
        )
      )}

      {(view === 'REPORTED_PROFILES' || view === 'CHAT_REPORTS') && (() => {
        const filteredReports = (reports || []).filter((r) =>
          view === 'CHAT_REPORTS' ? r.reportType === 'CHAT' : r.reportType !== 'CHAT',
        );
        if (reportsLoading) return <Skeleton className="h-40" />;
        if (filteredReports.length === 0) {
          return (
            <EmptyState
              title={
                view === 'CHAT_REPORTS'
                  ? 'No chat abuse reports submitted'
                  : 'No reported profiles or photographs'
              }
            />
          );
        }
        return (
          <div className="space-y-3">
            {filteredReports.map((r) => (
              <Card key={r.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3">
                  {r.reportedPhoto?.signedUrl && (
                    <img
                      src={r.reportedPhoto.signedUrl}
                      alt="Reported photo"
                      className="h-14 w-14 rounded-lg object-cover border border-red-300 shrink-0"
                    />
                  )}
                  <div>
                    <div className="font-bold text-[#101F3B] flex flex-wrap items-center gap-2">
                      <span>
                        Profile {r.profile?.profileCode} ({r.profile?.fullName}) — {r.reason}
                      </span>
                      <Badge tone={r.reportType === 'PHOTO' ? 'red' : r.reportType === 'CHAT' ? 'gold' : 'navy'}>
                        {r.reportType || 'PROFILE'}
                      </Badge>
                      {r.isFallbackAssigned && <Badge tone="gold">Fallback Assigned</Badge>}
                    </div>
                    <div className="text-[#475569] mt-0.5">
                      Reporter: {r.reporter?.fullName} • {r.details || 'No extra details'}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={r.status === 'RESOLVED' ? 'green' : r.status === 'DISMISSED' ? 'slate' : 'gold'}>
                    {r.status}
                  </Badge>
                  {r.profile?.id && (
                    <Link href={`/admin/matrimonial/${r.profile.id}`}>
                      <Button size="sm" variant="outline">View Profile</Button>
                    </Link>
                  )}
                  {r.status !== 'RESOLVED' && r.photoId && (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => resolveReport(r.id, 'RESOLVED', true)}
                    >
                      Remove Photo &amp; Resolve
                    </Button>
                  )}
                  {r.status !== 'RESOLVED' && (
                    <Button size="sm" variant="secondary" onClick={() => resolveReport(r.id, 'RESOLVED')}>
                      Resolve
                    </Button>
                  )}
                  {r.status !== 'DISMISSED' && (
                    <Button size="sm" variant="outline" onClick={() => resolveReport(r.id, 'DISMISSED')}>
                      Dismiss
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        );
      })()}

      {/* Mandatory Reason Modal for Reject / Suspend */}
      {reasonModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setReasonModal(null)}
        >
          <Card className="w-full max-w-md p-5 space-y-3" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#efeae0] pb-2">
              <h3 className="text-base font-bold text-[#101F3B]">
                {reasonModal.action === 'REJECTED' ? 'Reject Matrimonial Profile' : 'Suspend Matrimonial Profile'}
              </h3>
              <button type="button" onClick={() => setReasonModal(null)} className="p-1 rounded-lg bg-[#F7F5F0]">
                <X className="h-4 w-4 text-[#101F3B]" />
              </button>
            </div>
            <p className="text-xs text-[#475569]">
              Specify an administrative reason for <strong>{reasonModal.name}</strong>. This is logged in audit history and shared with the member.
            </p>
            <Textarea
              rows={3}
              placeholder={
                reasonModal.action === 'REJECTED'
                  ? 'Enter mandatory rejection reason...'
                  : 'Enter mandatory suspension reason...'
              }
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setReasonModal(null)}>Cancel</Button>
              <Button
                size="sm"
                variant="danger"
                disabled={!reasonText.trim() || busyId === reasonModal.id}
                onClick={() => moderate(reasonModal.id, reasonModal.action, reasonText.trim())}
              >
                {reasonModal.action === 'REJECTED' ? 'Confirm Reject' : 'Confirm Suspend'}
              </Button>
            </div>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete Matrimonial Profile?"
        description="This immediately removes the profile and its photographs from public directory and matching, removes stored image files, and preserves compliance audit logs."
        confirmLabel="Yes, Delete Profile"
        onCancel={() => setDeleteId(null)}
        onConfirm={confirmDeleteProfile}
      />
    </div>
  );
}
