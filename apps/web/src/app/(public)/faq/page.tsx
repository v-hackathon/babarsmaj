'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, HelpCircle, Search } from 'lucide-react';
import { SupportedLocale } from '@babar/config';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Breadcrumbs, Button, Card, Input, Skeleton } from '@/components/ui/primitives';
import { HeroBanner } from '@/components/layout/HeroBanner';
import { sanitizeClientHtml } from '@/components/cms/RichTextEditor';

type FaqCategoryKey =
  | 'ALL'
  | 'REGISTRATION'
  | 'MEMBERSHIP'
  | 'SCHOLARSHIPS'
  | 'MATRIMONIAL'
  | 'EVENTS'
  | 'SECURITY';

interface LocalizedFaqItem {
  category: Exclude<FaqCategoryKey, 'ALL'>;
  en: { q: string; a: string };
  gu: { q: string; a: string };
  hi: { q: string; a: string };
}

const FAQ_CATEGORIES: Array<{
  key: FaqCategoryKey;
  en: string;
  gu: string;
  hi: string;
}> = [
  { key: 'ALL', en: 'All Topics', gu: 'બધા વિષયો', hi: 'सभी विषय' },
  { key: 'REGISTRATION', en: 'Registration', gu: 'નોંધણી', hi: 'पंजीकरण' },
  { key: 'MEMBERSHIP', en: 'Membership', gu: 'સભ્યપદ', hi: 'सदस्यता' },
  { key: 'SCHOLARSHIPS', en: 'Scholarships', gu: 'શિષ્યવૃત્તિ', hi: 'छात्रवृत्ति' },
  { key: 'MATRIMONIAL', en: 'Matrimonial', gu: 'મેટ્રિમોનિયલ', hi: 'मैट्रिमोनियल' },
  { key: 'EVENTS', en: 'Events', gu: 'કાર્યક્રમો', hi: 'कार्यक्रम' },
  { key: 'SECURITY', en: 'Account & Security', gu: 'ખાતું અને સુરક્ષા', hi: 'खाता एवं सुरक्षा' },
];

