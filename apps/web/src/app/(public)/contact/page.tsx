'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Building2, Mail, MapPin, Phone } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Breadcrumbs, Card } from '@/components/ui/primitives';
import { ContactInquiryForm } from '@/components/contact/ContactInquiryForm';
import { sanitizeClientHtml } from '@/components/cms/RichTextEditor';

export default function ContactPage() {
  const { locale, dict } = useApp();
  const { data: cmsContact } = useQuery({
    queryKey: ['cms-page', 'contact', locale],
    queryFn: () => apiFetch<any>(`/cms/pages/contact?locale=${locale}`).catch(() => null),
  });
  const { data: siteConfig } = useQuery({
    queryKey: ['site-config'],
    queryFn: () => apiFetch<any>('/cms/site-config').catch(() => null),
  });

  const footerCfg = siteConfig?.footer;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 space-y-6">
      <Breadcrumbs items={[{ label: dict.nav.home, href: '/' }, { label: dict.nav.contact }]} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-5 p-6 bg-[#111D35] text-white space-y-4 border-b-4 border-[#D6AA48]">
          <div className="flex items-center gap-2 text-[#D6AA48] font-bold text-xs uppercase tracking-wider">
            <Building2 className="h-4 w-4" /> Central Office Desk
          </div>
          <h1 className="text-2xl font-bold">
            {cmsContact?.translation?.title || dict.nav.contact}
          </h1>
          <p className="text-sm text-slate-200 leading-relaxed">
            {cmsContact?.translation?.subtitle ||
              'Reach out to the Babar Community administration office for membership, welfare, scholarship, or event inquiries.'}
          </p>
          {cmsContact?.translation?.bodyHtml ? (
            <div
              className="prose prose-sm prose-invert max-w-none text-slate-200"
              dangerouslySetInnerHTML={{
                __html: sanitizeClientHtml(cmsContact.translation.bodyHtml),
              }}
            />
          ) : (
            cmsContact?.translation?.bodyMarkdown && (
              <p className="text-xs text-slate-300 whitespace-pre-line">
                {cmsContact.translation.bodyMarkdown}
              </p>
            )
          )}

          <div className="pt-4 border-t border-white/15 space-y-2.5 text-xs text-slate-200">
            {footerCfg?.contactAddress && (
              <div className="flex items-start gap-2">
                <MapPin className="h-4 w-4 text-[#D6AA48] shrink-0 mt-0.5" />
                <span>{footerCfg.contactAddress}</span>
              </div>
            )}
            {footerCfg?.contactEmail && (
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-[#D6AA48] shrink-0" />
                <a href={`mailto:${footerCfg.contactEmail}`} className="hover:underline">
                  {footerCfg.contactEmail}
                </a>
              </div>
            )}
            {footerCfg?.contactPhone && (
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-[#D6AA48] shrink-0" />
                <span>{footerCfg.contactPhone}</span>
              </div>
            )}
          </div>
        </Card>

        <Card className="lg:col-span-7 p-6 sm:p-8">
          <h2 className="text-lg font-bold text-[#111D35] mb-4">Send an Official Inquiry</h2>
          <ContactInquiryForm idPrefix="page-contact" includeCityField buttonVariant="primary" />
        </Card>
      </div>
    </div>
  );
}
