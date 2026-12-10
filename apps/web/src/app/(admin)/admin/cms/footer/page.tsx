'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, LayoutTemplate, Plus, Trash2 } from 'lucide-react';
import { CmsFooterConfig, PERMISSIONS } from '@babar/shared-types';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { AdminErrorView } from '@/components/errors/AdminErrorView';
import { ERROR_CATALOG } from '@/lib/error-catalog';
import { ButtonLoader } from '@/components/loading';
import { Button, Card, Input, Skeleton, Textarea } from '@/components/ui/primitives';

export default function AdminCmsFooterPage() {
  const { user, toast } = useApp();
  const qc = useQueryClient();
  const canManage = hasAnyPermission(user, [PERMISSIONS.CMS_MANAGE]);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-cms-footer'],
    queryFn: () => apiFetch<CmsFooterConfig>('/cms/admin/footer'),
    enabled: canManage,
  });

  const [cfg, setCfg] = useState<CmsFooterConfig>({
    descriptionEn: '',
    descriptionGu: '',
    descriptionHi: '',
    contactEmail: '',
    contactPhone: '',
    contactAddress: '',
    usefulLinks: [],
    socialLinks: {
      facebook: '',
      instagram: '',
      youtube: '',
      twitter: '',
      linkedin: '',
      whatsapp: '',
    },
    copyrightText: '',
    developedByText: 'Developed by Therynox',
  });

  useEffect(() => {
    if (data) setCfg(data);
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<CmsFooterConfig>('/cms/admin/footer', {
        method: 'PUT',
        body: JSON.stringify(cfg),
      }),
    onSuccess: async () => {
      toast('Footer settings saved and synced to live website.', 'success');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-cms-footer'] }),
        qc.invalidateQueries({ queryKey: ['site-config'] }),
      ]);
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Save failed', 'error'),
  });

  if (!canManage) {
    return <AdminErrorView descriptor={ERROR_CATALOG['admin-permission-denied']} />;
  }
  if (isLoading) return <Skeleton className="h-96" />;

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="border-b border-[#e5dfd0] pb-4 space-y-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#237A5B]">
          Content &amp; Website
        </span>
        <p className="text-sm text-[#475569]">
          Configure public website footer description, official contact information, useful links, social media channels, copyright, and Therynox branding.
        </p>
      </div>

      <Card className="p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Footer Description (English)
            </label>
            <Textarea
              rows={2}
              value={cfg.descriptionEn}
              onChange={(e) => setCfg({ ...cfg, descriptionEn: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Footer Description (Gujarati)
            </label>
            <Textarea
              rows={2}
              value={cfg.descriptionGu}
              onChange={(e) => setCfg({ ...cfg, descriptionGu: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Footer Description (Hindi)
            </label>
            <Textarea
              rows={2}
              value={cfg.descriptionHi}
              onChange={(e) => setCfg({ ...cfg, descriptionHi: e.target.value })}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-[#efeae0] pt-4">
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Official Contact Email
            </label>
            <Input
              value={cfg.contactEmail}
              onChange={(e) => setCfg({ ...cfg, contactEmail: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Official Contact Phone
            </label>
            <Input
              value={cfg.contactPhone}
              onChange={(e) => setCfg({ ...cfg, contactPhone: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Central Office Address
            </label>
            <Input
              value={cfg.contactAddress}
              onChange={(e) => setCfg({ ...cfg, contactAddress: e.target.value })}
            />
          </div>
        </div>

        <div className="space-y-3 border-t border-[#efeae0] pt-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#101D35]">Useful Links</h2>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setCfg({
                  ...cfg,
                  usefulLinks: [...cfg.usefulLinks, { label: '', href: '/' }],
                })
              }
            >
              <Plus className="h-3.5 w-3.5" />
              Add Link
            </Button>
          </div>
          <div className="space-y-2">
            {cfg.usefulLinks.map((lnk, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-11 gap-2 items-center">
                <Input
                  className="sm:col-span-5"
                  value={lnk.label}
                  onChange={(e) => {
                    const next = [...cfg.usefulLinks];
                    next[idx] = { ...next[idx], label: e.target.value };
                    setCfg({ ...cfg, usefulLinks: next });
                  }}
                  placeholder="Link Label"
                />
                <Input
                  className="sm:col-span-5"
                  value={lnk.href}
                  onChange={(e) => {
                    const next = [...cfg.usefulLinks];
                    next[idx] = { ...next[idx], href: e.target.value };
                    setCfg({ ...cfg, usefulLinks: next });
                  }}
                  placeholder="/about"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setCfg({
                      ...cfg,
                      usefulLinks: cfg.usefulLinks.filter((_, i) => i !== idx),
                    })
                  }
                >
                  <Trash2 className="h-3.5 w-3.5 text-[#991B1B]" />
                </Button>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 border-t border-[#efeae0] pt-4">
          {(['facebook', 'instagram', 'youtube', 'twitter', 'linkedin', 'whatsapp'] as const).map(
            (net) => (
              <div key={net}>
                <label className="block text-xs font-semibold capitalize text-[#101D35] mb-1">
                  {net} URL
                </label>
                <Input
                  value={cfg.socialLinks[net] || ''}
                  onChange={(e) =>
                    setCfg({
                      ...cfg,
                      socialLinks: { ...cfg.socialLinks, [net]: e.target.value },
                    })
                  }
                  placeholder={`https://${net}.com/...`}
                />
              </div>
            ),
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-[#efeae0] pt-4">
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Copyright Notice Text
            </label>
            <Input
              value={cfg.copyrightText}
              onChange={(e) => setCfg({ ...cfg, copyrightText: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Platform Credit Text
            </label>
            <Input
              value={cfg.developedByText}
              onChange={(e) => setCfg({ ...cfg, developedByText: e.target.value })}
            />
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-[#efeae0]">
          <ButtonLoader
            variant="gold"
            loading={saveMutation.isPending}
            loadingText="Saving..."
            onClick={() => saveMutation.mutate()}
          >
            <CheckCircle2 className="h-4 w-4" />
            Save Footer Configuration
          </ButtonLoader>
        </div>
      </Card>
    </div>
  );
}