const DEFAULT_FAQS: LocalizedFaqItem[] = [
  {
    category: 'REGISTRATION',
    en: {
      q: 'How do I register as a member on Babar Community?',
      a: 'Open the Registration page, fill in your full name, email, mobile number, city chapter, and password (or use Google sign-in if enabled), then verify your email address via OTP.',
    },
    gu: {
      q: 'બાબર કોમ્યુનિટીમાં સભ્ય તરીકે નોંધણી કેવી રીતે કરવી?',
      a: 'રજિસ્ટ્રેશન પેજ પર તમારું નામ, ઈમેલ, મોબાઇલ, શહેર અને પાસવર્ડ ભરી OTP દ્વારા ઈમેલ ચકાસણી પૂર્ણ કરો.',
    },
    hi: {
      q: 'बाबर कम्युनिटी में सदस्य के रूप में पंजीकरण कैसे करें?',
      a: 'पंजीकरण पेज पर अपना पूरा नाम, ईमेल, मोबाइल नंबर, शहर और पासवर्ड भरें तथा OTP से ईमेल सत्यापित करें।',
    },
  },
  {
    category: 'MEMBERSHIP',
    en: {
      q: 'How is membership verified and what does it unlock?',
      a: 'Authorized city and central administrators review submitted member profiles before granting Verified status. Verified members unlock family profiles, member-only directory visibility controls, scholarship & welfare portals, and matrimonial access.',
    },
    gu: {
      q: 'સભ્યપદ કેવી રીતે ચકાસાય છે અને તેનાથી કઈ સુવિધાઓ મળે છે?',
      a: 'શહેર અને કેન્દ્રીય સંચાલકો પ્રોફાઇલની સમીક્ષા બાદ ચકાસાયેલ (Verified) દરજ્જો આપે છે, જેનાથી પરિવાર પ્રોફાઇલ, શિષ્યવૃત્તિ, કલ્યાણ અને મેટ્રિમોનિયલ સેવાઓ ખુલે છે.',
    },
    hi: {
      q: 'सदस्यता कैसे सत्यापित होती है और इससे क्या सुविधाएं मिलती हैं?',
      a: 'शहर एवं केंद्रीय प्रशासक प्रोफ़ाइल की समीक्षा करके सत्यापन प्रदान करते हैं, जिससे परिवार प्रोफ़ाइल, छात्रवृत्ति, कल्याण और मैट्रिमोनियल सेवाएं खुलती हैं।',
    },
  },
  {
    category: 'SCHOLARSHIPS',
    en: {
      q: 'Who can apply for student scholarships and how do documents stay private?',
      a: 'Verified Babar Samaj students enrolled in recognized school, college, or professional courses can apply on the Scholarships portal. Uploaded marksheets and income certificates are stored privately and viewable only by Education Committee reviewers.',
    },
    gu: {
      q: 'શિષ્યવૃત્તિ માટે કોણ અરજી કરી શકે અને દસ્તાવેજો કેવી રીતે સુરક્ષિત રહે છે?',
      a: 'માન્ય શાળા કે કોલેજમાં અભ્યાસ કરતા ચકાસાયેલા વિદ્યાર્થીઓ અરજી કરી શકે છે. અપલોડ કરેલી માર્કશીટ અને આવકના દસ્તાવેજો સંપૂર્ણપણે ખાનગી રહે છે.',
    },
    hi: {
      q: 'छात्रवृत्ति के लिए कौन आवेदन कर सकता है और दस्तावेज कैसे सुरक्षित रहते हैं?',
      a: 'मान्यता प्राप्त स्कूल या कॉलेज के सत्यापित छात्र आवेदन कर सकते हैं। अपलोड की गई मार्कशीट और आय प्रमाण पत्र केवल अधिकृत समिति द्वारा ही देखे जाते हैं।',
    },
  },
  {
    category: 'MATRIMONIAL',
    en: {
      q: 'How does Matrimonial moderation and biodata privacy work?',
      a: 'All matrimonial profiles require adult verification (18+ for Bride, 21+ for Groom) and committee moderation before appearing to signed-in members. Profiles are never publicly indexed, and contact sharing requires mutual interest acceptance. Biodata PDFs are downloadable in Gujarati, Hindi, and English.',
    },
    gu: {
      q: 'મેટ્રિમોનિયલ મોડરેશન અને બાયોડેટા પ્રાઇવસી કેવી રીતે કામ કરે છે?',
      a: 'દરેક પ્રોફાઇલ પુખ્ત વય અને સમિતિની મંજૂરી પછી જ લોગિન થયેલ સભ્યોને દેખાય છે. પરસ્પર રસ સ્વીકાર્યા પછી જ સંપર્ક શેર થાય છે અને ગુજરાતી, હિન્દી, અંગ્રેજીમાં બાયોડેટા PDF ડાઉનલોડ થાય છે.',
    },
    hi: {
      q: 'मैट्रिमोनियल मॉडरेशन और बायोडाटा गोपनीयता कैसे काम करती है?',
      a: 'प्रत्येक प्रोफ़ाइल वयस्क सत्यापन और समिति की स्वीकृति के बाद ही दिखती है। आपसी रुचि स्वीकार होने पर ही संपर्क साझा होता है तथा गुजराती, हिंदी व अंग्रेजी में बायोडाटा PDF उपलब्ध है।',
    },
  },
  {
    category: 'EVENTS',
    en: {
      q: 'How do I register for Events or Students’ Conventions and get my QR Pass?',
      a: 'Visit Upcoming Events or Students’ Convention, sign in as a member, and click Register. Confirmed registrations generate a digital QR entry pass inside your Member Dashboard.',
    },
    gu: {
      q: 'કાર્યક્રમો કે વિદ્યાર્થી અધિવેશનમાં નોંધણી અને QR પાસ કેવી રીતે મેળવવો?',
      a: 'આગામી કાર્યક્રમો અથવા વિદ્યાર્થી અધિવેશન પેજ પર લોગિન કરી રજિસ્ટર કરો. પુષ્ટિ બાદ મેમ્બર ડેશબોર્ડમાં ડિજિટલ QR પાસ મળી જશે.',
    },
    hi: {
      q: 'कार्यक्रम या विद्यार्थी अधिवेशन में पंजीकरण व QR पास कैसे प्राप्त करें?',
      a: 'आगामी कार्यक्रम या विद्यार्थी अधिवेशन पेज पर लॉगिन करके पंजीकरण करें। पुष्टि के बाद आपके मेंबर डैशबोर्ड में डिजिटल QR पास बन जाता है।',
    },
  },
  {
    category: 'SECURITY',
    en: {
      q: 'How are my password, personal phone number, and welfare records protected?',
      a: 'Passwords are encrypted with secure hashing, private directory fields honor per-member visibility toggles, blood donor phone numbers are never publicly listed, and welfare applications are scoped strictly to authorized Welfare Committee administrators.',
    },
    gu: {
      q: 'મારો પાસવર્ડ, ફોન નંબર અને કલ્યાણ અરજીની વિગતો કેવી રીતે સુરક્ષિત રહે છે?',
      a: 'પાસવર્ડ એન્ક્રિપ્ટેડ રહે છે, ડિરેક્ટરીમાં પ્રાઇવસી સેટિંગ મુજબ માહિતી દેખાય છે અને રક્તદાતા કે કલ્યાણ સહાયની ખાનગી વિગતો ક્યારેય જાહેર કરાતી નથી.',
    },
    hi: {
      q: 'मेरा पासवर्ड, फोन नंबर और कल्याण विवरण कैसे सुरक्षित रहते हैं?',
      a: 'पासवर्ड एन्क्रिप्टेड रहते हैं, डायरेक्टरी आपकी गोपनीयता सेटिंग का पालन करती है, और रक्तदाता व कल्याण आवेदन के निजी विवरण सार्वजनिक नहीं होते।',
    },
  },
];

