import type React from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  Compass,
  Droplets,
  FileText,
  GraduationCap,
  Heart,
  HeartHandshake,
  HelpCircle,
  Images,
  Info,
  Mail,
  MoreHorizontal,
  Newspaper,
  Radio,
  Shield,
  Users,
  Wifi,
} from 'lucide-react';
import { Dictionary } from '@/lib/i18n';

export type NavChild = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  responsiveClass?: string;
};

export type NavGroup = {
  key: string;
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  responsiveClass?: string;
  children?: NavChild[];
};

export function buildPrimaryNavGroups(dict: Dictionary, isAuthenticated: boolean): NavGroup[] {
  return [
    {
      key: 'about',
      href: '/about',
      label: dict.nav.about,
      icon: Info,
      children: [
        { href: '/about', label: dict.nav.aboutCommunity, icon: Info },
        { href: '/leadership', label: dict.nav.leadership, icon: Users },
        { href: '/news', label: dict.nav.news, icon: Newspaper },
        { href: '/faq', label: dict.nav.faq, icon: HelpCircle },
      ],
    },
    {
      key: 'community',
      href: '/community-directory',
      label: dict.nav.communityMenu,
      icon: Building2,
      children: [
        { href: '/community-directory', label: dict.nav.communityDirectory, icon: Building2 },
        { href: '/members-directory', label: dict.nav.members, icon: Users },
        { href: '/gallery', label: dict.nav.communityMediaGallery, icon: Images },
        {
          href: isAuthenticated ? '/matrimonial' : '/matrimonial-info',
          label: dict.nav.matrimonial,
          icon: Heart,
        },
        { href: '/contact', label: dict.nav.contact, icon: Mail },
      ],
    },
    {
      key: 'education-careers',
      href: '/students-education',
      label: dict.nav.educationMenu,
      icon: GraduationCap,
      children: [
        { href: '/students-education', label: dict.nav.students, icon: BookOpen },
        { href: '/scholarships', label: dict.nav.scholarships, icon: Award },
        { href: '/students-convention', label: dict.nav.convention, icon: GraduationCap },
        { href: '/jobs', label: dict.nav.jobs, icon: Briefcase },
        { href: '/careers', label: dict.nav.careerMentorship, icon: Compass },
      ],
    },
    {
      key: 'welfare',
      href: '/welfare',
      label: dict.nav.welfareMenu,
      icon: HeartHandshake,
      children: [
        { href: '/welfare', label: dict.nav.welfare, icon: HeartHandshake },
        { href: '/blood-donors', label: dict.nav.bloodDonors, icon: Droplets },
      ],
    },
    {
      key: 'events',
      href: '/events',
      label: dict.nav.events,
      icon: Calendar,
      children: [
        { href: '/events', label: dict.nav.upcomingEvents, icon: Calendar },
        { href: '/live', label: dict.nav.pastEvents, icon: Radio },
      ],
    },
    {
      key: 'more',
      href: '/privacy-policy',
      label: dict.nav.more,
      icon: MoreHorizontal,
      children: [
        { href: '/privacy-policy', label: dict.nav.privacy, icon: Shield },
        { href: '/terms', label: dict.nav.terms, icon: FileText },
        { href: '/offline', label: dict.nav.offlineMode, icon: Wifi },
      ],
    },
  ];
}
