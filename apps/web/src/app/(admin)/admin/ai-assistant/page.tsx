'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bot,
  Coins,
  Eye,
  FileText,
  HelpCircle,
  MessageSquare,
  Settings,
  ShieldAlert,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { AiAnalyticsSummary, PERMISSIONS } from '@babar/shared-types';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { Badge, Button, Card, Skeleton } from '@/components/ui/primitives';

interface ConversationPreview {
  id: string;
  preferredLanguage: string;
  lastPagePath: string | null;
  messageCount: number;
  updatedAt: string;
  messages: Array<{
    id: string;
    role: string;
    language: string;
    content: string;
    feedback: string | null;
    isUnavailable: boolean;
    createdAt: string;
  }>;
}

export default function AdminAiAssistantDashboardPage() {
  const { user } = useApp();
  const [loadTranscripts, setLoadTranscripts] = useState(false);

  const canManage = hasAnyPermission(user, [
    PERMISSIONS.AI_ASSISTANT_MANAGE,
    PERMISSIONS.PLATFORM_MANAGE,
  ]);

  const { data: analytics, isLoading } = useQuery({
    queryKey: ['admin-ai-analytics'],
    queryFn: () => apiFetch<AiAnalyticsSummary>('/ai-assistant/admin/analytics'),
    enabled: canManage,
  });

  const { data: conversations, isFetching: transcriptsLoading } = useQuery({
    queryKey: ['admin-ai-conversations'],
    queryFn: () =>
      apiFetch<{ items: ConversationPreview[] }>('/ai-assistant/admin/conversations'),
    enabled: canManage && loadTranscripts,
  });

  if (!canManage) {
    return (
      <Card className="p-8 text-center">
        <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-rose-600" />
        <h2 className="text-lg font-bold text-navy-900">Access Restricted</h2>
        <p className="mt-1 text-sm text-slate-600">
          You need AI Assistant Management permissions to view analytics and logs.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3.5">
        <p className="text-sm text-slate-600">
          Monitor multilingual queries, satisfaction ratings, unanswered gaps, token usage, and security blocks.
        </p>

        <div className="flex flex-wrap gap-2">
          <Link href="/admin/ai-assistant/knowledge">
            <Button variant="secondary" className="gap-1.5">
              <FileText className="h-4 w-4" /> Knowledge Base
            </Button>
          </Link>
          <Link href="/admin/ai-assistant/unanswered">
            <Button variant="secondary" className="gap-1.5">
              <HelpCircle className="h-4 w-4" /> Unanswered Queue
            </Button>
          </Link>
          <Link href="/admin/ai-assistant/settings">
            <Button variant="primary" className="gap-1.5">
              <Settings className="h-4 w-4" /> Settings
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      {isLoading || !analytics ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>Conversations</span>
                <MessageSquare className="h-4 w-4 text-navy-700" />
              </div>
              <p className="mt-2 text-2xl font-bold text-navy-900">
                {analytics.totalConversations}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {analytics.totalQuestions} total questions asked
              </p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>Languages (EN / GU / HI)</span>
                <Bot className="h-4 w-4 text-gold-600" />
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <Badge tone="navy">EN: {analytics.languageBreakdown.en}</Badge>
                <Badge tone="gold">GU: {analytics.languageBreakdown.gu}</Badge>
                <Badge tone="green">HI: {analytics.languageBreakdown.hi}</Badge>
              </div>
              <p className="mt-2 text-xs text-slate-600">Auto-detected + manual switch queries</p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>Feedback Quality</span>
                <ThumbsUp className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="mt-2 flex items-center gap-3 text-sm font-bold">
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <ThumbsUp className="h-3.5 w-3.5" /> {analytics.feedbackSummary.helpful}
                </span>
                <span className="inline-flex items-center gap-1 text-amber-700">
                  <ThumbsDown className="h-3.5 w-3.5" /> {analytics.feedbackSummary.notHelpful}
                </span>
                <span className="inline-flex items-center gap-1 text-rose-700">
                  <AlertTriangle className="h-3.5 w-3.5" /> {analytics.flaggedIncorrectCount}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                {analytics.unansweredCount} open items in review queue
              </p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>AI Usage &amp; Security</span>
                <Coins className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-navy-900">
                ${analytics.tokenUsage.estimatedCostUsd.toFixed(4)}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {analytics.tokenUsage.promptTokens + analytics.tokenUsage.completionTokens} tokens •{' '}
                {analytics.securityEventsCount} security blocks
              </p>
            </Card>
          </div>

          {/* Two Columns: Top Questions & Security Events */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-5">
              <h2 className="mb-3 text-base font-bold text-navy-900">
                Top Frequently Asked Questions (PII-Redacted)
              </h2>
              {analytics.topQuestions.length === 0 ? (
                <p className="text-sm text-slate-500">No questions logged yet.</p>
              ) : (
                <div className="space-y-2">
                  {analytics.topQuestions.map((item, idx) => (
                    <div
                      key={`${item.question}-${idx}`}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2 text-sm"
                    >
                      <span className="line-clamp-1 font-medium text-slate-800">
                        {item.question}
                      </span>
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge tone="navy">{item.language.toUpperCase()}</Badge>
                        <Badge tone="gold">{item.count}x</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5">
              <h2 className="mb-3 text-base font-bold text-navy-900">
                Recent Security &amp; Rate-Limit Events
              </h2>
              {analytics.recentSecurityEvents.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No prompt injection, cross-user probes, or rate-limit violations recorded.
                </p>
              ) : (
                <div className="space-y-2">
                  {analytics.recentSecurityEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-rose-100 bg-rose-50/50 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-bold text-rose-900">{ev.eventType}</span>
                        <span className="ml-2 text-slate-500">
                          {new Date(ev.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <Badge tone={ev.severity === 'HIGH' || ev.severity === 'CRITICAL' ? 'red' : 'gold'}>
                        {ev.severity}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}

      {/* Audited Conversation Transcript Viewer */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-navy-900">
              Redacted Conversation Logs (Audited Access)
            </h2>
            <p className="text-xs text-slate-600">
              Viewing transcripts automatically writes an admin audit log entry and displays PII-redacted text only.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => setLoadTranscripts(true)}
            disabled={transcriptsLoading}
            className="gap-1.5"
          >
            <Eye className="h-4 w-4" />
            {loadTranscripts ? 'Refresh Transcripts' : 'Load Audited Transcripts'}
          </Button>
        </div>

        {loadTranscripts && conversations && (
          <div className="mt-4 space-y-3">
            {conversations.items.length === 0 ? (
              <p className="text-sm text-slate-500">No active non-expired conversations found.</p>
            ) : (
              conversations.items.map((conv) => (
                <div
                  key={conv.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-1.5">
                    <span className="font-semibold text-navy-900">
                      Session ({conv.preferredLanguage.toUpperCase()}) • Page:{' '}
                      {conv.lastPagePath || '/'}
                    </span>
                    <span className="text-slate-500">
                      {conv.messageCount} msgs • {new Date(conv.updatedAt).toLocaleString()}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {conv.messages.map((m) => (
                      <div key={m.id} className="flex gap-2">
                        <span
                          className={`shrink-0 font-bold ${
                            m.role === 'USER' ? 'text-navy-800' : 'text-amber-700'
                          }`}
                        >
                          [{m.role}]
                        </span>
                        <span className="text-slate-700">{m.content}</span>
                        {m.feedback && <Badge tone="navy">{m.feedback}</Badge>}
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
