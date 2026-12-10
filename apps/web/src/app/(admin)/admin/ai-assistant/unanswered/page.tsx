'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import { AiKnowledgeCategory, PERMISSIONS } from '@babar/shared-types';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { Badge, Button, Card, Input, Skeleton, Textarea } from '@/components/ui/primitives';

interface UnansweredItem {
  id: string;
  questionText: string;
  language: string;
  pagePath: string | null;
  reason: string;
  userName: string | null;
  userEmail: string | null;
  userPhone: string | null;
  status: string;
  occurrenceCount: number;
  updatedAt: string;
}

export default function AdminAiUnansweredPage() {
  const { user, toast } = useApp();
  const qc = useQueryClient();
  const canManage = hasAnyPermission(user, [
    PERMISSIONS.AI_ASSISTANT_MANAGE,
    PERMISSIONS.PLATFORM_MANAGE,
  ]);

  const [statusFilter, setStatusFilter] = useState('OPEN');
  const [resolvingItem, setResolvingItem] = useState<UnansweredItem | null>(null);
  const [answerEn, setAnswerEn] = useState('');
  const [answerGu, setAnswerGu] = useState('');
  const [answerHi, setAnswerHi] = useState('');
  const [category, setCategory] = useState<AiKnowledgeCategory>('GENERAL');
  const [sourceUrl, setSourceUrl] = useState('/contact');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-ai-unanswered', statusFilter],
    queryFn: () =>
      apiFetch<{ items: UnansweredItem[] }>(
        `/ai-assistant/admin/unanswered?status=${encodeURIComponent(statusFilter)}`,
      ),
    enabled: canManage,
  });

  const resolveMutation = useMutation({
    mutationFn: () => {
      if (!resolvingItem) throw new Error('No item selected');
      return apiFetch(`/ai-assistant/admin/unanswered/${resolvingItem.id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({
          category,
          questionEn: resolvingItem.questionText,
          answerEn,
          answerGu,
          answerHi,
          sourceUrl,
          publishImmediately: true,
        }),
      });
    },
    onSuccess: async () => {
      toast('Resolved into published Knowledge Base entry!', 'success');
      setResolvingItem(null);
      setAnswerEn('');
      setAnswerGu('');
      setAnswerHi('');
      await qc.invalidateQueries({ queryKey: ['admin-ai-unanswered'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Failed to resolve', 'error'),
  });

  const dismissMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/ai-assistant/admin/unanswered/${id}/dismiss`, { method: 'POST' }),
    onSuccess: async () => {
      toast('Item dismissed.', 'info');
      await qc.invalidateQueries({ queryKey: ['admin-ai-unanswered'] });
    },
  });

  if (!canManage) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm font-semibold text-rose-700">Unauthorized</p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3.5">
        <p className="text-sm text-slate-600">
          Review missing answers, user-flagged inaccuracies, and support escalations, and convert them into verified KB entries.
        </p>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium"
        >
          <option value="OPEN">Open Review Items</option>
          <option value="RESOLVED">Resolved to KB</option>
          <option value="DISMISSED">Dismissed</option>
          <option value="ALL">All Items</option>
        </select>
      </div>

      {resolvingItem && (
        <Card className="space-y-3 border-gold-400 p-5">
          <h2 className="text-base font-bold text-navy-900">
            Convert to Published FAQ: &ldquo;{resolvingItem.questionText}&rdquo;
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as AiKnowledgeCategory)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="GENERAL">GENERAL</option>
              <option value="ABOUT">ABOUT</option>
              <option value="MEMBERSHIP">MEMBERSHIP</option>
              <option value="MATRIMONIAL">MATRIMONIAL</option>
              <option value="JOBS">JOBS</option>
              <option value="EVENTS">EVENTS</option>
              <option value="SCHOLARSHIPS">SCHOLARSHIPS</option>
              <option value="WELFARE">WELFARE</option>
              <option value="CITIES_ADMIN">CITIES_ADMIN</option>
            </select>
            <Input
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="/contact"
            />
          </div>
          <Textarea
            rows={3}
            value={answerEn}
            onChange={(e) => setAnswerEn(e.target.value)}
            placeholder="Official verified English answer *"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Textarea
              rows={2}
              value={answerGu}
              onChange={(e) => setAnswerGu(e.target.value)}
              placeholder="Gujarati answer (optional)"
            />
            <Textarea
              rows={2}
              value={answerHi}
              onChange={(e) => setAnswerHi(e.target.value)}
              placeholder="Hindi answer (optional)"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setResolvingItem(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!answerEn.trim() || resolveMutation.isPending}
              onClick={() => resolveMutation.mutate()}
            >
              {resolveMutation.isPending ? 'Publishing...' : 'Approve & Publish to KB'}
            </Button>
          </div>
        </Card>
      )}

      <Card className="p-5">
        {isLoading ? (
          <Skeleton className="h-44 w-full rounded-xl" />
        ) : !data?.items?.length ? (
          <p className="py-8 text-center text-sm text-slate-500">
            No items in this review queue.
          </p>
        ) : (
          <div className="space-y-3">
            {data.items.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      tone={
                        item.reason === 'FLAGGED_INCORRECT' || item.reason === 'SUPPORT_ESCALATION'
                          ? 'red'
                          : 'gold'
                      }
                    >
                      {item.reason}
                    </Badge>
                    <Badge tone="navy">{item.language.toUpperCase()}</Badge>
                    <span className="text-xs font-semibold text-slate-500">
                      Asked {item.occurrenceCount}x
                    </span>
                    {item.pagePath && (
                      <span className="text-xs text-slate-500">Page: {item.pagePath}</span>
                    )}
                  </div>
                  <p className="font-semibold text-navy-900">{item.questionText}</p>
                  {item.userEmail && (
                    <p className="text-xs text-slate-600">
                      Support contact: {item.userName} ({item.userEmail}
                      {item.userPhone ? `, ${item.userPhone}` : ''})
                    </p>
                  )}
                </div>

                {item.status === 'OPEN' && (
                  <div className="flex shrink-0 gap-2">
                    <Button
                      variant="primary"
                      onClick={() => {
                        setResolvingItem(item);
                        setSourceUrl(item.pagePath || '/contact');
                      }}
                      className="gap-1 text-xs"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Resolve to KB
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => dismissMutation.mutate(item.id)}
                      className="gap-1 text-xs"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Dismiss
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
