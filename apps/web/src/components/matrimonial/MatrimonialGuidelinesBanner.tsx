'use client';

import React, { useState } from 'react';
import { ChevronDown, ShieldCheck } from 'lucide-react';
import { useApp } from '@/components/providers';

export function computeAgeFromDob(dobStr: string): number | null {
  if (!dobStr) return null;
  const dob = new Date(dobStr);
  if (Number.isNaN(dob.getTime())) return null;
  const today = new Date();
  if (dob > today) return null;
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
  return age;
}

const RULES: Record<'en' | 'gu' | 'hi', { title: string; items: string[] }> = {
  en: {
    title: 'Matrimonial Rules & Guidelines',
    items: [
      'Only eligible adults can register (Minimum legal age: Bride 18+, Groom 21+).',
      'All submitted personal, educational, occupational, and family details must be genuine.',
      'All profiles and photographs require Matrimonial Committee verification before public display.',
      'Members must respect other members’ privacy and family dignity at all times.',
      'Contact details remain hidden by default and unlock only after mutual interest acceptance & consent.',
      'Interest requests and introductory notes must be respectful.',
      'Private chat becomes available strictly after mutual acceptance.',
      'Harassment, fake profiles, impersonation, and misuse are strictly prohibited.',
      'Members can report suspicious profiles, block conversations, or hide/delete their profile anytime.',
      'Babar Community provides verified introductions and does not guarantee marriage or compatibility.',
      'Committee administrators reserve the right to moderate, reject, or suspend profiles for policy violations.',
    ],
  },
  gu: {
    title: 'મેટ્રિમોનિયલ નિયમો અને માર્ગદર્શિકા',
    items: [
      'માત્ર પાત્ર પુખ્ત સભ્યો જ નોંધણી કરાવી શકે છે (કન્યા ૧૮+ વર્ષ, વર ૨૧+ વર્ષ).',
      'રજૂ કરેલી તમામ વ્યક્તિગત, શૈક્ષણિક, વ્યવસાયિક અને પારિવારિક માહિતી સાચી હોવી જોઈએ.',
      'દરેક પ્રોફાઇલ અને ફોટો જાહેર થતા પહેલા મેટ્રિમોનિયલ સમિતિની મંજૂરી જરૂરી છે.',
      'સભ્યોએ અન્ય પરિવારોની ગોપનીયતા અને ગૌરવનો આદર કરવો ફરજિયાત છે.',
      'સંપર્ક વિગતો ડિફોલ્ટ રૂપે ખાનગી રહે છે અને પરસ્પર સંમતિ પછી જ ખુલે છે.',
      'રસ મોકલતી વખતે સંદેશાઓ સભ્ય અને આદરપૂર્ણ હોવા જોઈએ.',
      'ખાનગી ચેટ માત્ર બંને પક્ષોની પરસ્પર સ્વીકૃતિ પછી જ ઉપલબ્ધ થશે.',
      'નકલી પ્રોફાઇલ, હેરાનગતિ અથવા દુરુપયોગ પર સખત પ્રતિબંધ છે.',
      'સભ્યો શંકાસ્પદ પ્રોફાઇલની જાણ કરી શકે છે અને પોતાની પ્રોફાઇલ છુપાવી કે ડિલીટ કરી શકે છે.',
      'સમાજ માત્ર ચકાસાયેલ પરિચય સેવા પૂરી પાડે છે; લગ્ન કે અનુકૂળતાની ખાતરી આપતું નથી.',
      'નિયમ ભંગ બદલ સમિતિ પ્રોફાઇલ રદ કે સસ્પેન્ડ કરવાનો અધિકાર ધરાવે છે.',
    ],
  },
  hi: {
    title: 'वैवाहिक नियम एवं दिशानिर्देश',
    items: [
      'केवल पात्र वयस्क ही पंजीकरण कर सकते हैं (वधू न्यूनतम 18 वर्ष, वर न्यूनतम 21 वर्ष)।',
      'प्रस्तुत सभी व्यक्तिगत, शैक्षणिक, व्यावसायिक और पारिवारिक विवरण सत्य होने चाहिए।',
      'सभी प्रोफ़ाइल और फ़ोटो सार्वजनिक होने से पहले समिति द्वारा सत्यापित किए जाते हैं।',
      'सदस्यों को अन्य परिवारों की गोपनीयता और सम्मान का पालन करना अनिवार्य है।',
      'संपर्क विवरण डिफ़ॉल्ट रूप से निजी रहते हैं और आपसी सहमति के बाद ही साझा होते हैं।',
      'रुचि अनुरोध और परिचय संदेश शालीन एवं सम्मानजनक होने चाहिए।',
      'निजी चैट केवल आपसी स्वीकृति के बाद ही सक्रिय होती है।',
      'उत्पीड़न, फर्जी प्रोफ़ाइल और दुरुपयोग पूरी तरह वर्जित हैं।',
      'सदस्य संदिग्ध प्रोफ़ाइल की रिपोर्ट कर सकते हैं और अपनी प्रोफ़ाइल छिपा या हटा सकते हैं।',
      'मंच केवल सत्यापित परिचय सुविधा प्रदान करता है और विवाह की गारंटी नहीं देता।',
      'नीति उल्लंघन पर व्यवस्थापक प्रोफ़ाइल को अस्वीकार या निलंबित कर सकते हैं।',
    ],
  },
};

export function MatrimonialGuidelinesBanner() {
  const { locale } = useApp();
  const [expanded, setExpanded] = useState(false);
  const content = RULES[locale] || RULES.en;

  return (
    <div className="mb-5 rounded-xl border border-[#D6A84B]/50 bg-white overflow-hidden shadow-xs">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-4 py-2.5 flex items-center justify-between gap-3 bg-[#101D35]/5 hover:bg-[#101D35]/8 transition-colors cursor-pointer text-left"
      >
        <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#101D35]">
          <ShieldCheck className="h-4 w-4 text-[#28745B] shrink-0" />
          <span>{content.title}</span>
          <span className="text-[11px] font-normal text-[#475569] hidden sm:inline">
            • Bride 18+ / Groom 21+ • Committee Verified • Mutual Match Chat
          </span>
        </div>
        <ChevronDown className={`h-4 w-4 text-[#101D35] transition-transform shrink-0 ${expanded ? 'rotate-180' : ''}`} />
      </button>

      {expanded && (
        <ul className="px-5 py-3.5 space-y-1.5 text-xs text-[#17243A] bg-white border-t border-[#efeae0] list-disc list-inside">
          {content.items.map((rule, idx) => (
            <li key={idx}>{rule}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
