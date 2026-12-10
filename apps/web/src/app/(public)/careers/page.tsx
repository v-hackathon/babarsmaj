'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Briefcase, Compass, Send, UserPlus } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Breadcrumbs, Button, Card, EmptyState, Input, Textarea } from '@/components/ui/primitives';
import { ButtonLoader, JobCardSkeleton } from '@/components/loading';
import { HeroBanner } from '@/components/layout/HeroBanner';
import { sanitizeClientHtml } from '@/components/cms/RichTextEditor';

export default function CareerMentorshipPage() {
  const { locale, dict, user, toast } = useApp();
  const qc = useQueryClient();

  const [domainFilter, setDomainFilter] = useState('');
  const [reqForm, setReqForm] = useState({
    mentorMemberId: '',
    domain: '',
    topic: '',
    requestMessage: '',
  });
  const [volForm, setVolForm] = useState({ domain: '', topic: '', notes: '' });
  const [busy, setBusy] = useState<'request' | 'volunteer' | null>(null);

  const { data: cmsCareers } = useQuery({
    queryKey: ['cms-page', 'careers', locale],
    queryFn: () => apiFetch<any>(`/cms/pages/careers?locale=${locale}`).catch(() => null),
  });

  const { data: mentorships = [], isLoading } = useQuery({
    queryKey: ['public-mentorships'],
    queryFn: () => apiFetch<Array<any>>('/careers/mentorships'),
  });

  const filteredMentors = domainFilter.trim()
    ? mentorships.filter(
        (m) =>
          m.domain?.toLowerCase().includes(domainFilter.toLowerCase()) ||
          m.topic?.toLowerCase().includes(domainFilter.toLowerCase()),
      )
    : mentorships;

  async function handleRequestSession(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      toast('Please sign in as a member to request mentorship.', 'info');
      return;
    }
    setBusy('request');
    try {
      await apiFetch('/careers/mentorships/request', {
        method: 'POST',
        body: JSON.stringify(reqForm),
      });
      toast('Mentorship session request submitted for coordination.', 'success');
      setReqForm({ mentorMemberId: '', domain: '', topic: '', requestMessage: '' });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Unable to submit request', 'error');
    } finally {
      setBusy(null);
    }
  }

  async function handleVolunteerMentor(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      toast('Please sign in as a member to offer mentorship.', 'info');
      return;
    }
    setBusy('volunteer');
    try {
      await apiFetch('/careers/mentorships', {
        method: 'POST',
        body: JSON.stringify(volForm),
      });
      toast('Thank you! Your mentor listing is now active.', 'success');
      setVolForm({ domain: '', topic: '', notes: '' });
      qc.invalidateQueries({ queryKey: ['public-mentorships'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Unable to publish mentor profile', 'error');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 space-y-8">
      <Breadcrumbs items={[{ label: dict.nav.home, href: '/' }, { label: dict.nav.careerMentorship }]} />

      <HeroBanner
        eyebrow={<Badge tone="gold">{dict.nav.educationMenu}</Badge>}
        icon={<Compass className="h-7 w-7 text-[#D6AD4B]" />}
        title={cmsCareers?.translation?.title || dict.nav.careerMentorship}
        description={
          cmsCareers?.translation?.subtitle ||
          'Connect with verified Babar Community professionals across industry categories for academic guidance, interview readiness, and career mentorship appointments.'
        }
        visual={{
          category: 'education',
          alt: dict.nav.careerMentorship,
          caption: 'Mentorship & Industry Career Guidance',
        }}
        actions={
          <Link href="/jobs">
            <Button variant="gold">
              <Briefcase className="h-4 w-4" /> {dict.nav.jobs}
            </Button>
          </Link>
        }
      />

      {cmsCareers?.translation?.bodyHtml ? (
        <Card className="p-5">
          <div
            className="prose prose-sm max-w-none text-[#202938]"
            dangerouslySetInnerHTML={{ __html: sanitizeClientHtml(cmsCareers.translation.bodyHtml) }}
          />
        </Card>
      ) : (
        cmsCareers?.translation?.bodyMarkdown && (
          <Card className="p-5 bg-[#F7F6F2] text-sm text-[#17243A] whitespace-pre-line">
            {cmsCareers.translation.bodyMarkdown}
          </Card>
        )
      )}

      {/* Mentors Directory */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-[#101D35]">Active Career Mentorship Programs</h2>
          <Input
            className="w-full sm:w-72"
            placeholder="Filter by domain or topic..."
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value)}
          />
        </div>

        {isLoading ? (
          <JobCardSkeleton count={3} />
        ) : filteredMentors.length === 0 ? (
          <EmptyState
            title="No mentorship listings match your filter"
            description="Verified community professionals can volunteer as mentors below."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {filteredMentors.map((m) => (
              <Card key={m.id} className="p-5 flex flex-col justify-between gap-3">
                <div>
                  <Badge tone="gold">{m.domain}</Badge>
                  <h3 className="mt-2 font-bold text-[#101D35]">{m.topic}</h3>
                  <p className="text-xs font-medium text-[#1A5C46] mt-1">
                    Mentor: {m.mentorMember?.fullName}
                    {m.mentorMember?.occupation ? ` • ${m.mentorMember.occupation}` : ''}
                  </p>
                  {m.notes && <p className="text-xs text-[#475569] mt-2">{m.notes}</p>}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setReqForm((prev) => ({
                      ...prev,
                      mentorMemberId: m.mentorMember?.id || '',
                      domain: m.domain,
                      topic: m.topic,
                    }))
                  }
                >
                  Request Session
                </Button>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Request & Volunteer Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#101D35] flex items-center gap-2">
            <Send className="h-5 w-5 text-[#D6AA48]" /> Request Mentorship Session
          </h2>
          {user ? (
            <form onSubmit={handleRequestSession} className="space-y-3">
              <Input
                required
                placeholder="Career Domain (e.g. Software, Civil Services, Medicine)"
                value={reqForm.domain}
                onChange={(e) => setReqForm({ ...reqForm, domain: e.target.value })}
              />
              <Input
                required
                placeholder="Guidance Topic (e.g. Resume Review, UPSC Strategy)"
                value={reqForm.topic}
                onChange={(e) => setReqForm({ ...reqForm, topic: e.target.value })}
              />
              <Textarea
                rows={3}
                required
                placeholder="Briefly describe your academic background and mentorship goals..."
                value={reqForm.requestMessage}
                onChange={(e) => setReqForm({ ...reqForm, requestMessage: e.target.value })}
              />
              <ButtonLoader type="submit" variant="gold" loading={busy === 'request'} loadingText="Submitting...">
                Submit Mentorship Request
              </ButtonLoader>
            </form>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-[#475569]">Sign in as a Babar Community member to request a mentorship session.</p>
              <Link href="/login">
                <Button size="sm">{dict.nav.login}</Button>
              </Link>
            </div>
          )}
        </Card>

        <Card className="p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#101D35] flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-[#1A5C46]" /> Volunteer as a Community Mentor
          </h2>
          {user ? (
            <form onSubmit={handleVolunteerMentor} className="space-y-3">
              <Input
                required
                placeholder="Your Domain (e.g. Chartered Accountancy, AI & Tech)"
                value={volForm.domain}
                onChange={(e) => setVolForm({ ...volForm, domain: e.target.value })}
              />
              <Input
                required
                placeholder="Mentorship Topic"
                value={volForm.topic}
                onChange={(e) => setVolForm({ ...volForm, topic: e.target.value })}
              />
              <Textarea
                rows={3}
                placeholder="Preferred session format & guidance areas"
                value={volForm.notes}
                onChange={(e) => setVolForm({ ...volForm, notes: e.target.value })}
              />
              <ButtonLoader type="submit" variant="secondary" loading={busy === 'volunteer'} loadingText="Registering...">
                Join as Mentor
              </ButtonLoader>
            </form>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-[#475569]">Sign in as a verified professional to guide students &amp; young graduates.</p>
              <Link href="/login">
                <Button size="sm" variant="outline">{dict.nav.login}</Button>
              </Link>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
