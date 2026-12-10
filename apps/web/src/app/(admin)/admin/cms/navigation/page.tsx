'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, CheckCircle2, Compass, Plus, Trash2 } from 'lucide-react';
import { CmsNavigationConfig, PERMISSIONS } from '@babar/shared-types';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { AdminErrorView } from '@/components/errors/AdminErrorView';
import { ERROR_CATALOG } from '@/lib/error-catalog';
import { ButtonLoader } from '@/components/loading';
import { Button, Card, Input, Select, Skeleton } from '@/components/ui/primitives';

export default function AdminCmsNavigationPage() {
  const { user, toast } = useApp();
  const qc = useQueryClient();
  const canManage = hasAnyPermission(user, [PERMISSIONS.CMS_MANAGE]);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-cms-navigation'],
    queryFn: () => apiFetch<CmsNavigationConfig>('/cms/admin/navigation'),
    enabled: canManage,
  });

  const [cfg, setCfg] = useState<CmsNavigationConfig>({
    topAnnouncementText: '',
    showTopAnnouncementBar: true,
    customLinks: [],
  });

  useEffect(() => {
    if (data) setCfg(data);
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<CmsNavigationConfig>('/cms/admin/navigation', {
        method: 'PUT',
        body: JSON.stringify(cfg),
      }),
    onSuccess: async () => {
      toast('Website Navigation Manager saved.', 'success');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-cms-navigation'] }),
        qc.invalidateQueries({ queryKey: ['site-config'] }),
      ]);
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Save failed', 'error'),
  });

  function addLink() {
    setCfg((prev) => ({
      ...prev,
      customLinks: [
        ...prev.customLinks,
        {
          id: `nav-${Date.now()}`,
          label: 'New Link',
          href: '/pages/custom',
          position: 'HEADER',
          visible: true,
          sortOrder: prev.customLinks.length + 1,
        },
      ],
    }));
  }

  function moveLink(idx: number, delta: -1 | 1) {
    const target = idx + delta;
    if (target < 0 || target >= cfg.customLinks.length) return;
    const copy = [...cfg.customLinks];
    const [picked] = copy.splice(idx, 1);
    copy.splice(target, 0, picked);
    setCfg({
      ...cfg,
      customLinks: copy.map((c, i) => ({ ...c, sortOrder: i + 1 })),
    });
  }

  if (!canManage) {
    return <AdminErrorView descriptor={ERROR_CATALOG['admin-permission-denied']} />;
  }
  if (isLoading) return <Skeleton className="h-72" />;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="border-b border-[#e5dfd0] pb-4 space-y-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#237A5B]">
          Content &amp; Website
        </span>
        <p className="text-sm text-[#475569]">
          Configure the top announcement strip message and add custom website header navigation links.
        </p>
      </div>

      <Card className="p-5 sm:p-6 space-y-5">
        <div className="space-y-3 border-b border-[#efeae0] pb-4">
          <label className="inline-flex items-center gap-2 text-xs font-bold text-[#101D35] cursor-pointer">
            <input
              type="checkbox"
              checked={cfg.showTopAnnouncementBar}
              onChange={(e) => setCfg({ ...cfg, showTopAnnouncementBar: e.target.checked })}
            />
            Display Top Announcement Strip above Navbar
          </label>
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Top Announcement Banner Text
            </label>
            <Input
              value={cfg.topAnnouncementText}
              onChange={(e) => setCfg({ ...cfg, topAnnouncementText: e.target.value })}
              placeholder="One Community. One Family. One Digital Platform."
            />
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#101D35]">Custom Navigation Links</h2>
            <Button size="sm" variant="outline" onClick={addLink}>
              <Plus className="h-3.5 w-3.5" />
              Add Menu Link
            </Button>
          </div>

          {!cfg.customLinks.length ? (
            <p className="text-xs text-[#475569]">
              Default community navigation menu is active. Add links here to display custom CMS pages in the public header.
            </p>
          ) : (
            <div className="space-y-2.5">
              {cfg.customLinks.map((lnk, idx) => (
                <div
                  key={lnk.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-3"
                >
                  <Input
                    className="sm:col-span-4"
                    value={lnk.label}
                    onChange={(e) => {
                      const next = [...cfg.customLinks];
                      next[idx] = { ...next[idx], label: e.target.value };
                      setCfg({ ...cfg, customLinks: next });
                    }}
                    placeholder="Menu Label"
                  />
                  <Input
                    className="sm:col-span-4"
                    value={lnk.href}
                    onChange={(e) => {
                      const next = [...cfg.customLinks];
                      next[idx] = { ...next[idx], href: e.target.value };
                      setCfg({ ...cfg, customLinks: next });
                    }}
                    placeholder="/pages/community-rules"
                  />
                  <Select
                    className="sm:col-span-2"
                    value={lnk.position}
                    onChange={(e) => {
                      const next = [...cfg.customLinks];
                      next[idx] = {
                        ...next[idx],
                        position: e.target.value as 'HEADER' | 'DROPDOWN',
                      };
                      setCfg({ ...cfg, customLinks: next });
                    }}
                  >
                    <option value="HEADER">Header</option>
                    <option value="DROPDOWN">More Menu</option>
                  </Select>
                  <div className="sm:col-span-2 flex justify-end gap-1">
                    <Button size="sm" variant="outline" onClick={() => moveLink(idx, -1)}>
                      <ArrowUp className="h-3 w-3" />
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => moveLink(idx, 1)}>
                      <ArrowDown className="h-3 w-3" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setCfg({
                          ...cfg,
                          customLinks: cfg.customLinks.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      <Trash2 className="h-3 w-3 text-[#991B1B]" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end pt-2 border-t border-[#efeae0]">
          <ButtonLoader
            variant="gold"
            loading={saveMutation.isPending}
            loadingText="Saving..."
            onClick={() => saveMutation.mutate()}
          >
            <CheckCircle2 className="h-4 w-4" />
            Save Navigation Settings
          </ButtonLoader>
        </div>
      </Card>
    </div>
  );
}
