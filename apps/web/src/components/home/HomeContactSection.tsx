'use client';

import React from 'react';
import Link from 'next/link';
import { Building2, Mail, MapPin, Phone } from 'lucide-react';
import { useApp } from '@/components/providers';
import { Button, Card } from '@/components/ui/primitives';
import { ContactInquiryForm } from '@/components/contact/ContactInquiryForm';

export function HomeContactSection({
  publicSettings,
}: {
  publicSettings?: Record<string, string>;
}) {
  const { dict } = useApp();

  const officeAddress = publicSettings?.office_address || publicSettings?.officeAddress;
  const contactEmail = publicSettings?.contact_email || publicSettings?.contactEmail;
  const contactPhone = publicSettings?.contact_phone || publicSettings?.contactPhone;

  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 space-y-5">
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#1A5C46]">
            {dict.nav.contact}
          </span>
          <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-[#111D35]">
            {dict.home.contactBannerTitle}
          </h2>
          <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
            {dict.home.contactBannerDesc}
          </p>

          <Card className="p-5 bg-white border-[#e5dfd0] space-y-3.5">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#111D35] text-[#F6CA6E]">
                <Building2 className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <div className="text-sm font-bold text-[#111D35]">
                  Babar Community Administration Office
                </div>
                <p className="text-xs text-[#475569] mt-0.5">
                  Verified membership desk, scholarship verification, social welfare review &amp; event coordination.
                </p>
              </div>
            </div>

            {officeAddress && (
              <div className="flex items-start gap-2.5 text-xs text-[#17243A] pt-2 border-t border-[#f1ecdf]">
                <MapPin className="h-4 w-4 text-[#237A5B] shrink-0 mt-0.5" />
                <span>{officeAddress}</span>
              </div>
            )}

            {contactEmail && (
              <div className="flex items-center gap-2.5 text-xs text-[#17243A]">
                <Mail className="h-4 w-4 text-[#237A5B] shrink-0" />
                <a href={`mailto:${contactEmail}`} className="hover:underline">
                  {contactEmail}
                </a>
              </div>
            )}

            {contactPhone && (
              <div className="flex items-center gap-2.5 text-xs text-[#17243A]">
                <Phone className="h-4 w-4 text-[#237A5B] shrink-0" />
                <span>{contactPhone}</span>
              </div>
            )}

            <div className="pt-2 flex flex-wrap gap-2">
              <Link href="/contact">
                <Button variant="outline" size="sm">
                  {dict.nav.contact}
                </Button>
              </Link>
              <Link href="/faq">
                <Button variant="ghost" size="sm">
                  {dict.nav.faq}
                </Button>
              </Link>
            </div>
          </Card>
        </div>

        <Card className="lg:col-span-7 p-6 sm:p-8 bg-white border-[#e5dfd0] shadow-xs">
          <ContactInquiryForm idPrefix="home-contact" buttonVariant="gold" />
        </Card>
      </div>
    </section>
  );
}