export default function FaqPage() {
  const { locale, dict } = useApp();
  const [selectedCat, setSelectedCat] = useState<FaqCategoryKey>('ALL');
  const [search, setSearch] = useState('');
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  const { data: cmsFaq, isLoading } = useQuery({
    queryKey: ['cms-page', 'faq', locale],
    queryFn: () => apiFetch<any>(`/cms/pages/faq?locale=${locale}`).catch(() => null),
  });

  const loc: SupportedLocale = locale === 'gu' || locale === 'hi' ? locale : 'en';

  const filteredFaqs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return DEFAULT_FAQS.filter((item) => {
      if (selectedCat !== 'ALL' && item.category !== selectedCat) return false;
      if (!q) return true;
      const localized = item[loc];
      return (
        localized.q.toLowerCase().includes(q) ||
        localized.a.toLowerCase().includes(q) ||
        item.en.q.toLowerCase().includes(q)
      );
    });
  }, [selectedCat, search, loc]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 space-y-8">
      <Breadcrumbs items={[{ label: dict.nav.home, href: '/' }, { label: dict.nav.faq }]} />

      <HeroBanner
        eyebrow={<Badge tone="gold">{dict.brand.trustLabel}</Badge>}
        icon={<HelpCircle className="h-7 w-7 text-[#D6AD4B]" />}
        title={cmsFaq?.translation?.title || dict.nav.faq}
        description={
          cmsFaq?.translation?.subtitle ||
          (loc === 'gu'
            ? 'સભ્યપદ, નોંધણી, શિષ્યવૃત્તિ, મેટ્રિમોનિયલ, કાર્યક્રમો અને ખાતાની સુરક્ષા અંગેના મુખ્ય પ્રશ્નોના જવાબ.'
            : loc === 'hi'
              ? 'पंजीकरण, सदस्यता, छात्रवृत्ति, मैट्रिमोनियल, कार्यक्रम और खाता सुरक्षा से जुड़े प्रमुख प्रश्नों के उत्तर।'
              : 'Clear answers covering member registration, verification, scholarships, matrimonial privacy, events, and account security.')
        }
        visual={{
          category: 'education',
          alt: dict.nav.faq,
          caption: dict.brand.tagline,
        }}
        actions={
          <Link href="/contact">
            <Button size="sm" variant="gold">
              {dict.nav.contact}
            </Button>
          </Link>
        }
      />

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      ) : (
        <>
          {cmsFaq?.translation?.bodyHtml ? (
            <Card className="p-6 sm:p-8">
              <div
                className="prose prose-sm sm:prose-base max-w-none text-[#202938] leading-relaxed [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-[#101E38] [&_ul]:list-disc [&_ul]:pl-5"
                dangerouslySetInnerHTML={{
                  __html: sanitizeClientHtml(cmsFaq.translation.bodyHtml),
                }}
              />
            </Card>
          ) : (
            cmsFaq?.translation?.bodyMarkdown && (
              <Card className="p-5 bg-white text-sm text-[#17243A] whitespace-pre-line border-[#D6AD4B]/40">
                {cmsFaq.translation.bodyMarkdown}
              </Card>
            )
          )}

          {/* Filter & Search Bar */}
          <div className="space-y-4">
            <div className="relative max-w-md">
              <Search className="h-4 w-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  loc === 'gu'
                    ? 'પ્રશ્નો શોધો...'
                    : loc === 'hi'
                      ? 'प्रश्न खोजें...'
                      : 'Search questions...'
                }
                className="pl-10"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {FAQ_CATEGORIES.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => {
                    setSelectedCat(cat.key);
                    setOpenIdx(0);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                    selectedCat === cat.key
                      ? 'bg-[#101E38] text-[#D6AD4B] border-[#101E38]'
                      : 'bg-white text-[#17243A] border-[#e5dfd0] hover:border-[#D6AD4B]'
                  }`}
                >
                  {cat[loc]}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {filteredFaqs.map((item, i) => {
              const isOpen = openIdx === i;
              const content = item[loc];
              const catLabel = FAQ_CATEGORIES.find((c) => c.key === item.category)?.[loc];
              return (
                <Card key={item.category + i} className="overflow-hidden border-[#e5dfd0]">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIdx(isOpen ? null : i)}
                    className="w-full p-5 text-left flex items-center justify-between gap-4 hover:bg-[#F7F6F1]/70 transition-colors cursor-pointer"
                  >
                    <div className="space-y-1">
                      <Badge tone="navy">{catLabel}</Badge>
                      <h2 className="text-base font-bold text-[#101E38]">{content.q}</h2>
                    </div>
                    <ChevronDown
                      className={`h-5 w-5 text-[#475569] shrink-0 transition-transform ${
                        isOpen ? 'rotate-180 text-[#101E38]' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-5 pt-1 text-sm text-[#475569] leading-relaxed border-t border-[#f1ecdf]">
                      {content.a}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
