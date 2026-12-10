import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import {
  AiKnowledgeCategory,
  AiKnowledgeSourceType,
  AuthUserSummary,
} from '@babar/shared-types';
import { ContentStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import { AiSecurityService } from './ai-security.service';
import { extractTextFromPdfBuffer } from './ai-pdf.util';

export interface IndexedKnowledgeDocument {
  id: string;
  origin: 'KB' | 'CMS_PAGE' | 'CMS_ANNOUNCEMENT' | 'EVENT' | 'SCHOLARSHIP' | 'JOB' | 'DONATION' | 'LEADERSHIP';
  category: AiKnowledgeCategory;
  titleEn: string;
  titleGu: string;
  titleHi: string;
  bodyEn: string;
  bodyGu: string;
  bodyHi: string;
  keywords: string;
  sourceUrl: string;
  sourceTitle: string;
  priority: number;
}

interface DefaultKbSeedItem {
  slug: string;
  sourceType: AiKnowledgeSourceType;
  category: AiKnowledgeCategory;
  questionEn: string;
  questionGu: string;
  questionHi: string;
  answerEn: string;
  answerGu: string;
  answerHi: string;
  keywords: string;
  sourceUrl: string;
  sourceTitle: string;
  priority: number;
}

const DEFAULT_KB_ITEMS: DefaultKbSeedItem[] = [
  {
    slug: 'kb-about-babar-community',
    sourceType: 'COMMUNITY_INFO',
    category: 'ABOUT',
    questionEn: 'What is Babar Community and what is its mission?',
    questionGu: 'બાબર કોમ્યુનિટી શું છે અને તેનો હેતુ શું છે?',
    questionHi: 'बाबर कम्युनिटी क्या है और इसका उद्देश्य क्या है?',
    answerEn:
      'Babar Community is an official unified digital platform serving community members and families across cities. Our mission is to connect members through verified membership, matrimonial services, career & job opportunities, student scholarships, social welfare assistance, blood donor coordination, conventions, and transparent governance.',
    answerGu:
      'બાબર કોમ્યુનિટી વિવિધ શહેરોમાં રહેતા સમાજના સભ્યો અને પરિવારોને જોડતું સત્તાવાર ડિજિટલ પ્લેટફોર્મ છે. તેનો મુખ્ય હેતુ ચકાસાયેલ સભ્યપદ, મેટ્રિમોનિયલ સેવાઓ, નોકરી અને કારકિર્દી, વિદ્યાર્થી શિષ્યવૃત્તિ, સામાજિક કલ્યાણ સહાય, રક્તદાન, સંમેલનો અને પારદર્શક સંચાલન પૂરું પાડવાનો છે.',
    answerHi:
      'बाबर कम्युनिटी विभिन्न शहरों में रहने वाले समाज के सदस्यों और परिवारों को जोड़ने वाला एक आधिकारिक डिजिटल मंच है। इसका उद्देश्य सत्यापित सदस्यता, मैट्रिमोनियल सेवाएँ, नौकरी और करियर, छात्र छात्रवृत्ति, सामाजिक कल्याण सहायता, रक्तदान और सामुदायिक आयोजनों के माध्यम से समाज को सशक्त बनाना है।',
    keywords: 'babar samaj community about mission history vision goal introduction પરિચય હેતુ परिचय उद्देश्य',
    sourceUrl: '/about',
    sourceTitle: 'About Babar Community',
    priority: 100,
  },
  {
    slug: 'kb-leadership-city-admins',
    sourceType: 'COMMUNITY_INFO',
    category: 'CITIES_ADMIN',
    questionEn: 'Who are the Main Website Administrator and City-wise Website Administrators?',
    questionGu: 'મુખ્ય વેબસાઇટ એડમિનિસ્ટ્રેટર અને શહેર મુજબ વેબસાઇટ એડમિનિસ્ટ્રેટર કોણ છે?',
    questionHi: 'मुख्य वेबसाइट प्रशासक और शहर-वार वेबसाइट प्रशासक कौन हैं?',
    answerEn:
      'Babar Community operates through a Main Website Administrator overseeing platform-wide governance alongside City Website Administrators for configured cities such as Rajkot, Ahmedabad, Surat, Vadodara, and other cities. Each city admin manages city operations, member verification, and local events. You can view the active real administrators on the Community Leadership & City-wise Administration page.',
    answerGu:
      'બાબર કોમ્યુનિટીમાં સમગ્ર પ્લેટફોર્મનું સંચાલન કરતા મુખ્ય વેબસાઇટ એડમિનિસ્ટ્રેટર તેમજ રાજકોટ, અમદાવાદ, સુરત, વડોદરા અને અન્ય શહેરોના સિટી વેબસાઇટ એડમિનિસ્ટ્રેટર કાર્યરત છે. તમે સત્તાવાર લીડરશિપ પેજ પર સક્રિય એડમિનિસ્ટ્રેટરની વિગતો જોઈ શકો છો.',
    answerHi:
      'बाबर कम्युनिटी में पूरे प्लेटफॉर्म की देखरेख करने वाले मुख्य वेबसाइट प्रशासक और राजकोट, अहमदाबाद, सूरत, वडोदरा जैसे शहरों के लिए सिटी वेबसाइट प्रशासक कार्य करते हैं। आप लीडरशिप पेज पर सक्रिय प्रशासकों की जानकारी देख सकते हैं।',
    keywords: 'leadership city admin main website administrator rajkot ahmedabad surat vadodara team લીડરશિપ શહેર એડમિન नेतृत्व प्रशासक',
    sourceUrl: '/leadership',
    sourceTitle: 'City-wise Website Administration & Leadership',
    priority: 95,
  },
  {
    slug: 'kb-member-registration-verification',
    sourceType: 'FAQ',
    category: 'MEMBERSHIP',
    questionEn: 'How do I register as a member, log in, and verify my profile?',
    questionGu: 'સભ્ય તરીકે રજિસ્ટ્રેશન, લોગિન અને પ્રોફાઇલ વેરિફિકેશન કેવી રીતે કરવું?',
    questionHi: 'सदस्य के रूप में पंजीकरण, लॉगिन और प्रोफ़ाइल सत्यापन कैसे करें?',
    answerEn:
      'You can register via the Registration page by submitting your name, email/mobile, city, and community details (if public registration is enabled in admin settings). After signing in through the Login page (email/password or configured Google/OTP options), complete your Member Profile and submit verification details for admin approval. Verified members unlock full access to Member Dashboard services.',
    answerGu:
      'તમે રજિસ્ટ્રેશન પેજ પર તમારું નામ, ઈમેલ/મોબાઇલ, શહેર અને જરૂરી વિગતો ભરીને સભ્ય તરીકે નોંધણી કરી શકો છો. લોગિન કર્યા પછી મેમ્બર ડેશબોર્ડમાં પ્રોફાઇલ પૂર્ણ કરી એડમિન વેરિફિકેશન માટે સબમિટ કરો. વેરિફિકેશન બાદ તમામ સભ્ય સેવાઓ ઉપલબ્ધ થશે.',
    answerHi:
      'आप पंजीकरण पेज पर अपना नाम, ईमेल/मोबाइल, शहर और विवरण भरकर पंजीकरण कर सकते हैं। लॉगिन पेज से साइन इन करने के बाद अपने मेंबर डैशबोर्ड में प्रोफ़ाइल पूरा करें और एडमिन सत्यापन के लिए सबमिट करें।',
    keywords: 'register registration signup login signin password forgot otp profile verification member number નોંધણી રજિસ્ટ્રેશન લોગિન વેરિફિકેશન पंजीकरण लॉगिन सत्यापन',
    sourceUrl: '/register',
    sourceTitle: 'Member Registration & Verification',
    priority: 96,
  },
  {
    slug: 'kb-family-management',
    sourceType: 'FAQ',
    category: 'MEMBERSHIP',
    questionEn: 'How does Family Management work for members?',
    questionGu: 'સભ્યો માટે ફેમિલી મેનેજમેન્ટ કેવી રીતે કાર્ય કરે છે?',
    questionHi: 'सदस्यों के लिए परिवार प्रबंधन (फैमिली मैनेजमेंट) कैसे काम करता है?',
    answerEn:
      'Verified members can create or manage their Family Profile from the Member Dashboard -> Family section, adding family members (spouse, children, parents, siblings) with relationship details while preserving member privacy controls.',
    answerGu:
      'ચકાસાયેલ સભ્યો મેમ્બર ડેશબોર્ડના ફેમિલી વિભાગમાંથી પોતાનો પરિવાર પ્રોફાઇલ બનાવી શકે છે અને પત્ની, બાળકો, માતાપિતા કે ભાઈ-બહેનની વિગતો પ્રાઇવસી નિયંત્રણ સાથે ઉમેરી શકે છે.',
    answerHi:
      'सत्यापित सदस्य अपने मेंबर डैशबोर्ड के फैमिली सेक्शन से परिवार प्रोफ़ाइल बना सकते हैं और गोपनीयता नियंत्रण के साथ परिवार के सदस्यों का विवरण जोड़ सकते हैं।',
    keywords: 'family member profile household head spouse children parents કુટુંબ પરિવાર ફેમિલી परिवार',
    sourceUrl: '/dashboard',
    sourceTitle: 'Member Dashboard & Family Profile',
    priority: 82,
  },
  {
    slug: 'kb-matrimonial-portal',
    sourceType: 'FAQ',
    category: 'MATRIMONIAL',
    questionEn: 'How does the Babar Community Matrimonial portal work and what are the guidelines?',
    questionGu: 'બાબર કોમ્યુનિટી મેટ્રિમોનિયલ પોર્ટલ કેવી રીતે કાર્ય કરે છે અને તેના નિયમો શું છે?',
    questionHi: 'बाबर कम्युनिटी मैट्रिमोनियल पोर्टल कैसे काम करता है और इसके नियम क्या हैं?',
    answerEn:
      'The Matrimonial portal connects verified Babar Community families with moderated bride and groom profiles. To maintain safety and trust, matrimonial profiles and photos undergo moderation review before appearing publicly, and private contact or chat features require authenticated member access and mutual interest acceptance. Individual phone numbers or personal contact details are never shared by this assistant.',
    answerGu:
      'મેટ્રિમોનિયલ પોર્ટલ ચકાસાયેલા બાબર પરિવારોને સુરક્ષિત અને મોડરેટેડ વર-કન્યા પ્રોફાઇલ સાથે જોડે છે. તમામ પ્રોફાઇલ અને ફોટા એડમિન મંજૂરી બાદ દેખાય છે અને પ્રાઇવેટ સંપર્ક માટે સભ્ય લોગિન તથા પરસ્પર મંજૂરી જરૂરી છે.',
    answerHi:
      'मैट्रिमोनियल पोर्टल सत्यापित बाबर समाज के परिवारों को मॉडरेटेड वर-वधू प्रोफ़ाइल से जोड़ता है। सुरक्षा हेतु प्रोफ़ाइल व फ़ोटो की समीक्षा के बाद ही वे प्रकाशित होते हैं, और संपर्क हेतु लॉगिन व आपसी सहमति आवश्यक है।',
    keywords: 'matrimonial marriage bride groom rishta bio data guidelines privacy મેટ્રિમોનિયલ લગ્ન વર કન્યા मैट्रिमोनियल विवाह रिश्ता',
    sourceUrl: '/matrimonial',
    sourceTitle: 'Babar Community Matrimonial Portal',
    priority: 94,
  },
  {
    slug: 'kb-jobs-careers',
    sourceType: 'FAQ',
    category: 'JOBS',
    questionEn: 'How do job seekers apply and how do employers post jobs?',
    questionGu: 'નોકરી શોધનારા અરજી કેવી રીતે કરી શકે અને એમ્પ્લોયર જોબ કેવી રીતે પોસ્ટ કરી શકે?',
    questionHi: 'नौकरी चाहने वाले आवेदन कैसे करें और नियोक्ता नौकरी कैसे पोस्ट करें?',
    answerEn:
      'Visit the Jobs & Careers portal (/jobs) to browse approved openings by city, category, or job type (Full-time, Part-time, Internship, Contract). Signed-in members can complete a candidate profile, upload a resume, and track applications in their dashboard. Verified members or employers can switch to the Hiring tab (/jobs?tab=hiring), get approved, post job listings (moderated by admins), and manage candidate applications.',
    answerGu:
      'નોકરી અને કારકિર્દી પોર્ટલ (/jobs) પર શહેર કે કેટેગરી મુજબ મંજૂર થયેલ નોકરીઓ જોઈ શકાય છે. લોગિન થયેલ સભ્યો રિઝ્યુમ અપલોડ કરીને અરજી કરી શકે છે અને સ્ટેટસ ટ્રેક કરી શકે છે. એમ્પ્લોયર્સ (/jobs?tab=hiring) પરથી રજિસ્ટર થઈ નોકરી પોસ્ટ કરી શકે છે.',
    answerHi:
      'जॉब्स एवं करियर पोर्टल (/jobs) पर आप शहर या श्रेणी के अनुसार नौकरी के अवसर देख सकते हैं। लॉगिन सदस्य रिज़्यूमे अपलोड करके आवेदन कर सकते हैं, और नियोक्ता (/jobs?tab=hiring) से पंजीकरण करके नौकरी पोस्ट कर सकते हैं।',
    keywords: 'jobs careers employment resume candidate employer hiring recruitment post job નોકરી જોબ કારકિર્દી એમ્પ્લોયર नौकरी करियर रोजगार',
    sourceUrl: '/jobs',
    sourceTitle: 'Jobs & Careers Portal',
    priority: 94,
  },
  {
    slug: 'kb-events-conventions',
    sourceType: 'FAQ',
    category: 'EVENTS',
    questionEn: 'How do community events, conventions, registration, and QR passes work?',
    questionGu: 'સમાજના કાર્યક્રમો, સંમેલન, રજિસ્ટ્રેશન અને QR પાસ કેવી રીતે કાર્ય કરે છે?',
    questionHi: 'सामुदायिक कार्यक्रम, सम्मेलन, पंजीकरण और QR पास कैसे काम करते हैं?',
    answerEn:
      'Upcoming community meetings, conventions, cultural programs, festivals, youth/women programs, and career workshops are published on the Events page (/events). Signed-in members can register online for open events before registration deadlines and receive digital registration codes / QR passes in their member dashboard.',
    answerGu:
      'આગામી સમાજના કાર્યક્રમો, સંમેલનો, સાંસ્કૃતિક ઉત્સવો અને વર્કશોપની વિગતો ઇવેન્ટ્સ પેજ (/events) પર પ્રકાશિત થાય છે. સભ્યો લોગિન કરીને ઓનલાઈન રજિસ્ટ્રેશન કરી શકે છે અને QR પાસ મેળવી શકે છે.',
    answerHi:
      'आगामी कार्यक्रम, सम्मेलन, सांस्कृतिक उत्सव और कार्यशालाओं का विवरण इवेंट्स पेज (/events) पर उपलब्ध रहता है। लॉगिन सदस्य ऑनलाइन पंजीकरण करके डिजिटल QR पास प्राप्त कर सकते हैं।',
    keywords: 'events convention gathering cultural festival workshop registration qr pass ઇવેન્ટ કાર્યક્રમ સંમેલન રજિસ્ટ્રેશન कार्यक्रम सम्मेलन',
    sourceUrl: '/events',
    sourceTitle: 'Community Events & Conventions',
    priority: 93,
  },
  {
    slug: 'kb-education-scholarships',
    sourceType: 'FAQ',
    category: 'SCHOLARSHIPS',
    questionEn: 'Who can apply for Babar Community scholarships and education support?',
    questionGu: 'બાબર કોમ્યુનિટી શિષ્યવૃત્તિ અને શૈક્ષણિક સહાય માટે કોણ અરજી કરી શકે છે?',
    questionHi: 'बाबर कम्युनिटी छात्रवृत्ति और शैक्षणिक सहायता के लिए कौन आवेदन कर सकता है?',
    answerEn:
      'Verified student members pursuing eligible school, college, or professional courses can browse active scholarship schemes on the Scholarships page (/scholarships), check each scheme’s published eligibility and deadline, and submit an application along with required academic records and supporting documents.',
    answerGu:
      'પાત્ર શાળા, કોલેજ અથવા વ્યવસાયિક અભ્યાસ કરતા ચકાસાયેલા વિદ્યાર્થી સભ્યો સ્કોલરશિપ પેજ (/scholarships) પર સક્રિય યોજનાઓ, પાત્રતા અને અંતિમ તારીખ જોઈને ઓનલાઈન અરજી કરી શકે છે.',
    answerHi:
      'पात्र स्कूल, कॉलेज या व्यावसायिक पाठ्यक्रमों के सत्यापित छात्र सदस्य छात्रवृत्ति पेज (/scholarships) पर सक्रिय योजनाएँ, पात्रता और अंतिम तिथि देखकर ऑनलाइन आवेदन कर सकते हैं।',
    keywords: 'scholarship education student mentorship academic marksheet apply eligibility શિષ્યવૃત્તિ સ્કોલરશિપ વિદ્યાર્થી શિક્ષણ छात्रवृत्ति शिक्षा',
    sourceUrl: '/scholarships',
    sourceTitle: 'Education & Scholarships',
    priority: 92,
  },
  {
    slug: 'kb-welfare-blood-donor',
    sourceType: 'FAQ',
    category: 'WELFARE',
    questionEn: 'How do Welfare Assistance, Medical Aid, and Blood Donor Support work?',
    questionGu: 'વેલ્ફેર સહાય, તબીબી મદદ અને રક્તદાન સહાય કેવી રીતે કાર્ય કરે છે?',
    questionHi: 'कल्याण सहायता, चिकित्सा मदद और रक्तदान सहायता कैसे काम करती है?',
    answerEn:
      'Babar Community provides Medical, Financial, Emergency, Education, Senior Citizen, and Family Support assistance through the Welfare portal (/welfare). Verified members can submit an assistance application with supporting documents, and our review committee processes it confidentially. Members can also participate in volunteer programs and emergency blood donor support.',
    answerGu:
      'બાબર કોમ્યુનિટી વેલ્ફેર પોર્ટલ (/welfare) દ્વારા તબીબી, આર્થિક, તાત્કાલિક, શૈક્ષણિક, વરિષ્ઠ નાગરિક અને પરિવાર સહાય પૂરી પાડે છે. સભ્યો દસ્તાવેજો સાથે ગોપનીય અરજી સબમિટ કરી શકે છે. સ્વયંસેવક અને રક્તદાન સહાય પણ ઉપલબ્ધ છે.',
    answerHi:
      'बाबर कम्युनिटी कल्याण पोर्टल (/welfare) के माध्यम से चिकित्सा, आर्थिक, आपातकालीन, शैक्षणिक, वरिष्ठ नागरिक और परिवार सहायता प्रदान करती है। सत्यापित सदस्य गोपनीय रूप से आवेदन कर सकते हैं। स्वयंसेवक एवं रक्तदान सेवा भी उपलब्ध है।',
    keywords: 'welfare medical emergency assistance financial aid senior citizen volunteer blood donor વેલ્ફેર સહાય તબીબી રક્તદાન कल्याण सहायता रक्तदान',
    sourceUrl: '/welfare',
    sourceTitle: 'Social Welfare & Blood Donor Support',
    priority: 92,
  },
  {
    slug: 'kb-donations-transparency',
    sourceType: 'FAQ',
    category: 'DONATIONS',
    questionEn: 'How can I contribute to approved community donation campaigns?',
    questionGu: 'માન્ય સમાજ દાન અભિયાનમાં કેવી રીતે યોગદાન આપી શકાય?',
    questionHi: 'स्वीकृत सामुदायिक दान अभियानों में योगदान कैसे करें?',
    answerEn:
      'Public donation campaigns (education, medical welfare, conventions, and infrastructure) are listed on the Member Donations portal (/donations-portal) with campaign goals and descriptions. Personal donor details, receipts, and internal expense ledgers remain strictly private and audited.',
    answerGu:
      'જાહેર દાન અભિયાનો (શિક્ષણ, તબીબી કલ્યાણ, સંમેલન) મેમ્બર ડોનેશન પોર્ટલ (/donations-portal) પર પ્રદર્શિત છે. વ્યક્તિગત દાતાની વિગતો અને આંતરિક હિસાબો સંપૂર્ણપણે ગોપનીય રહે છે.',
    answerHi:
      'सार्वजनिक दान अभियान (शिक्षा, चिकित्सा कल्याण, सम्मेलन आदि) मेंबर डोनेशन पोर्टल (/donations-portal) पर देखे जा सकते हैं। व्यक्तिगत दाता विवरण और आंतरिक वित्तीय खाते पूर्णतः गोपनीय रहते हैं।',
    keywords: 'donate donation charity campaign fund contribution દાન ડોનેશન ફાળો दान सहयोग',
    sourceUrl: '/donations-portal',
    sourceTitle: 'Community Donations',
    priority: 85,
  },
  {
    slug: 'kb-gallery-live-events',
    sourceType: 'FAQ',
    category: 'GALLERY',
    questionEn: 'Where can I view community photo galleries, albums, and live event highlights?',
    questionGu: 'સમાજની ફોટો ગેલેરી, આલ્બમ અને લાઇવ ઇવેન્ટ્સ ક્યાં જોઈ શકાય?',
    questionHi: 'समाज की फोटो गैलरी, एल्बम और लाइव इवेंट्स कहाँ देख सकते हैं?',
    answerEn:
      'Visit the Gallery page (/gallery) to explore official photo albums, videos, cultural highlights, and published live event streams curated by Babar Community media administrators.',
    answerGu:
      'સમાજના સત્તાવાર ફોટો આલ્બમ, વિડિયો અને લાઇવ ઇવેન્ટ્સની ઝલક જોવા માટે ગેલેરી પેજ (/gallery) ની મુલાકાત લો.',
    answerHi:
      'समाज के आधिकारिक फोटो एल्बम, वीडियो और लाइव इवेंट्स देखने के लिए गैलरी पेज (/gallery) पर जाएँ।',
    keywords: 'gallery photos albums videos live events streaming ગેલેરી ફોટા વિડિયો લાઇવ गैलरी फोटो वीडियो',
    sourceUrl: '/gallery',
    sourceTitle: 'Community Gallery & Live Events',
    priority: 80,
  },
  {
    slug: 'kb-contact-support',
    sourceType: 'COMMUNITY_INFO',
    category: 'GENERAL',
    questionEn: 'How do I contact Babar Community support or submit an inquiry?',
    questionGu: 'બાબર કોમ્યુનિટી સપોર્ટનો સંપર્ક કેવી રીતે કરવો અથવા પૂછપરછ કેવી રીતે મોકલવી?',
    questionHi: 'बाबर कम्युनिटी सपोर्ट से संपर्क या पूछताछ कैसे करें?',
    answerEn:
      'You can submit your inquiry anytime via the Contact page (/contact) or ask to escalate to human community support right inside this assistant. Official support operates Mon–Sat, 10:00 AM – 6:00 PM IST at support@babarcommunity.org.',
    answerGu:
      'તમે કોન્ટેક્ટ પેજ (/contact) દ્વારા તમારી પૂછપરછ મોકલી શકો છો અથવા આ જ આસિસ્ટન્ટમાંથી હ્યુમન સપોર્ટ રિક્વેસ્ટ સબમિટ કરી શકો છો. સત્તાવાર સપોર્ટ સોમ–શનિ, સવારે 10 થી સાંજે 6 (support@babarcommunity.org) ઉપલબ્ધ છે.',
    answerHi:
      'आप कॉन्टैक्ट पेज (/contact) के माध्यम से पूछताछ भेज सकते हैं या यहीं से मानव सहायता (Human Support) अनुरोध सबमिट कर सकते हैं। आधिकारिक सहायता सोम–शनि, सुबह 10 से शाम 6 बजे (support@babarcommunity.org) उपलब्ध है।',
    keywords: 'contact support helpdesk inquiry email phone address office hours સંપર્ક મદદ પૂછપરછ સપોર્ટ संपर्क सहायता मदद',
    sourceUrl: '/contact',
    sourceTitle: 'Contact & Community Support',
    priority: 90,
  },
  {
    slug: 'kb-privacy-security-guidelines',
    sourceType: 'FAQ',
    category: 'LEGAL_SUPPORT',
    questionEn: 'How does Babar Community protect member privacy and data security?',
    questionGu: 'બાબર કોમ્યુનિટી સભ્યોની પ્રાઇવસી અને ડેટા સુરક્ષા કેવી રીતે જાળવે છે?',
    questionHi: 'बाबर कम्युनिटी सदस्यों की गोपनीयता और डेटा सुरक्षा कैसे सुनिश्चित करती है?',
    answerEn:
      'Babar Community follows strict role-based access control and data minimization. Private emails, mobile numbers, residential addresses, resumes, matrimonial private profiles, financial records, and passwords/OTPs are never exposed publicly or to unauthorized users. Full terms and policies are published on our Privacy Policy (/privacy-policy) and Terms (/terms) pages.',
    answerGu:
      'બાબર કોમ્યુનિટી સખત પ્રાઇવસી અને સુરક્ષા નિયમોનું પાલન કરે છે. ખાનગી મોબાઇલ નંબર, ઈમેલ, સરનામું, રિઝ્યુમ અને નાણાકીય વિગતો ક્યારેય જાહેર કે અનધિકૃત વ્યક્તિને બતાવવામાં આવતી નથી.',
    answerHi:
      'बाबर कम्युनिटी सख्त गोपनीयता और सुरक्षा नियमों का पालन करती है। निजी फोन नंबर, ईमेल, पता, रिज़्यूमे और वित्तीय विवरण कभी सार्वजनिक रूप से साझा नहीं किए जाते।',
    keywords: 'privacy policy terms conditions security data protection rules disclaimer પ્રાઇવસી સુરક્ષા નિયમો ગોપનીયતા सुरक्षा नियम',
    sourceUrl: '/privacy-policy',
    sourceTitle: 'Privacy Policy & Security',
    priority: 82,
  },
];

@Injectable()
export class AiKnowledgeService implements OnModuleInit {
  private readonly logger = new Logger(AiKnowledgeService.name);
  private indexCache: IndexedKnowledgeDocument[] = [];
  private indexBuiltAt = 0;
  private readonly INDEX_TTL_MS = 60_000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly securityService: AiSecurityService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.ensureDefaultKnowledgeSeeded();
      await this.rebuildIndex(true);
    } catch (err) {
      this.logger.warn(`AI Knowledge init warning: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async ensureDefaultKnowledgeSeeded(): Promise<void> {
    const existingCount = await this.prisma.aiKnowledgeEntry.count();
    if (existingCount > 0) return;

    const now = new Date();
    for (const item of DEFAULT_KB_ITEMS) {
      await this.prisma.aiKnowledgeEntry.upsert({
        where: { slug: item.slug },
        update: {},
        create: {
          slug: item.slug,
          sourceType: item.sourceType,
          category: item.category,
          questionEn: item.questionEn,
          questionGu: item.questionGu,
          questionHi: item.questionHi,
          answerEn: item.answerEn,
          answerGu: item.answerGu,
          answerHi: item.answerHi,
          keywords: item.keywords,
          sourceUrl: item.sourceUrl,
          sourceTitle: item.sourceTitle,
          status: ContentStatus.PUBLISHED,
          priority: item.priority,
          publishedAt: now,
        },
      });
    }
  }

  async getIndexedDocuments(forceRefresh = false): Promise<IndexedKnowledgeDocument[]> {
    const now = Date.now();
    if (!forceRefresh && this.indexCache.length > 0 && now - this.indexBuiltAt < this.INDEX_TTL_MS) {
      return this.indexCache;
    }
    return this.rebuildIndex(forceRefresh);
  }

  async rebuildIndex(forceSeedCheck = false): Promise<IndexedKnowledgeDocument[]> {
    if (forceSeedCheck) {
      await this.ensureDefaultKnowledgeSeeded();
    }

    const docs: IndexedKnowledgeDocument[] = [];

    // 1. Published AI Knowledge Base entries (FAQs, PDFs, URLs, Community Info)
    const kbEntries = await this.prisma.aiKnowledgeEntry.findMany({
      where: { status: ContentStatus.PUBLISHED },
      orderBy: [{ priority: 'desc' }, { updatedAt: 'desc' }],
    });

    for (const entry of kbEntries) {
      const extraText = entry.extractedText ? ` ${entry.extractedText.slice(0, 4000)}` : '';
      docs.push({
        id: entry.id,
        origin: 'KB',
        category: (entry.category as AiKnowledgeCategory) || 'GENERAL',
        titleEn: entry.questionEn,
        titleGu: entry.questionGu || entry.questionEn,
        titleHi: entry.questionHi || entry.questionEn,
        bodyEn: `${entry.answerEn}${extraText}`.trim(),
        bodyGu: entry.answerGu || `${entry.answerEn}${extraText}`.trim(),
        bodyHi: entry.answerHi || `${entry.answerEn}${extraText}`.trim(),
        keywords: `${entry.keywords || ''} ${entry.sourceTitle || ''} ${entry.documentFileName || ''}`.trim(),
        sourceUrl: entry.sourceUrl || '/about',
        sourceTitle: entry.sourceTitle || entry.questionEn,
        priority: entry.priority,
      });
    }

    // 2. Live Published CMS Pages (excluding drafts/admin-only/future-scheduled content)
    try {
      const now = new Date();
      const pages = await this.prisma.page.findMany({
        where: {
          status: ContentStatus.PUBLISHED,
          OR: [{ scheduledAt: null }, { scheduledAt: { lte: now } }],
        },
        include: { translations: true },
        take: 40,
      });
      for (const page of pages) {
        const trEn = page.translations.find((t) => t.locale === 'en');
        const trGu = page.translations.find((t) => t.locale === 'gu');
        const trHi = page.translations.find((t) => t.locale === 'hi');
        if (!trEn && !trGu && !trHi) continue;

        const strip = (s?: string | null) =>
          (s || '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/[#*_`>]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 2000);

        const slug = page.slug === 'home' ? '/' : `/${page.slug.replace(/^\/+/, '')}`;
        docs.push({
          id: `cms-page-${page.id}`,
          origin: 'CMS_PAGE',
          category: 'ABOUT',
          titleEn: trEn?.title || trGu?.title || trHi?.title || page.slug,
          titleGu: trGu?.title || trEn?.title || page.slug,
          titleHi: trHi?.title || trEn?.title || page.slug,
          bodyEn: strip(trEn?.bodyMarkdown || trEn?.bodyHtml || trEn?.subtitle),
          bodyGu: strip(trGu?.bodyMarkdown || trGu?.bodyHtml || trEn?.bodyMarkdown),
          bodyHi: strip(trHi?.bodyMarkdown || trHi?.bodyHtml || trEn?.bodyMarkdown),
          keywords: `${page.slug} ${page.seoKeywords || ''} ${page.cityName || ''}`.trim(),
          sourceUrl: slug,
          sourceTitle: trEn?.title || page.slug,
          priority: 55,
        });
      }
    } catch (err) {
      this.logger.warn(`Failed indexing CMS Pages: ${err instanceof Error ? err.message : String(err)}`);
    }

    // 3. Live Published Announcements
    try {
      const now = new Date();
      const announcements = await this.prisma.announcement.findMany({
        where: {
          status: ContentStatus.PUBLISHED,
          AND: [
            { OR: [{ scheduledAt: null }, { scheduledAt: { lte: now } }] },
            { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
          ],
        },
        orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }],
        take: 15,
      });
      for (const ann of announcements) {
        docs.push({
          id: `cms-ann-${ann.id}`,
          origin: 'CMS_ANNOUNCEMENT',
          category: 'GENERAL',
          titleEn: ann.titleEn,
          titleGu: ann.titleGu || ann.titleEn,
          titleHi: ann.titleHi || ann.titleEn,
          bodyEn: ann.bodyEn.slice(0, 1200),
          bodyGu: (ann.bodyGu || ann.bodyEn).slice(0, 1200),
          bodyHi: (ann.bodyHi || ann.bodyEn).slice(0, 1200),
          keywords: `announcement news notice update ${ann.category} ${ann.cityName || ''} જાહેરાત સમાચાર सूचना समाचार`,
          sourceUrl: '/news',
          sourceTitle: ann.titleEn,
          priority: ann.isPinned ? 75 : 50,
        });
      }
    } catch (err) {
      this.logger.warn(`Failed indexing Announcements: ${err instanceof Error ? err.message : String(err)}`);
    }

    // 4. Live Published Events
    try {
      const events = await this.prisma.event.findMany({
        where: { status: 'PUBLISHED', deletedAt: null },
        orderBy: { startAt: 'desc' },
        take: 15,
      });
      for (const ev of events) {
        const dateStr = ev.startAt.toISOString().slice(0, 10);
        docs.push({
          id: `cms-event-${ev.id}`,
          origin: 'EVENT',
          category: 'EVENTS',
          titleEn: `${ev.title} (${ev.city}, ${dateStr})`,
          titleGu: `${ev.titleGu || ev.title} (${ev.city}, ${dateStr})`,
          titleHi: `${ev.titleHi || ev.title} (${ev.city}, ${dateStr})`,
          bodyEn: `${ev.description} Venue: ${ev.venue}, ${ev.city}. Date: ${dateStr}. Registration open: ${ev.isRegistrationOpen ? 'Yes' : 'Closed'}.`,
          bodyGu: `${ev.descriptionGu || ev.description} સ્થળ: ${ev.venue}, ${ev.city}. તારીખ: ${dateStr}. રજિસ્ટ્રેશન: ${ev.isRegistrationOpen ? 'ખુલ્લું' : 'બંધ'}.`,
          bodyHi: `${ev.descriptionHi || ev.description} स्थान: ${ev.venue}, ${ev.city}. तिथि: ${dateStr}. पंजीकरण: ${ev.isRegistrationOpen ? 'खुला' : 'बंद'}.`,
          keywords: `event ${ev.category} ${ev.city} ${ev.venue} ઇવેન્ટ કાર્યક્રમ कार्यक्रम`,
          sourceUrl: '/events',
          sourceTitle: ev.title,
          priority: 72,
        });
      }
    } catch (err) {
      this.logger.warn(`Failed indexing Events: ${err instanceof Error ? err.message : String(err)}`);
    }

    // 5. Active Scholarships
    try {
      const scholarships = await this.prisma.scholarship.findMany({
        where: { isActive: true },
        orderBy: { deadline: 'asc' },
        take: 15,
      });
      for (const sch of scholarships) {
        const deadlineStr = sch.deadline.toISOString().slice(0, 10);
        docs.push({
          id: `cms-sch-${sch.id}`,
          origin: 'SCHOLARSHIP',
          category: 'SCHOLARSHIPS',
          titleEn: `${sch.title} (Academic Year ${sch.academicYear})`,
          titleGu: `${sch.titleGu || sch.title} (${sch.academicYear})`,
          titleHi: `${sch.titleHi || sch.title} (${sch.academicYear})`,
          bodyEn: `${sch.description} Eligibility: ${sch.eligibility}. Amount per student: INR ${sch.amountPerStudent}. Deadline: ${deadlineStr}.`,
          bodyGu: `${sch.descriptionGu || sch.description} પાત્રતા: ${sch.eligibility}. સહાય: INR ${sch.amountPerStudent}. અંતિમ તારીખ: ${deadlineStr}.`,
          bodyHi: `${sch.descriptionHi || sch.description} पात्रता: ${sch.eligibility}. राशि: INR ${sch.amountPerStudent}. अंतिम तिथि: ${deadlineStr}.`,
          keywords: `scholarship student ${sch.code} ${sch.academicYear} સ્કોલરશિપ શિષ્યવૃત્તિ छात्रवृत्ति`,
          sourceUrl: '/scholarships',
          sourceTitle: sch.title,
          priority: 74,
        });
      }
    } catch (err) {
      this.logger.warn(`Failed indexing Scholarships: ${err instanceof Error ? err.message : String(err)}`);
    }

    // 6. Live Published Job Listings (public summary only; no private applicant info)
    try {
      const jobs = await this.prisma.jobListing.findMany({
        where: { status: 'PUBLISHED', deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 15,
      });
      for (const job of jobs) {
        docs.push({
          id: `cms-job-${job.id}`,
          origin: 'JOB',
          category: 'JOBS',
          titleEn: `${job.title} — ${job.companyName || 'Community Employer'} (${job.locationCity})`,
          titleGu: `${job.title} — ${job.companyName || 'કોમ્યુનિટી એમ્પ્લોયર'} (${job.locationCity})`,
          titleHi: `${job.title} — ${job.companyName || 'नियोक्ता'} (${job.locationCity})`,
          bodyEn: `Job Type: ${job.jobType}, Category: ${job.category}, City: ${job.locationCity}${job.isRemote ? ' (Remote available)' : ''}. ${job.description.slice(0, 600)}`,
          bodyGu: `નોકરી પ્રકાર: ${job.jobType}, શહેર: ${job.locationCity}. ${job.description.slice(0, 600)}`,
          bodyHi: `नौकरी प्रकार: ${job.jobType}, शहर: ${job.locationCity}. ${job.description.slice(0, 600)}`,
          keywords: `job vacancy career ${job.category} ${job.locationCity} ${job.skillsRequired || ''} નોકરી ભરતી नौकरी`,
          sourceUrl: '/jobs',
          sourceTitle: job.title,
          priority: 65,
        });
      }
    } catch (err) {
      this.logger.warn(`Failed indexing Jobs: ${err instanceof Error ? err.message : String(err)}`);
    }

    // 7. Public Donation Campaigns (no private donor records or internal expenses)
    try {
      const campaigns = await this.prisma.donationCampaign.findMany({
        where: { status: ContentStatus.PUBLISHED },
        take: 10,
      });
      for (const camp of campaigns) {
        docs.push({
          id: `cms-camp-${camp.id}`,
          origin: 'DONATION',
          category: 'DONATIONS',
          titleEn: camp.title,
          titleGu: camp.titleGu || camp.title,
          titleHi: camp.titleHi || camp.title,
          bodyEn: `${camp.description} Goal amount: INR ${camp.goalAmount}.`,
          bodyGu: `${camp.descriptionGu || camp.description} લક્ષ્ય રકમ: INR ${camp.goalAmount}.`,
          bodyHi: `${camp.descriptionHi || camp.description} लक्ष्य राशि: INR ${camp.goalAmount}.`,
          keywords: 'donation campaign charity fund દાન અભિયાન दान अभियान',
          sourceUrl: '/donations-portal',
          sourceTitle: camp.title,
          priority: 55,
        });
      }
    } catch (err) {
      this.logger.warn(`Failed indexing Donations: ${err instanceof Error ? err.message : String(err)}`);
    }

    // 8. Public Website Administrators (names, designations, cities, responsibilities ONLY — zero private emails/phones)
    try {
      const admins = await this.prisma.websiteAdmin.findMany({
        where: { isActive: true },
        include: { city: { select: { name: true, state: true } } },
        orderBy: [{ tier: 'asc' }, { sortOrder: 'asc' }],
        take: 30,
      });
      if (admins.length > 0) {
        const linesEn = admins.map(
          (a) =>
            `${a.fullName} — ${a.designationEn} (${a.city?.name || 'All Cities'})${a.responsibilityEn ? `: ${a.responsibilityEn}` : ''}`,
        );
        const linesGu = admins.map(
          (a) =>
            `${a.fullName} — ${a.designationGu || a.designationEn} (${a.city?.name || 'All Cities'})${a.responsibilityGu ? `: ${a.responsibilityGu}` : ''}`,
        );
        const linesHi = admins.map(
          (a) =>
            `${a.fullName} — ${a.designationHi || a.designationEn} (${a.city?.name || 'All Cities'})${a.responsibilityHi ? `: ${a.responsibilityHi}` : ''}`,
        );
        docs.push({
          id: 'cms-website-admins-directory',
          origin: 'LEADERSHIP',
          category: 'CITIES_ADMIN',
          titleEn: 'Active Babar Community Website Administrators (Main & City-wise)',
          titleGu: 'બાબર કોમ્યુનિટીના સક્રિય વેબસાઇટ એડમિનિસ્ટ્રેટર્સ (મુખ્ય અને શહેર મુજબ)',
          titleHi: 'बाबर कम्युनिटी के सक्रिय वेबसाइट प्रशासक (मुख्य व शहर-वार)',
          bodyEn: `Active Website Administrators: ${linesEn.join(' | ')}`,
          bodyGu: `સક્રિય વેબસાઇટ એડમિનિસ્ટ્રેટર્સ: ${linesGu.join(' | ')}`,
          bodyHi: `सक्रिय वेबसाइट प्रशासक: ${linesHi.join(' | ')}`,
          keywords: `website admin leadership ${admins.map((a) => `${a.fullName} ${a.city?.name || ''}`).join(' ')}`,
          sourceUrl: '/leadership',
          sourceTitle: 'City-wise Website Administration',
          priority: 97,
        });
      }
    } catch (err) {
      this.logger.warn(`Failed indexing WebsiteAdmins: ${err instanceof Error ? err.message : String(err)}`);
    }

    // 9. Published Community Leadership Office Bearers
    try {
      const bearers = this.prisma.leadershipProfile?.findMany
        ? await this.prisma.leadershipProfile.findMany({
            where: { status: ContentStatus.PUBLISHED, isPlaceholder: false },
            orderBy: { sortOrder: 'asc' },
            take: 30,
          })
        : [];
      if (bearers.length > 0) {
        const bEn = bearers.map((b) => `${b.fullName} — ${b.designationEn}${b.city ? ` (${b.city})` : ''}`);
        const bGu = bearers.map((b) => `${b.fullName} — ${b.designationGu || b.designationEn}${b.city ? ` (${b.city})` : ''}`);
        const bHi = bearers.map((b) => `${b.fullName} — ${b.designationHi || b.designationEn}${b.city ? ` (${b.city})` : ''}`);
        docs.push({
          id: 'cms-leadership-office-bearers',
          origin: 'LEADERSHIP',
          category: 'CITIES_ADMIN',
          titleEn: 'Official Babar Community Office Bearers & Leadership',
          titleGu: 'બાબર કોમ્યુનિટીના અધિકૃત હોદ્દેદારો અને નેતૃત્વ',
          titleHi: 'बाबर कम्युनिटी के आधिकारिक पदाधिकारी एवं नेतृत्व',
          bodyEn: `Verified Office Bearers: ${bEn.join(' | ')}`,
          bodyGu: `ચકાસાયેલ હોદ્દેદારો: ${bGu.join(' | ')}`,
          bodyHi: `सत्यापित पदाधिकारी: ${bHi.join(' | ')}`,
          keywords: `president vice president secretary treasurer office bearer leadership ${bearers.map((b) => b.fullName).join(' ')}`,
          sourceUrl: '/leadership',
          sourceTitle: 'Community Leadership',
          priority: 98,
        });
      }
    } catch (err) {
      this.logger.warn(`Failed indexing LeadershipProfile: ${err instanceof Error ? err.message : String(err)}`);
    }

    this.indexCache = docs;
    this.indexBuiltAt = Date.now();
    return docs;
  }

  async listAdminKnowledge(filters: {
    status?: string;
    category?: string;
    sourceType?: string;
    search?: string;
  }) {
    const where: Record<string, unknown> = {};
    if (filters.status && filters.status !== 'ALL') where.status = filters.status;
    if (filters.category && filters.category !== 'ALL') where.category = filters.category;
    if (filters.sourceType && filters.sourceType !== 'ALL') where.sourceType = filters.sourceType;
    if (filters.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { questionEn: { contains: q, mode: 'insensitive' } },
        { questionGu: { contains: q, mode: 'insensitive' } },
        { questionHi: { contains: q, mode: 'insensitive' } },
        { answerEn: { contains: q, mode: 'insensitive' } },
        { keywords: { contains: q, mode: 'insensitive' } },
      ];
    }

    const items = await this.prisma.aiKnowledgeEntry.findMany({
      where,
      orderBy: [{ priority: 'desc' }, { updatedAt: 'desc' }],
    });

    return { items };
  }

  async createKnowledgeEntry(
    actor: AuthUserSummary,
    dto: {
      sourceType?: AiKnowledgeSourceType;
      category: AiKnowledgeCategory;
      questionEn: string;
      questionGu?: string;
      questionHi?: string;
      answerEn: string;
      answerGu?: string;
      answerHi?: string;
      keywords?: string;
      sourceUrl?: string;
      sourceTitle?: string;
      documentFileName?: string;
      extractedText?: string;
      priority?: number;
      status?: ContentStatus;
    },
  ) {
    if (!dto.questionEn?.trim() || !dto.answerEn?.trim()) {
      throw new BadRequestException('English question/title and answer/content are required.');
    }

    const slugBase = dto.questionEn
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    const slug = `kb-${slugBase || 'entry'}-${Date.now().toString(36)}`;

    const targetStatus: ContentStatus =
      dto.status && ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PUBLISHED', 'ARCHIVED'].includes(dto.status)
        ? dto.status
        : ContentStatus.PUBLISHED;

    const cleanAnswerEn = this.securityService.sanitizeUntrustedDocument(dto.answerEn);
    const cleanExtracted = dto.extractedText
      ? this.securityService.sanitizeUntrustedDocument(dto.extractedText)
      : null;

    const entry = await this.prisma.aiKnowledgeEntry.create({
      data: {
        slug,
        sourceType: dto.sourceType || 'FAQ',
        category: dto.category || 'GENERAL',
        questionEn: dto.questionEn.trim(),
        questionGu: dto.questionGu?.trim() || null,
        questionHi: dto.questionHi?.trim() || null,
        answerEn: cleanAnswerEn,
        answerGu: dto.answerGu?.trim()
          ? this.securityService.sanitizeUntrustedDocument(dto.answerGu)
          : null,
        answerHi: dto.answerHi?.trim()
          ? this.securityService.sanitizeUntrustedDocument(dto.answerHi)
          : null,
        keywords: dto.keywords?.trim() || null,
        sourceUrl: dto.sourceUrl?.trim() || '/about',
        sourceTitle: dto.sourceTitle?.trim() || dto.questionEn.trim(),
        documentFileName: dto.documentFileName?.trim() || null,
        extractedText: cleanExtracted,
        status: targetStatus,
        priority: typeof dto.priority === 'number' ? Math.max(0, Math.min(200, dto.priority)) : 50,
        createdByUserId: actor.id,
        approvedByUserId:
          targetStatus === ContentStatus.APPROVED || targetStatus === ContentStatus.PUBLISHED
            ? actor.id
            : null,
        publishedAt: targetStatus === ContentStatus.PUBLISHED ? new Date() : null,
      },
    });

    await this.rebuildIndex();
    await this.auditService.log({
      actorId: actor.id,
      action: 'AI_KB_ENTRY_CREATED',
      entityType: 'AiKnowledgeEntry',
      entityId: entry.id,
      metadata: { category: entry.category, status: entry.status, sourceType: entry.sourceType },
    });

    return entry;
  }

  async updateKnowledgeEntry(
    actor: AuthUserSummary,
    id: string,
    dto: Partial<{
      sourceType: AiKnowledgeSourceType;
      category: AiKnowledgeCategory;
      questionEn: string;
      questionGu: string;
      questionHi: string;
      answerEn: string;
      answerGu: string;
      answerHi: string;
      keywords: string;
      sourceUrl: string;
      sourceTitle: string;
      extractedText: string;
      priority: number;
      status: ContentStatus;
    }>,
  ) {
    const existing = await this.prisma.aiKnowledgeEntry.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Knowledge base entry not found.');

    const nextStatus = dto.status || existing.status;
    const updated = await this.prisma.aiKnowledgeEntry.update({
      where: { id },
      data: {
        sourceType: dto.sourceType ?? existing.sourceType,
        category: dto.category ?? existing.category,
        questionEn: dto.questionEn !== undefined ? dto.questionEn.trim() : existing.questionEn,
        questionGu: dto.questionGu !== undefined ? dto.questionGu.trim() || null : existing.questionGu,
        questionHi: dto.questionHi !== undefined ? dto.questionHi.trim() || null : existing.questionHi,
        answerEn:
          dto.answerEn !== undefined
            ? this.securityService.sanitizeUntrustedDocument(dto.answerEn)
            : existing.answerEn,
        answerGu:
          dto.answerGu !== undefined
            ? dto.answerGu.trim()
              ? this.securityService.sanitizeUntrustedDocument(dto.answerGu)
              : null
            : existing.answerGu,
        answerHi:
          dto.answerHi !== undefined
            ? dto.answerHi.trim()
              ? this.securityService.sanitizeUntrustedDocument(dto.answerHi)
              : null
            : existing.answerHi,
        keywords: dto.keywords !== undefined ? dto.keywords.trim() || null : existing.keywords,
        sourceUrl: dto.sourceUrl !== undefined ? dto.sourceUrl.trim() || null : existing.sourceUrl,
        sourceTitle: dto.sourceTitle !== undefined ? dto.sourceTitle.trim() || null : existing.sourceTitle,
        extractedText:
          dto.extractedText !== undefined
            ? dto.extractedText.trim()
              ? this.securityService.sanitizeUntrustedDocument(dto.extractedText)
              : null
            : existing.extractedText,
        priority: typeof dto.priority === 'number' ? dto.priority : existing.priority,
        status: nextStatus,
        approvedByUserId:
          nextStatus === ContentStatus.APPROVED || nextStatus === ContentStatus.PUBLISHED
            ? actor.id
            : existing.approvedByUserId,
        publishedAt:
          nextStatus === ContentStatus.PUBLISHED
            ? existing.publishedAt || new Date()
            : nextStatus === ContentStatus.DRAFT || nextStatus === ContentStatus.ARCHIVED
              ? null
              : existing.publishedAt,
      },
    });

    await this.rebuildIndex();
    await this.auditService.log({
      actorId: actor.id,
      action: 'AI_KB_ENTRY_UPDATED',
      entityType: 'AiKnowledgeEntry',
      entityId: id,
      metadata: { status: updated.status },
    });

    return updated;
  }

  async deleteKnowledgeEntry(actor: AuthUserSummary, id: string) {
    const existing = await this.prisma.aiKnowledgeEntry.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Knowledge base entry not found.');

    await this.prisma.aiKnowledgeEntry.delete({ where: { id } });
    await this.rebuildIndex();
    await this.auditService.log({
      actorId: actor.id,
      action: 'AI_KB_ENTRY_DELETED',
      entityType: 'AiKnowledgeEntry',
      entityId: id,
      metadata: { slug: existing.slug },
    });

    return { deleted: true, id };
  }

  async uploadPdfToKnowledgeBase(
    actor: AuthUserSummary,
    params: {
      fileName: string;
      buffer: Buffer;
      category?: AiKnowledgeCategory;
      titleEn?: string;
      titleGu?: string;
      titleHi?: string;
      sourceUrl?: string;
      publishImmediately?: boolean;
    },
  ) {
    const extracted = extractTextFromPdfBuffer(params.buffer, params.fileName);
    const cleanText = this.securityService.sanitizeUntrustedDocument(extracted.text);
    const titleEn = params.titleEn?.trim() || params.fileName.replace(/\.pdf$/i, '');

    const summarySnippet = cleanText.slice(0, 700);
    const entry = await this.createKnowledgeEntry(actor, {
      sourceType: 'PDF',
      category: params.category || 'GENERAL',
      questionEn: titleEn,
      questionGu: params.titleGu?.trim() || titleEn,
      questionHi: params.titleHi?.trim() || titleEn,
      answerEn: summarySnippet,
      sourceUrl: params.sourceUrl?.trim() || '/about',
      sourceTitle: `${titleEn} (${extracted.pagesEstimate}p PDF)`,
      documentFileName: params.fileName,
      extractedText: cleanText,
      keywords: `pdf document ${titleEn} ${params.fileName}`,
      status: params.publishImmediately ? ContentStatus.PUBLISHED : ContentStatus.DRAFT,
      priority: 85,
    });

    return {
      entry,
      pagesEstimate: extracted.pagesEstimate,
      extractedLength: cleanText.length,
    };
  }
}
