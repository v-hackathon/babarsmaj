'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, PlusCircle } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Button, Card, Input, Select, Textarea } from '@/components/ui/primitives';

export default function AdminCreateJobPage() {
  const { toast } = useApp();
  const router = useRouter();
  const qc = useQueryClient();
  const [submitting, setSubmitting] = useState(false);

  const { data: categories } = useQuery({
    queryKey: ['job-categories'],
    queryFn: () => apiFetch<Array<any>>('/jobs/categories?all=true'),
  });

  const { data: employers } = useQuery({
    queryKey: ['admin-employers'],
    queryFn: () => apiFetch<Array<any>>('/jobs/admin/employers').catch(() => []),
  });

  const [form, setForm] = useState({
    employerId: '',
    categorySlug: 'it-software',
    title: '',
    jobType: 'FULL_TIME',
    locationCity: 'Ahmedabad',
    locationState: 'Gujarat',
    isRemote: false,
    minEducation: 'Graduate',
    experienceRange: '0-2 years',
    salaryRange: '₹3.5 - ₹6 LPA',
    vacancies: '1',
    applicationExpiry: '',
    description: '',
    responsibilities: '',
    requirements: '',
    skillsRequired: '',
    applicationInstructions: '',
    status: 'PUBLISHED',
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/jobs/admin', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          employerId: form.employerId || undefined,
          vacancies: Number(form.vacancies) || 1,
          applicationExpiry: form.applicationExpiry || undefined,
        }),
      });
      toast('Job posted successfully!', 'success');
      qc.invalidateQueries({ queryKey: ['admin-jobs'] });
      router.push('/admin/jobs');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to create job', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex items-center justify-between gap-2">
        <div>
          <Link href="/admin/jobs" className="inline-flex items-center gap-1 text-xs font-semibold text-[#28745B] hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Jobs List
          </Link>
          <h1 className="text-2xl font-bold text-[#101D35] mt-1 flex items-center gap-2">
            <PlusCircle className="h-6 w-6 text-[#D6A84B]" /> Post New Job Opening
          </h1>
        </div>
      </div>

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Job Title *</label>
              <Input
                required
                placeholder="e.g., Junior Software Engineer"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Status</label>
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="PUBLISHED">Publish Immediately</option>
                <option value="DRAFT">Save as Draft</option>
                <option value="PENDING_MODERATION">Pending Moderation</option>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <Select value={form.categorySlug} onChange={(e) => setForm({ ...form, categorySlug: e.target.value })}>
                {categories?.map((cat) => (
                  <option key={cat.id} value={cat.slug}>{cat.nameEn}</option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Employment Type</label>
              <Select value={form.jobType} onChange={(e) => setForm({ ...form, jobType: e.target.value })}>
                <option value="FULL_TIME">Full Time</option>
                <option value="PART_TIME">Part Time</option>
                <option value="INTERNSHIP">Internship</option>
                <option value="REMOTE">Remote</option>
                <option value="CONTRACT">Contract</option>
                <option value="APPRENTICESHIP">Apprenticeship</option>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Employer</label>
              <Select value={form.employerId} onChange={(e) => setForm({ ...form, employerId: e.target.value })}>
                <option value="">Default Verified Employer</option>
                {employers?.map((emp: any) => (
                  <option key={emp.id} value={emp.id}>{emp.companyName}</option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">City *</label>
              <Input required value={form.locationCity} onChange={(e) => setForm({ ...form, locationCity: e.target.value })} />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">State</label>
              <Input value={form.locationState} onChange={(e) => setForm({ ...form, locationState: e.target.value })} />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Salary / Package</label>
              <Input value={form.salaryRange} onChange={(e) => setForm({ ...form, salaryRange: e.target.value })} />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Education Required</label>
              <Input value={form.minEducation} onChange={(e) => setForm({ ...form, minEducation: e.target.value })} />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Experience Range</label>
              <Input value={form.experienceRange} onChange={(e) => setForm({ ...form, experienceRange: e.target.value })} />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Vacancies &amp; Expiry</label>
              <div className="flex gap-2">
                <Input type="number" min={1} className="w-20" value={form.vacancies} onChange={(e) => setForm({ ...form, vacancies: e.target.value })} />
                <Input type="date" value={form.applicationExpiry} onChange={(e) => setForm({ ...form, applicationExpiry: e.target.value })} />
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold">
            <input type="checkbox" checked={form.isRemote} onChange={(e) => setForm({ ...form, isRemote: e.target.checked })} />
            <span>Remote / Hybrid Friendly Role</span>
          </label>

          <div>
            <label className="block text-xs font-semibold mb-1">Job Description *</label>
            <Textarea required rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Responsibilities</label>
              <Textarea rows={3} value={form.responsibilities} onChange={(e) => setForm({ ...form, responsibilities: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Requirements / Qualifications</label>
              <Textarea rows={3} value={form.requirements} onChange={(e) => setForm({ ...form, requirements: e.target.value })} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Required Skills (comma-separated)</label>
              <Input value={form.skillsRequired} onChange={(e) => setForm({ ...form, skillsRequired: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Application Instructions</label>
              <Input value={form.applicationInstructions} onChange={(e) => setForm({ ...form, applicationInstructions: e.target.value })} />
            </div>
          </div>

          <div className="pt-2 flex gap-3">
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Publishing...' : 'Save & Publish Job'}
            </Button>
            <Link href="/admin/jobs"><Button type="button" variant="outline">Cancel</Button></Link>
          </div>
        </form>
      </Card>
    </div>
  );
}
