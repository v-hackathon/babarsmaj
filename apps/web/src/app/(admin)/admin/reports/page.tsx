'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { API_BASE, apiFetch } from '@/lib/api';
import { Button, Card, Skeleton } from '@/components/ui/primitives';

export default function AdminReportsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-reports'],
    queryFn: () => apiFetch<any>('/admin/reports'),
  });

  if (isLoading) return <Skeleton className="h-64" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5dfd0] pb-3.5">
        <p className="text-xs sm:text-sm text-[#475569]">
          Database summary analytics and downloadable CSV / PDF governance reports.
        </p>
        <div className="flex flex-wrap gap-2">
          <a href={`${API_BASE}/admin/reports/export-csv?type=members`} target="_blank" rel="noreferrer">
            <Button size="sm" variant="outline"><Download className="h-4 w-4" /> Members CSV</Button>
          </a>
          <a href={`${API_BASE}/admin/reports/export-csv?type=donations`} target="_blank" rel="noreferrer">
            <Button size="sm" variant="outline"><Download className="h-4 w-4" /> Donations CSV</Button>
          </a>
          <a href={`${API_BASE}/admin/reports/export-csv?type=welfare`} target="_blank" rel="noreferrer">
            <Button size="sm" variant="outline"><Download className="h-4 w-4" /> Welfare CSV</Button>
          </a>
          <a href={`${API_BASE}/admin/reports/export-pdf`} target="_blank" rel="noreferrer">
            <Button size="sm" variant="gold"><Download className="h-4 w-4" /> Executive PDF</Button>
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-6">
          <h2 className="font-bold text-[#101D35] mb-3">Membership Breakdown</h2>
          {data?.membersByStatus?.map((row: any) => (
            <div key={row.verificationStatus} className="flex justify-between py-1.5 text-sm border-b border-[#efeae0]">
              <span>{row.verificationStatus}</span>
              <strong>{row._count._all}</strong>
            </div>
          ))}
        </Card>

        <Card className="p-6">
          <h2 className="font-bold text-[#101D35] mb-3">City Distribution</h2>
          {data?.cityDistribution?.map((row: any) => (
            <div key={row.city} className="flex justify-between py-1.5 text-sm border-b border-[#efeae0]">
              <span>{row.city}</span>
              <strong>{row._count._all}</strong>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}
