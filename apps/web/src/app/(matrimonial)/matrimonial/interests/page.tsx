'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  CheckCircle2,
  Download,
  Flag,
  Heart,
  HeartHandshake,
  Lock,
  MessageCircle,
  Phone,
  Send,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { API_BASE, apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { MatrimonialPhotoImage } from '@/components/matrimonial/MatrimonialPhotoImage';
import { Badge, Button, Card, EmptyState, Input, Skeleton } from '@/components/ui/primitives';

type InterestTab = 'matches' | 'received' | 'sent' | 'accepted' | 'rejected';

export default function MatrimonialInterestsPage() {
  const { locale, toast, dict, user } = useApp();
  const qc = useQueryClient();
  const [tab, setTab] = useState<InterestTab>('received');
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [msgText, setMsgText] = useState('');

  const { data: myProfiles, isLoading } = useQuery({
    queryKey: ['matrimonial-mine'],
    queryFn: () => apiFetch<Array<any>>('/matrimonial/me'),
  });

  const { data: matches, isLoading: matchesLoading } = useQuery({
    queryKey: ['matrimonial-matches'],
    queryFn: () => apiFetch<Array<any>>('/matrimonial/matches'),
  });

  const { data: convData, isLoading: convLoading } = useQuery({
    queryKey: ['matrimonial-chat', activeConvId],
    queryFn: () => apiFetch<any>(`/matrimonial/conversations/${activeConvId}/messages`),
    enabled: Boolean(activeConvId),
    refetchInterval: activeConvId ? 8000 : false,
  });

  async function handleRespondInterest(interestId: string, status: 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN') {
    try {
      const res = await apiFetch<any>(`/matrimonial/interests/${interestId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast(
        status === 'ACCEPTED'
          ? 'Mutual match created! Private chat is now unlocked.'
          : `Interest ${status.toLowerCase()}.`,
        'success',
      );
      qc.invalidateQueries({ queryKey: ['matrimonial-mine'] });
      qc.invalidateQueries({ queryKey: ['matrimonial-matches'] });
      if (res?.matchId) setTab('matches');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Action failed', 'error');
    }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!activeConvId || !msgText.trim()) return;
    try {
      await apiFetch(`/matrimonial/conversations/${activeConvId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: msgText.trim() }),
      });
      setMsgText('');
      qc.invalidateQueries({ queryKey: ['matrimonial-chat', activeConvId] });
      qc.invalidateQueries({ queryKey: ['matrimonial-matches'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not send message', 'error');
    }
  }

  async function handleToggleBlock(convId: string, block: boolean) {
    try {
      await apiFetch(`/matrimonial/conversations/${convId}/block`, {
        method: 'PATCH',
        body: JSON.stringify({ block }),
      });
      toast(block ? 'Conversation blocked.' : 'Conversation unblocked.', 'info');
      qc.invalidateQueries({ queryKey: ['matrimonial-chat', convId] });
      qc.invalidateQueries({ queryKey: ['matrimonial-matches'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Action failed', 'error');
    }
  }

  async function handleReportProfile(profileId: string) {
    const reason = window.prompt('Reason for reporting this match:');
    if (!reason) return;
    try {
      await apiFetch(`/matrimonial/profiles/${profileId}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      toast('Report sent to Matrimonial Committee.', 'info');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed', 'error');
    }
  }

  if (isLoading || matchesLoading) return <Skeleton className="h-48" />;

  const received = myProfiles?.flatMap((p) =>
    (p.receivedInterests || []).map((ri: any) => ({ ...ri, direction: 'RECEIVED', counterpart: ri.fromProfile, forProfile: p })),
  ) || [];
  const sent = myProfiles?.flatMap((p) =>
    (p.sentInterests || []).map((si: any) => ({ ...si, direction: 'SENT', counterpart: si.toProfile, fromProfile: p })),
  ) || [];

  const accepted = [...received, ...sent].filter((i) => i.status === 'ACCEPTED');
  const rejected = [...received, ...sent].filter((i) => i.status === 'REJECTED' || i.status === 'WITHDRAWN');

  const tabs: Array<{ key: InterestTab; label: string; count: number; icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'received', label: dict.matrimonialShell.receivedInterests, count: received.length, icon: HeartHandshake },
    { key: 'sent', label: dict.matrimonialShell.sentInterests, count: sent.length, icon: Send },
    { key: 'accepted', label: dict.matrimonialShell.acceptedInterests, count: accepted.length, icon: CheckCircle2 },
    { key: 'rejected', label: dict.matrimonialShell.rejectedInterests, count: rejected.length, icon: XCircle },
    { key: 'matches', label: 'Mutual Matches & Chat', count: matches?.length || 0, icon: MessageCircle },
  ];

  const activeItems =
    tab === 'received'
      ? received
      : tab === 'sent'
        ? sent
        : tab === 'accepted'
          ? accepted
          : rejected;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#101D35]">{dict.matrimonialShell.interests} &amp; Mutual Chat</h2>
        <p className="text-xs text-[#475569]">
          Manage proposals, track sent interests, view mutual matches, and chat securely only after mutual acceptance
        </p>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const isActive = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                isActive
                  ? 'bg-[#101D35] text-[#D6A84B]'
                  : 'bg-white border border-[#e5dfd0] text-[#17243A] hover:bg-[#efeae0]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${isActive ? 'bg-[#D6A84B] text-[#101D35]' : 'bg-[#F7F6F2] text-[#475569]'}`}>
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {tab === 'matches' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-3">
            {!matches?.length ? (
              <EmptyState title="No mutual matches yet. Chat becomes available once an interest is accepted." />
            ) : (
              matches.map((m) => (
                <Card
                  key={m.id}
                  className={`p-4 cursor-pointer transition-colors ${
                    activeConvId === m.conversationId ? 'border-2 border-[#D6A84B]' : 'hover:border-[#101D35]'
                  }`}
                  onClick={() => setActiveConvId(m.conversationId)}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <MatrimonialPhotoImage
                        src={m.counterpart.primaryPhotoUrl}
                        alt={m.counterpart.fullName}
                        fallbackText={m.counterpart.fullName}
                        containerClassName="h-11 w-11 rounded-xl shrink-0"
                        className="h-full w-full object-cover object-top"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-[#101D35] truncate">{m.counterpart.fullName}</div>
                        <div className="text-[11px] text-[#475569] truncate">
                          {m.counterpart.profileCode} • {m.counterpart.city}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <Badge tone="green">MATCHED</Badge>
                      {m.unreadCount > 0 && (
                        <span className="rounded-full bg-[#D6A84B] text-[#101D35] px-2 py-0.5 text-[10px] font-bold">
                          {m.unreadCount} new
                        </span>
                      )}
                    </div>
                  </div>
                  {m.lastMessage && (
                    <p className="mt-2 text-xs text-[#475569] truncate">
                      {m.lastMessage.body}
                    </p>
                  )}
                </Card>
              ))
            )}
          </div>

          <div className="lg:col-span-7">
            {!activeConvId ? (
              <Card className="p-8 text-center text-xs text-[#475569]">
                <Heart className="h-7 w-7 text-[#D6A84B] mx-auto mb-2" />
                Select a mutual match on the left to open your private family-respectful conversation.
              </Card>
            ) : (
              <Card className="flex flex-col h-[500px] overflow-hidden">
                <div className="px-4 py-3 bg-[#101D35] text-white flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold flex items-center gap-1.5">
                      <ShieldCheck className="h-4 w-4 text-[#D6A84B]" />
                      <span>{convData?.counterpart?.fullName || 'Loading...'}</span>
                    </div>
                    <div className="text-[11px] text-slate-300">
                      {convData?.counterpart?.profileCode} • {convData?.counterpart?.city}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {convData?.conversation && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="bg-white/10 text-white border-white/20 text-xs"
                        onClick={() => handleToggleBlock(activeConvId, !convData.conversation.isBlocked)}
                      >
                        <Ban className="h-3.5 w-3.5" /> {convData.conversation.isBlocked ? 'Unblock' : 'Block'}
                      </Button>
                    )}
                    {convData?.counterpart?.id && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-red-300 hover:bg-white/10"
                        onClick={() => handleReportProfile(convData.counterpart.id)}
                        aria-label="Report"
                      >
                        <Flag className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    <button type="button" onClick={() => setActiveConvId(null)} className="p-1 text-slate-300 hover:text-white">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 p-4 overflow-y-auto space-y-2.5 bg-[#F7F6F2]">
                  {convLoading ? (
                    <Skeleton className="h-40" />
                  ) : !convData?.messages?.length ? (
                    <div className="text-center text-xs text-[#475569] pt-10">
                      Mutual interest accepted! Start with a respectful greeting.
                    </div>
                  ) : (
                    convData.messages.map((m: any) => {
                      const isMine = m.senderMemberId === user?.memberId;
                      return (
                        <div key={m.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                          <div
                            className={`max-w-[78%] rounded-xl px-3.5 py-2 text-xs shadow-xs ${
                              isMine
                                ? 'bg-[#101D35] text-white'
                                : 'bg-white border border-[#e5dfd0] text-[#17243A]'
                            }`}
                          >
                            <p className="whitespace-pre-wrap">{m.body}</p>
                            <div className={`mt-1 text-[10px] ${isMine ? 'text-slate-300' : 'text-[#475569]'}`}>
                              {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              {isMine && ` • ${m.readAt ? 'Read' : 'Sent'}`}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {convData?.conversation?.isBlocked ? (
                  <div className="p-3 bg-red-50 text-center text-xs font-semibold text-red-800 border-t border-red-200">
                    Messaging is disabled because this conversation is blocked.
                  </div>
                ) : (
                  <form onSubmit={handleSendMessage} className="p-3 bg-white border-t border-[#e5dfd0] flex gap-2">
                    <Input
                      placeholder="Write a respectful message..."
                      value={msgText}
                      onChange={(e) => setMsgText(e.target.value)}
                    />
                    <Button type="submit" size="sm">
                      <Send className="h-3.5 w-3.5" /> Send
                    </Button>
                  </form>
                )}
              </Card>
            )}
          </div>
        </div>
      ) : activeItems.length === 0 ? (
        <EmptyState title={`No items in ${tabs.find((x) => x.key === tab)?.label}`} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {activeItems.map((item: any) => {
            const matchedRow = matches?.find((m) => m.counterpart.id === item.counterpart?.id);
            return (
              <Card key={item.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-[#101D35]">{item.counterpart?.fullName}</h3>
                      <span className="font-mono text-xs text-[#475569]">({item.counterpart?.profileCode})</span>
                    </div>
                    <p className="text-xs text-[#475569] mt-0.5">
                      {item.counterpart?.education ? `${item.counterpart.education} • ` : ''}
                      {item.counterpart?.occupation ? `${item.counterpart.occupation} • ` : ''}
                      {item.counterpart?.city}
                    </p>
                  </div>
                  <Badge
                    tone={
                      item.status === 'ACCEPTED'
                        ? 'green'
                        : item.status === 'REJECTED' || item.status === 'WITHDRAWN'
                          ? 'red'
                          : 'gold'
                    }
                  >
                    {item.status}
                  </Badge>
                </div>

                {item.message && (
                  <div className="rounded-lg bg-[#F7F6F2] p-2.5 text-xs text-[#17243A] italic">
                    &ldquo;{item.message}&rdquo;
                  </div>
                )}

                {item.status === 'ACCEPTED' && (
                  item.contactDetails ? (
                    <div className="rounded-xl bg-[#28745B]/10 border border-[#28745B]/30 p-3 text-xs space-y-1">
                      <div className="font-bold text-[#28745B] flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5" /> Mutual Match Contact Details
                      </div>
                      <div className="text-[#101D35]">
                        Mobile: <strong>{item.contactDetails.mobileNumber || '-'}</strong> • Email:{' '}
                        <strong>{item.contactDetails.email || '-'}</strong>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg bg-slate-100 p-2.5 text-[11px] text-[#475569] flex items-center gap-1.5">
                      <Lock className="h-3.5 w-3.5" /> Member opted to keep direct phone/email hidden.
                    </div>
                  )
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#efeae0]">
                  <div className="flex gap-2">
                    <a
                      href={`${API_BASE}/matrimonial/profiles/${item.counterpart?.id}/biodata-pdf?locale=${locale}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Button size="sm" variant="outline">
                        <Download className="h-3.5 w-3.5" /> Biodata PDF
                      </Button>
                    </a>
                    {item.status === 'ACCEPTED' && matchedRow?.conversationId && (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          setActiveConvId(matchedRow.conversationId);
                          setTab('matches');
                        }}
                      >
                        <MessageCircle className="h-3.5 w-3.5" /> Open Chat
                      </Button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {item.direction === 'RECEIVED' && item.status === 'PENDING' && (
                      <>
                        <Button size="sm" variant="secondary" onClick={() => handleRespondInterest(item.id, 'ACCEPTED')}>
                          Accept
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => handleRespondInterest(item.id, 'REJECTED')}>
                          Decline
                        </Button>
                      </>
                    )}
                    {item.direction === 'SENT' && item.status === 'PENDING' && (
                      <Button size="sm" variant="danger" onClick={() => handleRespondInterest(item.id, 'WITHDRAWN')}>
                        Withdraw Request
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
