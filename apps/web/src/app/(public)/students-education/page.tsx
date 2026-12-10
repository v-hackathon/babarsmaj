'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Award, BookOpen, Briefcase, Compass, GraduationCap } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Breadcrumbs, Button, Card } from '@/components/ui/primitives';
import { HeroBanner } from '@/components/layout/HeroBanner';
import { sanitizeClientHtml } from '@/components/cms/RichTextEditor';

export default function StudentsEducationPage() {
  const { locale, dict } = useApp();
  const { data: cmsEdu } = useQuery({
    queryKey: ['cms-page', 'education', locale],
    queryFn: () => apiFetch<any>(`/cms/pages/education?locale=${locale}`).catch(() => null),
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 space-y-8">
      <Breadcrumbs items={[{ label: dict.nav.home, href: '/' }, { label: dict.nav.educationMenu }]} />

      <HeroBanner
        eyebrow={<Badge tone="gold">{dict.nav.educationMenu}</Badge>}
        icon={<BookOpen className="h-7 w-7 text-[#D6AD4B]" />}
        title={cmsEdu?.translation?.title || dict.nav.students}
        description={
          <>
            <p>
              {cmsEdu?.translation?.subtitle ||
                'Empowering community youth with scholarships, competitive exam resources, academic mentorship, job opportunities, and annual conventions.'}
            </p>
            {cmsEdu?.translation?.bodyHtml ? (
              <div
                className="mt-3 prose prose-sm prose-invert max-w-none text-slate-200"
                dangerouslySetInnerHTML={{ __html: sanitizeClientHtml(cmsEdu.translation.bodyHtml) }}
              />
            ) : (
              cmsEdu?.translation?.bodyMarkdown && (
                <p className="mt-3 text-sm text-slate-200 whitespace-pre-line">
                  {cmsEdu.translation.bodyMarkdown}
                </p>
              )
            )}
          </>
        }
        visual={{
          category: 'education',
          alt: dict.nav.students,
          caption: 'Academic Guidance, Merit Grants & Youth Mentorship',
        }}
        actions={
          <>
            <Link href="/scholarships">
              <Button variant="gold" size="sm">{dict.nav.scholarships}</Button>
            </Link>
            <Link href="/careers">
              <Button variant="outlineDark" size="sm">{dict.nav.careerMentorship}</Button>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card className="p-6 flex flex-col justify-between">
          <div>
            <Award className="h-8 w-8 text-[#1A5C46] mb-3" />
            <h2 className="text-lg font-bold text-[#101D35]">{dict.nav.scholarships}</h2>
            <p className="mt-2 text-sm text-[#475569]">
              Apply online for higher education and merit-based community scholarships with document upload tracking.
            </p>
          </div>
          <Link href="/scholarships" className="mt-4 inline-block">
            <Button size="sm" variant="primary" className="w-full">Explore Scholarships</Button>
          </Link>
        </Card>

        <Card className="p-6 flex flex-col justify-between">
          <div>
            <GraduationCap className="h-8 w-8 text-[#101D35] mb-3" />
            <h2 className="text-lg font-bold text-[#101D35]">{dict.nav.convention}</h2>
            <p className="mt-2 text-sm text-[#475569]">
              Annual gathering for student awards, academic honors, and youth leadership sessions.
            </p>
          </div>
          <Link href="/students-convention" className="mt-4 inline-block">
            <Button size="sm" variant="outline" className="w-full">View Conventions</Button>
          </Link>
        </Card>

        <Card className="p-6 flex flex-col justify-between">
          <div>
            <Briefcase className="h-8 w-8 text-[#D6A84B] mb-3" />
            <h2 className="text-lg font-bold text-[#101D35]">{dict.nav.jobs}</h2>
            <p className="mt-2 text-sm text-[#475569]">
              Moderated full-time openings, internships, resume management, and verified community employers.
            </p>
          </div>
          <Link href="/jobs" className="mt-4 inline-block">
            <Button size="sm" variant="outline" className="w-full">Browse Jobs</Button>
          </Link>
        </Card>

        <Card className="p-6 flex flex-col justify-between">
          <div>
            <Compass className="h-8 w-8 text-[#1A5C46] mb-3" />
            <h2 className="text-lg font-bold text-[#101D35]">{dict.nav.careerMentorship}</h2>
            <p className="mt-2 text-sm text-[#475569]">
              Connect with experienced community professionals for career counseling and exam guidance.
            </p>
          </div>
          <Link href="/careers" className="mt-4 inline-block">
            <Button size="sm" variant="gold" className="w-full">Explore Mentorship</Button>
          </Link>
        </Card>
      </div>
    </div>
  );
}
