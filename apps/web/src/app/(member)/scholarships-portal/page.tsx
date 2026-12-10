'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, ExternalLink, FileText, GraduationCap, Upload } from 'lucide-react';
import { apiFetch, ApiError, uploadWithProgress } from '@/lib/api';
import { useApp } from '@/components/providers';
import { pickLocalizedField } from '@/lib/i18n';
import { Badge, Card, EmptyState, Input, Select, Textarea } from '@/components/ui/primitives';
import { ButtonLoader, CardSkeleton, UploadLoader } from '@/components/loading';
import { useApiLoading } from '@/hooks/useLoading';

export default function MemberScholarshipsPortalPage() {
  const { locale, toast } = useApp();
  const qc = useQueryClient();

  const { data: scholarships, isLoading } = useQuery({
    queryKey: ['portal-scholarships'],
    queryFn: () => apiFetch<Array<any>>('/scholarships'),
  });
  const { data: myApps } = useQuery({
    queryKey: ['my-scholarship-apps'],
    queryFn: () => apiFetch<Array<any>>('/scholarships/applications/me'),
  });
  const { data: studentProfile } = useQuery({
    queryKey: ['my-student-profile'],
    queryFn: () => apiFetch<any>('/students/me'),
  });

  const [stuForm, setStuForm] = useState({ institutionName: '', currentCourse: '', academicYear: '2026-27' });
  const [appForm, setAppForm] = useState({
    scholarshipId: '',
    institutionName: '',
    courseName: '',
    percentageOrGpa: '',
    annualFamilyIncome: '',
    statementOfPurpose: '',
  });
  const [appFiles, setAppFiles] = useState<FileList | null>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [uploadingAppId, setUploadingAppId] = useState<string | null>(null);

  const saveStudentReq = useApiLoading({ label: 'Saving student profile' });
  const applyScholReq = useApiLoading({ label: 'Submitting scholarship application' });

  async function saveStudent(e: React.FormEvent) {
    e.preventDefault();
    try {
      await saveStudentReq.run(() =>
        apiFetch('/students/me', { method: 'POST', body: JSON.stringify(stuForm) }),
      );
      toast('Student profile saved.', 'success');
      qc.invalidateQueries({ queryKey: ['my-student-profile'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed', 'error');
    }
  }

  async function uploadDocumentsForApp(applicationId: string, files: FileList) {
    if (!files.length) return;
    setUploadingAppId(applicationId);
    setUploadPct(0);
    const fd = new FormData();
    Array.from(files).slice(0, 4).forEach((f) => fd.append('files', f));
    const totalSize = Array.from(files).slice(0, 4).reduce((s, f) => s + f.size, 0);
    try {
      const task = uploadWithProgress(`/scholarships/applications/${applicationId}/documents`, fd, {
        fileName: files.length === 1 ? files[0].name : `${files.length} scholarship documents`,
        fileSize: totalSize,
        onProgress: (pct) => setUploadPct(pct),
      });
      await task.promise;
      toast('Supporting documents uploaded securely.', 'success');
      qc.invalidateQueries({ queryKey: ['my-scholarship-apps'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Document upload failed', 'error');
    } finally {
      setUploadingAppId(null);
      setUploadPct(null);
    }
  }

  async function applyScholarship(e: React.FormEvent) {
    e.preventDefault();
    const scholarshipId = appForm.scholarshipId || scholarships?.[0]?.id;
    if (!scholarshipId) return;
    try {
      const created = await applyScholReq.run(() =>
        apiFetch<{ id: string }>('/scholarships/apply', {
          method: 'POST',
          body: JSON.stringify({
            ...appForm,
            scholarshipId,
            annualFamilyIncome: appForm.annualFamilyIncome ? Number(appForm.annualFamilyIncome) : undefined,
          }),
        }),
      );
      if (created?.id && appFiles && appFiles.length > 0) {
        await uploadDocumentsForApp(created.id, appFiles);
      }
      toast('Scholarship application submitted!', 'success');
      setAppForm({
        scholarshipId: '',
        institutionName: '',
        courseName: '',
        percentageOrGpa: '',
        annualFamilyIncome: '',
        statementOfPurpose: '',
      });
      setAppFiles(null);
      qc.invalidateQueries({ queryKey: ['my-scholarship-apps'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to apply', 'error');
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <CardSkeleton hasImage={false} lines={2} />
        <CardSkeleton hasImage={false} lines={4} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#101D35] flex items-center gap-2">
        <Award className="h-6 w-6 text-[#D6A84B]" /> Students &amp; Scholarships Portal
      </h1>

      <Card className="p-6 space-y-3">
        <h2 className="text-lg font-bold text-[#101D35] flex items-center gap-2">
          <GraduationCap className="h-5 w-5 text-[#28745B]" /> Student Academic Profile
        </h2>
        {studentProfile && (
          <p className="text-sm text-[#28745B]">
            Current: {studentProfile.currentCourse} at {studentProfile.institutionName} ({studentProfile.academicYear})
          </p>
        )}
        <form onSubmit={saveStudent} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <Input required placeholder="Institution Name" value={stuForm.institutionName} onChange={(e) => setStuForm({ ...stuForm, institutionName: e.target.value })} />
          <Input required placeholder="Current Course" value={stuForm.currentCourse} onChange={(e) => setStuForm({ ...stuForm, currentCourse: e.target.value })} />
          <Input required placeholder="Academic Year" value={stuForm.academicYear} onChange={(e) => setStuForm({ ...stuForm, academicYear: e.target.value })} />
          <ButtonLoader
            type="submit"
            variant="outline"
            status={saveStudentReq.status}
            loadingText="Saving..."
            successText="Saved"
          >
            Save Student Profile
          </ButtonLoader>
        </form>
      </Card>

      <Card className="p-6 space-y-4">
        <h2 className="text-lg font-bold text-[#101D35]">Apply for Scholarship</h2>
        <form onSubmit={applyScholarship} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select value={appForm.scholarshipId || scholarships?.[0]?.id || ''} onChange={(e) => setAppForm({ ...appForm, scholarshipId: e.target.value })}>
              {scholarships?.map((s) => (
                <option key={s.id} value={s.id}>{pickLocalizedField(s, 'title', locale)}</option>
              ))}
            </Select>
            <Input required placeholder="Institution / College Name" value={appForm.institutionName} onChange={(e) => setAppForm({ ...appForm, institutionName: e.target.value })} />
            <Input required placeholder="Course / Degree" value={appForm.courseName} onChange={(e) => setAppForm({ ...appForm, courseName: e.target.value })} />
            <Input required placeholder="Latest Percentage / CGPA" value={appForm.percentageOrGpa} onChange={(e) => setAppForm({ ...appForm, percentageOrGpa: e.target.value })} />
            <Input type="number" placeholder="Annual Family Income (INR)" value={appForm.annualFamilyIncome} onChange={(e) => setAppForm({ ...appForm, annualFamilyIncome: e.target.value })} />
          </div>
          <Textarea rows={3} required placeholder="Statement of purpose & financial need summary" value={appForm.statementOfPurpose} onChange={(e) => setAppForm({ ...appForm, statementOfPurpose: e.target.value })} />
          <div className="rounded-lg border border-dashed border-[#d6cfc0] bg-[#F7F6F2] p-3 flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#101D35] cursor-pointer">
              <Upload className="h-4 w-4 text-[#1A5C46]" />
              <span>Attach Supporting Documents (Marksheet / Income Proof — PDF, JPG, PNG)</span>
              <input
                type="file"
                multiple
                accept="application/pdf,image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => setAppFiles(e.target.files)}
              />
            </label>
            {appFiles && appFiles.length > 0 && <Badge tone="green">{appFiles.length} file(s) attached</Badge>}
          </div>
          <ButtonLoader
            type="submit"
            variant="gold"
            status={applyScholReq.status}
            loadingText="Submitting Application..."
            successText="Submitted"
          >
            Submit Application
          </ButtonLoader>
        </form>
      </Card>

      <div className="space-y-3">
        <h2 className="text-lg font-bold text-[#101D35]">My Scholarship Applications</h2>
        {(!myApps || myApps.length === 0) ? (
          <EmptyState title="No scholarship applications submitted yet" />
        ) : (
          myApps.map((a) => (
            <Card key={a.id} className="p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-[#101D35]">{a.scholarship?.title}</div>
                  <div className="text-xs text-[#475569]">
                    App No: {a.applicationNumber} • {a.courseName} ({a.percentageOrGpa})
                  </div>
                </div>
                <Badge tone={a.status === 'APPROVED' || a.status === 'DISBURSED' ? 'green' : 'gold'}>
                  {a.status}
                </Badge>
              </div>
              {a.documents && a.documents.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {a.documents.map((doc: any) => (
                    <a
                      key={doc.key}
                      href={doc.signedUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-[#e5dfd0] bg-[#F7F6F2] px-2.5 py-1 text-xs font-medium text-[#111D35] hover:border-[#D6AA48]"
                    >
                      <FileText className="h-3.5 w-3.5 text-[#1A5C46]" />
                      {doc.name}
                      <ExternalLink className="h-3 w-3 text-[#475569]" />
                    </a>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#efeae0]">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1A5C46] cursor-pointer hover:underline">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload Additional Document</span>
                  <input
                    type="file"
                    multiple
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) uploadDocumentsForApp(a.id, e.target.files);
                    }}
                  />
                </label>
              </div>
              {uploadingAppId === a.id && (
                <UploadLoader fileName="Uploading scholarship document" progress={uploadPct} />
              )}
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
