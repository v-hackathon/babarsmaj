'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellRing, CheckCheck } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { useAppMode } from '@/components/pwa/AppModeProvider';
import { Badge, Button, Card, EmptyState } from '@/components/ui/primitives';

export default function NotificationsPage() {
  const qc = useQueryClient();
  const { toast } = useApp();
  const { requestNotificationPermission } = useAppMode();
  const [permState, setPermState] = useState<NotificationPermission | 'unsupported' | null>(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission;
    }
    return null;
  });

  const { data } = useQuery({
    queryKey: ['my-notifications'],
    queryFn: () => apiFetch<{ items: Array<any>; unreadCount: number }>('/notifications'),
  });

  async function enableDeviceAlerts() {
    const res = await requestNotificationPermission();
    setPermState(res);
    if (res === 'granted') {
      toast('Device notification alerts enabled.', 'success');
    } else if (res === 'denied') {
      toast('Notifications are blocked in your browser or app settings.', 'info');
    } else {
      toast('Notification alerts are not supported on this device.', 'info');
    }
  }

  async function markAllRead() {
    await apiFetch('/notifications/read-all', { method: 'POST' });
    qc.invalidateQueries({ queryKey: ['my-notifications'] });
  }

  async function markOne(id: string) {
    await apiFetch(`/notifications/${id}/read`, { method: 'PATCH' });
    qc.invalidateQueries({ queryKey: ['my-notifications'] });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-[#101D35] flex items-center gap-2">
          <Bell className="h-6 w-6 text-[#D6A84B]" /> Notifications ({data?.unreadCount ?? 0} unread)
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          {permState !== 'granted' && permState !== 'unsupported' && (
            <Button size="sm" variant="gold" onClick={enableDeviceAlerts}>
              <BellRing className="h-4 w-4" /> Enable Device Alerts
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={markAllRead}>
            <CheckCheck className="h-4 w-4" /> Mark All Read
          </Button>
        </div>
      </div>

      {(!data?.items || data.items.length === 0) ? (
        <EmptyState title="Your inbox is clear" />
      ) : (
        <div className="space-y-3">
          {data.items.map((n) => (
            <Card key={n.id} className={`p-4 flex items-start justify-between gap-4 ${n.isRead ? 'opacity-75' : 'border-l-4 border-l-[#D6A84B]'}`}>
              <div>
                <div className="flex items-center gap-2">
                  <Badge tone={n.isRead ? 'slate' : 'navy'}>{n.type}</Badge>
                  <span className="text-xs text-[#475569]">{new Date(n.createdAt).toLocaleString()}</span>
                </div>
                <h2 className="mt-1 font-bold text-[#101D35]">{n.title}</h2>
                <p className="text-sm text-[#202938]">{n.body}</p>
              </div>
              {!n.isRead && (
                <Button size="sm" variant="ghost" onClick={() => markOne(n.id)}>Mark Read</Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
