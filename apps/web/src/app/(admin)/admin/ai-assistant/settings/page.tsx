'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save, Settings } from 'lucide-react';
import {
  AiAssistantSettings,
  AiLanguageCode,
  PERMISSIONS,
} from '@babar/shared-types';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { Badge, Button, Card, Input, Skeleton, Textarea } from '@/components/ui/primitives';

export default function AdminAiSettingsPage() {
  const { user, toast } = useApp();
  const qc = useQueryClient();
  const canManage = hasAnyPermission(user, [
    PERMISSIONS.AI_ASSISTANT_MANAGE,
    PERMISSIONS.PLATFORM_MANAGE,
  ]);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-ai-settings'],
    queryFn: () => apiFetch<AiAssistantSettings>('/ai-assistant/admin/settings'),
    enabled: canManage,
  });

  const [form, setForm] = useState<AiAssistantSettings | null>(null);

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<AiAssistantSettings>('/ai-assistant/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(form),
      }),
    onSuccess: async (updated) => {
      setForm(updated);
      toast('AI Assistant settings updated successfully.', 'success');
      await qc.invalidateQueries({ queryKey: ['admin-ai-settings'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Save failed', 'error'),
  });

  if (!canManage) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm font-semibold text-rose-700">Unauthorized</p>
      </Card>
    );
  }

  if (isLoading || !form) {
    return <Skeleton className="h-96 w-full rounded-xl" />;
  }

  function toggleLang(code: AiLanguageCode) {
    if (!form) return;
    const exists = form.enabledLanguages.includes(code);
    const next = exists
      ? form.enabledLanguages.filter((l) => l !== code)
      : [...form.enabledLanguages, code];
    setForm({ ...form, enabledLanguages: next.length > 0 ? next : ['en'] });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3.5">
        <p className="text-sm text-slate-600">
          Configure availability, EN/GU/HI languages, welcome greetings, rate limits, retention policy, and support escalation contacts.
        </p>

        <Button
          variant="primary"
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending}
          className="gap-1.5"
        >
          <Save className="h-4 w-4" />
          {saveMutation.isPending ? 'Saving...' : 'Save Settings'}
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4 p-5">
          <h2 className="text-base font-bold text-navy-900">Core Controls &amp; Guardrails</h2>

          <label className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm font-medium">
            <span>Enable Public AI Community Assistant</span>
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
            />
          </label>

          <label className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm font-medium">
            <span>Enable Voice Input Button</span>
            <input
              type="checkbox"
              checked={form.voiceInputEnabled}
              onChange={(e) => setForm({ ...form, voiceInputEnabled: e.target.checked })}
            />
          </label>

          <label className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm font-medium">
            <span>Persist Conversation History</span>
            <input
              type="checkbox"
              checked={form.conversationHistoryEnabled}
              onChange={(e) =>
                setForm({ ...form, conversationHistoryEnabled: e.target.checked })
              }
            />
          </label>

          <label className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm font-medium">
            <span>Use Configured Server AI Model (Falls back to Local RAG automatically)</span>
            <input
              type="checkbox"
              checked={form.useExternalAiWhenConfigured}
              onChange={(e) =>
                setForm({ ...form, useExternalAiWhenConfigured: e.target.checked })
              }
            />
          </label>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Enabled Languages
            </p>
            <div className="flex flex-wrap gap-2">
              {(['en', 'gu', 'hi'] as AiLanguageCode[]).map((code) => {
                const active = form.enabledLanguages.includes(code);
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => toggleLang(code)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      active
                        ? 'border-navy-900 bg-navy-900 text-gold-400'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {code === 'en' ? 'English' : code === 'gu' ? 'Gujarati (ગુજરાતી)' : 'Hindi (हिन्दी)'}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Rate Limit (msgs / min)
              </label>
              <Input
                type="number"
                min={5}
                max={120}
                value={form.rateLimitPerMinute}
                onChange={(e) =>
                  setForm({ ...form, rateLimitPerMinute: Number(e.target.value) || 20 })
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Log Retention (days)
              </label>
              <Input
                type="number"
                min={1}
                max={365}
                value={form.retentionDays}
                onChange={(e) => setForm({ ...form, retentionDays: Number(e.target.value) || 30 })}
              />
            </div>
          </div>
        </Card>

        <Card className="space-y-4 p-5">
          <h2 className="text-base font-bold text-navy-900">
            Welcome Messages &amp; Support Escalation
          </h2>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Welcome Message (English)
            </label>
            <Textarea
              rows={2}
              value={form.welcomeMessages.en}
              onChange={(e) =>
                setForm({
                  ...form,
                  welcomeMessages: { ...form.welcomeMessages, en: e.target.value },
                })
              }
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Welcome Message (Gujarati)
            </label>
            <Textarea
              rows={2}
              value={form.welcomeMessages.gu}
              onChange={(e) =>
                setForm({
                  ...form,
                  welcomeMessages: { ...form.welcomeMessages, gu: e.target.value },
                })
              }
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Welcome Message (Hindi)
            </label>
            <Textarea
              rows={2}
              value={form.welcomeMessages.hi}
              onChange={(e) =>
                setForm({
                  ...form,
                  welcomeMessages: { ...form.welcomeMessages, hi: e.target.value },
                })
              }
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Support Email
              </label>
              <Input
                value={form.supportEmail}
                onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Support Phone
              </label>
              <Input
                value={form.supportPhone}
                onChange={(e) => setForm({ ...form, supportPhone: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Support Hours</label>
            <Input
              value={form.supportHours}
              onChange={(e) => setForm({ ...form, supportHours: e.target.value })}
            />
          </div>
          <div className="flex items-center gap-2 pt-1 text-xs text-slate-500">
            <Badge tone="green">No API Keys Stored in Frontend or DB Settings</Badge>
          </div>
        </Card>
      </div>
    </div>
  );
}
