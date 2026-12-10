'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  FileUp,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AiKnowledgeCategory,
  AiKnowledgeSourceType,
  AiLanguageCode,
  PERMISSIONS,
} from '@babar/shared-types';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { Badge, Button, Card, Input, Skeleton, Textarea } from '@/components/ui/primitives';

interface KbEntryRecord {
  id: string;
  slug: string;
  sourceType: AiKnowledgeSourceType;
  category: AiKnowledgeCategory;
  questionEn: string;
  questionGu: string | null;
  questionHi: string | null;
  answerEn: string;
  answerGu: string | null;
  answerHi: string | null;
  keywords: string | null;
  sourceUrl: string | null;
  sourceTitle: string | null;
  documentFileName: string | null;
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'PUBLISHED' | 'ARCHIVED';
  priority: number;
  hitCount: number;
  updatedAt: string;
}

const CATEGORIES: AiKnowledgeCategory[] = [
  'ABOUT',
  'MEMBERSHIP',
  'MATRIMONIAL',
  'JOBS',
  'EVENTS',
  'SCHOLARSHIPS',
  'WELFARE',
  'GALLERY',
  'CITIES_ADMIN',
  'DONATIONS',
  'LEGAL_SUPPORT',
  'GENERAL',
];

export default function AdminAiKnowledgeBasePage() {
  const { user, toast } = useApp();
  const qc = useQueryClient();
  const canManage = hasAnyPermission(user, [
    PERMISSIONS.AI_ASSISTANT_MANAGE,
    PERMISSIONS.PLATFORM_MANAGE,
  ]);

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [searchText, setSearchText] = useState('');

  // Create Entry Form State
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [sourceType, setSourceType] = useState<AiKnowledgeSourceType>('FAQ');
  const [category, setCategory] = useState<AiKnowledgeCategory>('GENERAL');
  const [questionEn, setQuestionEn] = useState('');
  const [questionGu, setQuestionGu] = useState('');
  const [questionHi, setQuestionHi] = useState('');
  const [answerEn, setAnswerEn] = useState('');
  const [answerGu, setAnswerGu] = useState('');
  const [answerHi, setAnswerHi] = useState('');
  const [keywords, setKeywords] = useState('');
  const [sourceUrl, setSourceUrl] = useState('/about');
  const [sourceTitle, setSourceTitle] = useState('');
  const [publishStatus, setPublishStatus] = useState<'DRAFT' | 'PUBLISHED'>('PUBLISHED');

  // PDF Upload State
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfTitleEn, setPdfTitleEn] = useState('');
  const [pdfCategory, setPdfCategory] = useState<AiKnowledgeCategory>('GENERAL');
  const [pdfPublishNow, setPdfPublishNow] = useState(true);

  // Preview State
  const [previewQuery, setPreviewQuery] = useState('');
  const [previewLang, setPreviewLang] = useState<AiLanguageCode>('en');
  const [previewResult, setPreviewResult] = useState<{
    answer: string;
    providerUsed: string;
    isUnavailable: boolean;
    sources: Array<{ title: string; url: string }>;
  } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-ai-kb', statusFilter, categoryFilter, searchText],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      if (categoryFilter !== 'ALL') qs.set('category', categoryFilter);
      if (searchText.trim()) qs.set('search', searchText.trim());
      return apiFetch<{ items: KbEntryRecord[] }>(`/ai-assistant/admin/knowledge?${qs.toString()}`);
    },
    enabled: canManage,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/ai-assistant/admin/knowledge', {
        method: 'POST',
        body: JSON.stringify({
          sourceType,
          category,
          questionEn,
          questionGu,
          questionHi,
          answerEn,
          answerGu,
          answerHi,
          keywords,
          sourceUrl,
          sourceTitle: sourceTitle || questionEn,
          status: publishStatus,
        }),
      }),
    onSuccess: async () => {
      toast('Knowledge entry saved and search index refreshed.', 'success');
      setShowCreateForm(false);
      setQuestionEn('');
      setQuestionGu('');
      setQuestionHi('');
      setAnswerEn('');
      setAnswerGu('');
      setAnswerHi('');
      setKeywords('');
      await qc.invalidateQueries({ queryKey: ['admin-ai-kb'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Failed to save entry', 'error'),
  });

  const pdfMutation = useMutation({
    mutationFn: () => {
      if (!pdfFile) throw new Error('Select a PDF file first.');
      const form = new FormData();
      form.append('file', pdfFile);
      form.append('category', pdfCategory);
      if (pdfTitleEn.trim()) form.append('titleEn', pdfTitleEn.trim());
      form.append('publishImmediately', String(pdfPublishNow));
      return apiFetch<{ pagesEstimate: number; extractedLength: number }>(
        '/ai-assistant/admin/knowledge/upload-pdf',
        {
          method: 'POST',
          body: form,
        },
      );
    },
    onSuccess: async (res) => {
      toast(
        `PDF processed (${res.pagesEstimate} pages, ${res.extractedLength} chars indexed).`,
        'success',
      );
      setPdfFile(null);
      setPdfTitleEn('');
      await qc.invalidateQueries({ queryKey: ['admin-ai-kb'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'PDF upload failed', 'error'),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/ai-assistant/admin/knowledge/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: async () => {
      toast('Entry status updated and AI index refreshed.', 'success');
      await qc.invalidateQueries({ queryKey: ['admin-ai-kb'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/ai-assistant/admin/knowledge/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      toast('Knowledge entry deleted.', 'success');
      await qc.invalidateQueries({ queryKey: ['admin-ai-kb'] });
    },
  });

  const reindexMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ totalIndexedDocuments: number }>('/ai-assistant/admin/knowledge/reindex', {
        method: 'POST',
      }),
    onSuccess: (res) =>
      toast(`Search index rebuilt (${res.totalIndexedDocuments} total documents).`, 'success'),
  });

  const previewMutation = useMutation({
    mutationFn: () =>
      apiFetch<{
        answer: string;
        providerUsed: string;
        isUnavailable: boolean;
        sources: Array<{ title: string; url: string }>;
      }>('/ai-assistant/admin/preview', {
        method: 'POST',
        body: JSON.stringify({ question: previewQuery, language: previewLang }),
      }),
    onSuccess: (res) => setPreviewResult(res),
    onError: (err) => toast(err instanceof Error ? err.message : 'Preview failed', 'error'),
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
          Manage multilingual FAQs (EN/GU/HI), upload PDF guides, configure approved website info, and test answers.
        </p>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => reindexMutation.mutate()}
            disabled={reindexMutation.isPending}
            className="gap-1.5"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh Search Index
          </Button>
          <Button
            variant="primary"
            onClick={() => setShowCreateForm((v) => !v)}
            className="gap-1.5"
          >
            <Plus className="h-4 w-4" /> Add FAQ / Info
          </Button>
        </div>
      </div>

      {/* Add FAQ / Community Info / URL Form */}
      {showCreateForm && (
        <Card className="space-y-4 border-gold-400/50 p-5">
          <h2 className="text-base font-bold text-navy-900">Create Knowledge Base Entry</h2>
          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Source Type</label>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as AiKnowledgeSourceType)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="FAQ">FAQ</option>
                <option value="COMMUNITY_INFO">Community Info</option>
                <option value="URL">Approved URL Guide</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AiKnowledgeCategory)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Source URL</label>
              <Input
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="/scholarships"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Workflow Status</label>
              <select
                value={publishStatus}
                onChange={(e) => setPublishStatus(e.target.value as 'DRAFT' | 'PUBLISHED')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="PUBLISHED">Publish Immediately</option>
                <option value="DRAFT">Save as Draft</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Question / Title (English) *
              </label>
              <Input
                value={questionEn}
                onChange={(e) => setQuestionEn(e.target.value)}
                placeholder="e.g., How do I apply for youth convention?"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Question (Gujarati - ગુજરાતી)
              </label>
              <Input
                value={questionGu}
                onChange={(e) => setQuestionGu(e.target.value)}
                placeholder="ગુજરાતીમાં પ્રશ્ન"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Question (Hindi - हिन्दी)
              </label>
              <Input
                value={questionHi}
                onChange={(e) => setQuestionHi(e.target.value)}
                placeholder="हिन्दी में प्रश्न"
              />
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Verified Answer (English) *
              </label>
              <Textarea
                rows={4}
                value={answerEn}
                onChange={(e) => setAnswerEn(e.target.value)}
                placeholder="Official approved answer..."
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Answer (Gujarati - ગુજરાતી)
              </label>
              <Textarea
                rows={4}
                value={answerGu}
                onChange={(e) => setAnswerGu(e.target.value)}
                placeholder="ગુજરાતીમાં સત્તાવાર જવાબ..."
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Answer (Hindi - हिन्दी)
              </label>
              <Textarea
                rows={4}
                value={answerHi}
                onChange={(e) => setAnswerHi(e.target.value)}
                placeholder="हिन्दी में आधिकारिक उत्तर..."
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Keywords (for multilingual retrieval)
              </label>
              <Input
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
                placeholder="youth convention registration deadline qr"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Source Link Label</label>
              <Input
                value={sourceTitle}
                onChange={(e) => setSourceTitle(e.target.value)}
                placeholder="Events & Conventions"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowCreateForm(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => createMutation.mutate()}
              disabled={createMutation.isPending || !questionEn.trim() || !answerEn.trim()}
            >
              {createMutation.isPending ? 'Saving...' : 'Save Knowledge Entry'}
            </Button>
          </div>
        </Card>
      )}

      {/* Two-Column Utility: PDF Upload + Preview Tester */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3 p-5">
          <div className="flex items-center gap-2">
            <FileUp className="h-5 w-5 text-gold-600" />
            <h2 className="text-base font-bold text-navy-900">Upload Community PDF Document</h2>
          </div>
          <p className="text-xs text-slate-600">
            Extracts searchable text cleanly on the server, strips unsafe scripts/injections, and adds to RAG index.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Input
              value={pdfTitleEn}
              onChange={(e) => setPdfTitleEn(e.target.value)}
              placeholder="Document Title (optional)"
            />
            <select
              value={pdfCategory}
              onChange={(e) => setPdfCategory(e.target.value as AiKnowledgeCategory)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <input
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
            className="block w-full text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-navy-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-gold-400"
          />
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={pdfPublishNow}
              onChange={(e) => setPdfPublishNow(e.target.checked)}
            />
            Publish immediately after text extraction
          </label>
          <Button
            variant="primary"
            disabled={!pdfFile || pdfMutation.isPending}
            onClick={() => pdfMutation.mutate()}
          >
            {pdfMutation.isPending ? 'Extracting PDF...' : 'Upload & Index PDF'}
          </Button>
        </Card>

        <Card className="space-y-3 p-5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-gold-600" />
            <h2 className="text-base font-bold text-navy-900">Live Answer Preview Tester</h2>
          </div>
          <p className="text-xs text-slate-600">
            Test how the AI Assistant answers any query in English, Gujarati, or Hindi before publishing changes.
          </p>
          <div className="flex gap-2">
            <Input
              value={previewQuery}
              onChange={(e) => setPreviewQuery(e.target.value)}
              placeholder="Ask a test question..."
            />
            <select
              value={previewLang}
              onChange={(e) => setPreviewLang(e.target.value as AiLanguageCode)}
              className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold"
            >
              <option value="en">EN</option>
              <option value="gu">GU</option>
              <option value="hi">HI</option>
            </select>
            <Button
              variant="primary"
              onClick={() => previewMutation.mutate()}
              disabled={!previewQuery.trim() || previewMutation.isPending}
            >
              Test
            </Button>
          </div>
          {previewResult && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="mb-1 flex items-center justify-between">
                <Badge tone={previewResult.isUnavailable ? 'red' : 'green'}>
                  {previewResult.providerUsed}
                </Badge>
              </div>
              <p className="whitespace-pre-line text-slate-800">{previewResult.answer}</p>
            </div>
          )}
        </Card>
      </div>

      {/* Filter + Entries List */}
      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              className="pl-9"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search knowledge entries..."
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="ALL">All Statuses</option>
            <option value="PUBLISHED">Published</option>
            <option value="APPROVED">Approved</option>
            <option value="DRAFT">Draft</option>
            <option value="ARCHIVED">Archived</option>
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="ALL">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {isLoading ? (
          <Skeleton className="h-48 w-full rounded-xl" />
        ) : !data?.items?.length ? (
          <p className="py-8 text-center text-sm text-slate-500">No matching knowledge entries.</p>
        ) : (
          <div className="space-y-3">
            {data.items.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-start"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="navy">{item.sourceType}</Badge>
                    <Badge tone="gold">{item.category}</Badge>
                    <Badge
                      tone={
                        item.status === 'PUBLISHED'
                          ? 'green'
                          : item.status === 'DRAFT'
                            ? 'gold'
                            : 'red'
                      }
                    >
                      {item.status}
                    </Badge>
                    <span className="text-xs text-slate-500">{item.hitCount} hits</span>
                  </div>
                  <h3 className="font-bold text-navy-900">{item.questionEn}</h3>
                  <p className="line-clamp-2 text-xs text-slate-600">{item.answerEn}</p>
                  <div className="flex flex-wrap gap-2 text-[11px] text-slate-500">
                    {item.questionGu && <span>GU: Ready</span>}
                    {item.questionHi && <span>HI: Ready</span>}
                    {item.sourceUrl && <span>Source: {item.sourceUrl}</span>}
                    {item.documentFileName && <span>PDF: {item.documentFileName}</span>}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap gap-1.5">
                  {item.status !== 'PUBLISHED' && (
                    <Button
                      variant="primary"
                      onClick={() => statusMutation.mutate({ id: item.id, status: 'PUBLISHED' })}
                      className="gap-1 text-xs"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Publish
                    </Button>
                  )}
                  {item.status === 'PUBLISHED' && (
                    <Button
                      variant="secondary"
                      onClick={() => statusMutation.mutate({ id: item.id, status: 'DRAFT' })}
                      className="text-xs"
                    >
                      Unpublish
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    onClick={() => deleteMutation.mutate(item.id)}
                    className="text-xs text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
