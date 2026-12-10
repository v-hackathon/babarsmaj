'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import {
  Award,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  Compass,
  Droplets,
  GraduationCap,
  Heart,
  HeartHandshake,
  Images,
  Info,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '@/components/providers';
import { useAppMode } from '@/components/pwa/AppModeProvider';

export function ServicesBottomSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { dict, user } = useApp();
  const { isAppMode } = useAppMode();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const services = [
    {
      icon: Building2,
      title: dict.nav.communityDirectory,
      desc: dict.mobile.descInfo,
      href: '/community-directory',
      tone: 'bg-[#111D35]/10 text-[#111D35]',
    },
    {
      icon: Users,
      title: dict.nav.members,
      desc: dict.mobile.descMembers,
      href: '/members-directory',
      tone: 'bg-[#28745B]/15 text-[#28745B]',
    },
    {
      icon: Heart,
      title: dict.nav.matrimonial,
      desc: dict.mobile.descMatrimonial,
      href: user ? '/matrimonial' : '/matrimonial-info',
      tone: 'bg-[#D6A84B]/15 text-[#101D35]',
    },
    {
      icon: BookOpen,
      title: dict.nav.students,
      desc: dict.mobile.descEducation,
      href: '/students-education',
      tone: 'bg-[#172744]/10 text-[#172744]',
    },
    {
      icon: Award,
      title: dict.nav.scholarships,
      desc: dict.mobile.descScholarships,
      href: '/scholarships',
      tone: 'bg-[#101D35]/10 text-[#101D35]',
    },
    {
      icon: GraduationCap,
      title: dict.nav.convention,
      desc: dict.mobile.descConvention,
      href: '/students-convention',
      tone: 'bg-[#28745B]/15 text-[#28745B]',
    },
    {
      icon: Briefcase,
      title: dict.nav.jobs,
      desc: dict.mobile.descCareers,
      href: '/jobs',
      tone: 'bg-[#101D35]/10 text-[#101D35]',
    },
    {
      icon: Compass,
      title: dict.nav.careerMentorship,
      desc: dict.mobile.descCareers,
      href: '/careers',
      tone: 'bg-[#D6A84B]/15 text-[#101D35]',
    },
    {
      icon: HeartHandshake,
      title: dict.nav.welfare,
      desc: dict.mobile.descWelfare,
      href: '/welfare',
      tone: 'bg-[#28745B]/15 text-[#28745B]',
    },
    {
      icon: Droplets,
      title: dict.nav.bloodDonors,
      desc: dict.mobile.descBlood,
      href: '/blood-donors',
      tone: 'bg-red-100 text-red-800',
    },
    {
      icon: Calendar,
      title: dict.nav.events,
      desc: dict.mobile.descEvents,
      href: '/events',
      tone: 'bg-[#D6A84B]/15 text-[#101D35]',
    },
    {
      icon: Images,
      title: dict.nav.communityMediaGallery,
      desc: dict.mobile.descEvents,
      href: '/gallery',
      tone: 'bg-slate-100 text-[#17243A]',
    },
  ];

  const moreLinks = [
    { href: '/about', label: dict.nav.aboutCommunity },
    { href: '/about#history', label: dict.nav.history },
    { href: '/about#mission-vision', label: dict.nav.mission },
    { href: '/leadership', label: dict.nav.leadership },
    { href: '/news', label: dict.nav.news },
    { href: '/contact', label: dict.nav.contact },
    { href: '/faq', label: dict.nav.faq },
  ];

  return (
    <div
      className={`fixed inset-0 z-50 ${isAppMode ? '' : 'md:hidden '}flex items-end bg-black/50 backdrop-blur-[1px]`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={dict.mobile.servicesTitle}
    >
      <div
        className="w-full max-h-[84vh] overflow-y-auto rounded-t-2xl bg-white border-t-2 border-[#D6A84B] p-4 pb-safe-bottom animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-[#d6cfc0]" />
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#efeae0]">
          <div>
            <h2 className="text-lg font-bold text-[#101D35]">{dict.mobile.servicesTitle}</h2>
            <p className="text-xs text-[#475569]">{dict.mobile.servicesSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F7F6F2] text-[#101D35] cursor-pointer"
            aria-label={dict.mobile.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 pb-4">
          {services.map((svc) => {
            const Icon = svc.icon;
            return (
              <Link
                key={svc.href + svc.title}
                href={svc.href}
                onClick={onClose}
                className="flex items-center gap-3 rounded-xl border border-[#e5dfd0] bg-[#F7F6F2]/60 p-3 active:bg-[#efeae0] transition-colors"
              >
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${svc.tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#101D35] truncate">{svc.title}</div>
                  <div className="text-xs text-[#475569] line-clamp-1">{svc.desc}</div>
                </div>
              </Link>
            );
          })}
        </div>

        <div className="pt-3 border-t border-[#efeae0] pb-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#475569] mb-2 flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5" /> {dict.nav.more}
          </div>
          <div className="flex flex-wrap gap-2">
            {moreLinks.map((m) => (
              <Link
                key={m.href}
                href={m.href}
                onClick={onClose}
                className="rounded-lg border border-[#e5dfd0] bg-white px-3 py-1.5 text-xs font-semibold text-[#101D35] active:bg-[#efeae0]"
              >
                {m.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
