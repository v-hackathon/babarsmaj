'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Button, Card, EmptyState, Input } from '@/components/ui/primitives';

export default function AdminFinancePage() {
  const { toast } = useApp();
  const qc = useQueryClient();
  const { data: donations } = useQuery({
    queryKey: ['admin-donations'],
    queryFn: () => apiFetch<Array<any>>('/donations/admin'),
  });
  const { data: expenses } = useQuery({
    queryKey: ['admin-expenses'],
    queryFn: () => apiFetch<Array<any>>('/expenses/admin'),
  });

  const [expForm, setExpForm] = useState({ category: 'EVENT', title: '', amount: '', expenseDate: '2026-11-29', vendorName: '' });

  async function confirmDonation(id: string) {
    try {
      await apiFetch(`/donations/admin/${id}/confirm`, { method: 'POST', body: JSON.stringify({}) });
      toast('Donation confirmed & receipt issued.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-donations'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed', 'error');
    }
  }

  async function createExpense(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/expenses', {
        method: 'POST',
        body: JSON.stringify({ ...expForm, amount: Number(expForm.amount) }),
      });
      toast('Expense recorded for approval.', 'success');
      setExpForm({ category: 'EVENT', title: '', amount: '', expenseDate: '2026-11-29', vendorName: '' });
      qc.invalidateQueries({ queryKey: ['admin-expenses'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed', 'error');
    }
  }

  async function approveExpense(id: string, decision: string) {
    await apiFetch(`/expenses/admin/${id}/approve`, {
      method: 'PATCH',
      body: JSON.stringify({ decision }),
    });
    toast(`Expense ${decision}.`, 'success');
    qc.invalidateQueries({ queryKey: ['admin-expenses'] });
  }

  return (
    <div className="space-y-6">
      <p className="text-xs sm:text-sm text-[#475569]">
        Manage donation receipts, community fundraising campaigns, and expense approvals.
      </p>

      <Card className="p-6 space-y-3">
        <h2 className="text-lg font-bold text-[#101D35]">Donation Ledger</h2>
        {!donations?.length ? <EmptyState title="No donations recorded yet" /> : donations.map((d) => (
          <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#F7F6F2] p-3 text-sm">
            <div>
              <strong>{d.donorName}</strong> ({d.donationReference}) — ₹{Number(d.amount).toLocaleString('en-IN')} for {d.campaign?.title}
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={d.paymentStatus === 'SUCCEEDED' ? 'green' : 'gold'}>{d.paymentStatus}</Badge>
              {d.paymentStatus === 'PENDING' && (
                <Button size="sm" variant="secondary" onClick={() => confirmDonation(d.id)}>Confirm & Issue Receipt</Button>
              )}
            </div>
          </div>
        ))}
      </Card>

      <Card className="p-6 space-y-4">
        <h2 className="text-lg font-bold text-[#101D35]">Record Expense</h2>
        <form onSubmit={createExpense} className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          <Input required placeholder="Category" value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })} />
          <Input required placeholder="Title" value={expForm.title} onChange={(e) => setExpForm({ ...expForm, title: e.target.value })} />
          <Input type="number" required placeholder="Amount" value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} />
          <Input type="date" required value={expForm.expenseDate} onChange={(e) => setExpForm({ ...expForm, expenseDate: e.target.value })} />
          <Button type="submit">Record Expense</Button>
        </form>

        <div className="space-y-2 pt-3">
          {expenses?.map((ex) => (
            <div key={ex.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#F7F6F2] p-3 text-sm">
              <div>
                <strong>{ex.title}</strong> ({ex.expenseCode}) — ₹{Number(ex.amount).toLocaleString('en-IN')}
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={ex.status === 'APPROVED' ? 'green' : 'gold'}>{ex.status}</Badge>
                {ex.status === 'PENDING_APPROVAL' && (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => approveExpense(ex.id, 'APPROVED')}>Approve</Button>
                    <Button size="sm" variant="outline" onClick={() => approveExpense(ex.id, 'REJECTED')}>Reject</Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
