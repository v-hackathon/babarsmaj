'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Download, IndianRupee } from 'lucide-react';
import { API_BASE, apiFetch } from '@/lib/api';
import { Badge, Button, Card, EmptyState } from '@/components/ui/primitives';

export default function MemberDonationsPortalPage() {
  const { data } = useQuery({
    queryKey: ['my-donations'],
    queryFn: () => apiFetch<Array<any>>('/donations/me'),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#101D35] flex items-center gap-2">
          <IndianRupee className="h-6 w-6 text-[#28745B]" /> Financial Contributions & Receipts
        </h1>
      </div>

      {(!data || data.length === 0) ? (
        <EmptyState title="No donations recorded under your account yet" />
      ) : (
        <div className="space-y-3">
          {data.map((d) => (
            <Card key={d.id} className="p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-bold text-[#101D35]">{d.campaign?.title}</div>
                <div className="text-xs text-[#475569]">
                  Ref: {d.donationReference} • {d.currency} {Number(d.amount).toLocaleString('en-IN')} • {new Date(d.createdAt).toLocaleDateString()}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Badge tone={d.paymentStatus === 'SUCCEEDED' ? 'green' : 'gold'}>{d.paymentStatus}</Badge>
                {d.receipt && (
                  <a href={`${API_BASE}/donations/${d.id}/receipt-pdf`} target="_blank" rel="noreferrer">
                    <Button size="sm" variant="outline"><Download className="h-3.5 w-3.5" /> Receipt PDF</Button>
                  </a>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
