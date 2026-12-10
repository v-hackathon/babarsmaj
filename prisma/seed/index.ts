import 'dotenv/config';
import { PrismaClient, LocaleCode, ContentStatus, EventCategory, EventStatus, VerificationStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import {
  PERMISSIONS,
  RoleCode,
  buildPagePermissionMatrix,
  deriveBackendPermissionsFromMatrix,
} from '../../packages/shared-types/src/index';

const prisma = new PrismaClient();

const ROLE_DEFINITIONS: Array<{
  code: RoleCode;
  name: string;
  description: string;
  permissions: string[];
}> = [
  {
    code: RoleCode.SUPER_ADMIN,
    name: 'Super Administrator',
    description: 'Complete platform access, role management, and system configuration.',
    permissions: Object.values(PERMISSIONS),
  },
  {
    code: RoleCode.MAIN_ADMIN,
    name: 'Main Administrator',
    description: 'Organization-wide operational management and approvals.',
    permissions: [
      PERMISSIONS.MEMBERS_READ,
      PERMISSIONS.MEMBERS_WRITE,
      PERMISSIONS.MEMBERS_VERIFY,
      PERMISSIONS.MEMBERS_SUSPEND,
      PERMISSIONS.MEMBERS_NOTES_READ,
      PERMISSIONS.FAMILIES_READ,
      PERMISSIONS.FAMILIES_WRITE,
      PERMISSIONS.MATRIMONIAL_READ,
      PERMISSIONS.MATRIMONIAL_MODERATE,
      PERMISSIONS.MATRIMONIAL_REPORTS_MANAGE,
      PERMISSIONS.STUDENTS_READ,
      PERMISSIONS.STUDENTS_WRITE,
      PERMISSIONS.CONVENTIONS_MANAGE,
      PERMISSIONS.SCHOLARSHIPS_MANAGE,
      PERMISSIONS.CAREERS_MANAGE,
      PERMISSIONS.JOBS_MANAGE,
      PERMISSIONS.JOBS_APPLICATIONS_MANAGE,
      PERMISSIONS.EMPLOYERS_MANAGE,
      PERMISSIONS.WELFARE_READ,
      PERMISSIONS.WELFARE_REVIEW,
      PERMISSIONS.WELFARE_APPROVE,
      PERMISSIONS.VOLUNTEERS_MANAGE,
      PERMISSIONS.BLOOD_DONORS_MANAGE,
      PERMISSIONS.EVENTS_MANAGE,
      PERMISSIONS.CMS_MANAGE,
      PERMISSIONS.ANNOUNCEMENTS_MANAGE,
      PERMISSIONS.COMMUNITY_SHARE_MODERATE,
      PERMISSIONS.GALLERY_MANAGE,
      PERMISSIONS.NOTIFICATIONS_SEND,
      PERMISSIONS.REPORTS_READ,
      PERMISSIONS.REPORTS_EXPORT,
      PERMISSIONS.AUDIT_READ,
      PERMISSIONS.CITIES_READ,
      PERMISSIONS.CITIES_MANAGE,
      PERMISSIONS.WEBSITE_ADMIN_MANAGE,
      PERMISSIONS.AI_ASSISTANT_MANAGE,
    ],
  },
  {
    code: RoleCode.STATE_ADMIN,
    name: 'State Administrator',
    description: 'State-wide multi-city coordination, oversight, and reporting.',
    permissions: [
      PERMISSIONS.CITIES_READ,
      PERMISSIONS.CITIES_MANAGE,
      PERMISSIONS.MEMBERS_READ,
      PERMISSIONS.MEMBERS_WRITE,
      PERMISSIONS.MEMBERS_VERIFY,
      PERMISSIONS.MATRIMONIAL_READ,
      PERMISSIONS.MATRIMONIAL_MODERATE,
      PERMISSIONS.MATRIMONIAL_REPORTS_MANAGE,
      PERMISSIONS.JOBS_MANAGE,
      PERMISSIONS.JOBS_APPLICATIONS_MANAGE,
      PERMISSIONS.EMPLOYERS_MANAGE,
      PERMISSIONS.EVENTS_MANAGE,
      PERMISSIONS.CONVENTIONS_MANAGE,
      PERMISSIONS.SCHOLARSHIPS_MANAGE,
      PERMISSIONS.WELFARE_READ,
      PERMISSIONS.WELFARE_REVIEW,
      PERMISSIONS.ANNOUNCEMENTS_MANAGE,
      PERMISSIONS.REPORTS_READ,
    ],
  },
  {
    code: RoleCode.ASSISTANT_CITY_ADMIN,
    name: 'Assistant City Administrator',
    description: 'Assists the City Admin with local member reviews, events, and city announcements.',
    permissions: [
      PERMISSIONS.CITIES_READ,
      PERMISSIONS.MEMBERS_READ,
      PERMISSIONS.MEMBERS_WRITE,
      PERMISSIONS.EVENTS_MANAGE,
      PERMISSIONS.ANNOUNCEMENTS_MANAGE,
      PERMISSIONS.WELFARE_READ,
      PERMISSIONS.REPORTS_READ,
    ],
  },
  {
    code: RoleCode.CITY_ADMIN,
    name: 'City Administrator',
    description: 'Full operational management scoped to assigned city.',
    permissions: [
      PERMISSIONS.CITIES_READ,
      PERMISSIONS.MEMBERS_READ,
      PERMISSIONS.MEMBERS_WRITE,
      PERMISSIONS.MEMBERS_VERIFY,
      PERMISSIONS.MATRIMONIAL_READ,
      PERMISSIONS.MATRIMONIAL_MODERATE,
      PERMISSIONS.MATRIMONIAL_REPORTS_MANAGE,
      PERMISSIONS.STUDENTS_READ,
      PERMISSIONS.SCHOLARSHIPS_MANAGE,
      PERMISSIONS.JOBS_MANAGE,
      PERMISSIONS.JOBS_APPLICATIONS_MANAGE,
      PERMISSIONS.EMPLOYERS_MANAGE,
      PERMISSIONS.EVENTS_MANAGE,
      PERMISSIONS.CONVENTIONS_MANAGE,
      PERMISSIONS.WELFARE_READ,
      PERMISSIONS.WELFARE_REVIEW,
      PERMISSIONS.ANNOUNCEMENTS_MANAGE,
      PERMISSIONS.GALLERY_MANAGE,
      PERMISSIONS.REPORTS_READ,
    ],
  },
  {
    code: RoleCode.CITY_DEPARTMENT_MANAGER,
    name: 'City Department Manager',
    description: 'City-scoped department manager (Matrimonial, Jobs, Education, Events, Welfare, Scholarships, Gallery, News).',
    permissions: [
      PERMISSIONS.CITIES_READ,
      PERMISSIONS.MEMBERS_READ,
      PERMISSIONS.MATRIMONIAL_READ,
      PERMISSIONS.MATRIMONIAL_MODERATE,
      PERMISSIONS.MATRIMONIAL_REPORTS_MANAGE,
      PERMISSIONS.JOBS_MANAGE,
      PERMISSIONS.JOBS_APPLICATIONS_MANAGE,
      PERMISSIONS.EMPLOYERS_MANAGE,
      PERMISSIONS.EVENTS_MANAGE,
      PERMISSIONS.CONVENTIONS_MANAGE,
      PERMISSIONS.SCHOLARSHIPS_MANAGE,
      PERMISSIONS.WELFARE_READ,
      PERMISSIONS.WELFARE_REVIEW,
      PERMISSIONS.ANNOUNCEMENTS_MANAGE,
      PERMISSIONS.GALLERY_MANAGE,
      PERMISSIONS.REPORTS_READ,
    ],
  },
  {
    code: RoleCode.CITY_STAFF,
    name: 'City Staff / Support',
    description: 'City-scoped review and support staff.',
    permissions: [
      PERMISSIONS.CITIES_READ,
      PERMISSIONS.MEMBERS_READ,
      PERMISSIONS.MATRIMONIAL_READ,
      PERMISSIONS.JOBS_APPLICATIONS_MANAGE,
      PERMISSIONS.WELFARE_READ,
      PERMISSIONS.STUDENTS_READ,
    ],
  },
  {
    code: RoleCode.CEO,
    name: 'Chief Executive / Trustee',
    description: 'Executive oversight, reports, approvals, and governance.',
    permissions: [
      PERMISSIONS.MEMBERS_READ,
      PERMISSIONS.REPORTS_READ,
      PERMISSIONS.REPORTS_EXPORT,
      PERMISSIONS.AUDIT_READ,
      PERMISSIONS.FINANCE_READ,
      PERMISSIONS.WELFARE_READ,
    ],
  },
  {
    code: RoleCode.ADMIN,
    name: 'Administrator',
    description: 'General platform administration across community departments.',
    permissions: [
      PERMISSIONS.MEMBERS_READ,
      PERMISSIONS.MEMBERS_WRITE,
      PERMISSIONS.MEMBERS_VERIFY,
      PERMISSIONS.MATRIMONIAL_READ,
      PERMISSIONS.MATRIMONIAL_MODERATE,
      PERMISSIONS.SCHOLARSHIPS_MANAGE,
      PERMISSIONS.JOBS_MANAGE,
      PERMISSIONS.JOBS_APPLICATIONS_MANAGE,
      PERMISSIONS.EMPLOYERS_MANAGE,
      PERMISSIONS.WELFARE_READ,
      PERMISSIONS.WELFARE_REVIEW,
      PERMISSIONS.EVENTS_MANAGE,
      PERMISSIONS.GALLERY_MANAGE,
      PERMISSIONS.CMS_MANAGE,
      PERMISSIONS.REPORTS_READ,
    ],
  },
  {
    code: RoleCode.MANAGER,
    name: 'Department Manager',
    description: 'Department operational manager for approvals and coordination.',
    permissions: [
      PERMISSIONS.MEMBERS_READ,
      PERMISSIONS.EVENTS_MANAGE,
      PERMISSIONS.JOBS_MANAGE,
      PERMISSIONS.JOBS_APPLICATIONS_MANAGE,
      PERMISSIONS.REPORTS_READ,
    ],
  },
  {
    code: RoleCode.DEPARTMENT_STAFF,
    name: 'Department Staff',
    description: 'Staff review access for assigned committee queues.',
    permissions: [
      PERMISSIONS.MEMBERS_READ,
      PERMISSIONS.WELFARE_READ,
      PERMISSIONS.STUDENTS_READ,
    ],
  },
  {
    code: RoleCode.EMPLOYER,
    name: 'Verified Employer / Recruiter',
    description: 'Post community jobs, review applicants, schedule interviews, and manage hiring.',
    permissions: [
      PERMISSIONS.JOBS_MANAGE,
      PERMISSIONS.JOBS_APPLICATIONS_MANAGE,
    ],
  },
  {
    code: RoleCode.DEPARTMENT_ADMIN,
    name: 'Department Administrator',
    description: 'Assigned department operations and reporting.',
    permissions: [
      PERMISSIONS.MEMBERS_READ,
      PERMISSIONS.WELFARE_READ,
      PERMISSIONS.WELFARE_REVIEW,
      PERMISSIONS.EVENTS_MANAGE,
      PERMISSIONS.REPORTS_READ,
    ],
  },
  {
    code: RoleCode.MATRIMONIAL_ADMIN,
    name: 'Matrimonial Administrator',
    description: 'Matrimonial profile moderation, verification, and report management.',
    permissions: [
      PERMISSIONS.MEMBERS_READ,
      PERMISSIONS.MATRIMONIAL_READ,
      PERMISSIONS.MATRIMONIAL_MODERATE,
      PERMISSIONS.MATRIMONIAL_REPORTS_MANAGE,
      PERMISSIONS.REPORTS_READ,
    ],
  },
  {
    code: RoleCode.EDUCATION_ADMIN,
    name: 'Education Administrator',
    description: 'Student records, scholarships, mentorship, and career listings.',
    permissions: [
      PERMISSIONS.MEMBERS_READ,
      PERMISSIONS.STUDENTS_READ,
      PERMISSIONS.STUDENTS_WRITE,
      PERMISSIONS.SCHOLARSHIPS_MANAGE,
      PERMISSIONS.CAREERS_MANAGE,
      PERMISSIONS.JOBS_MANAGE,
      PERMISSIONS.JOBS_APPLICATIONS_MANAGE,
      PERMISSIONS.EMPLOYERS_MANAGE,
      PERMISSIONS.CONVENTIONS_MANAGE,
      PERMISSIONS.REPORTS_READ,
    ],
  },
  {
    code: RoleCode.EVENT_ADMIN,
    name: 'Event & Convention Administrator',
    description: 'Community events, Students Convention, attendance, and certificates.',
    permissions: [
      PERMISSIONS.MEMBERS_READ,
      PERMISSIONS.EVENTS_MANAGE,
      PERMISSIONS.CONVENTIONS_MANAGE,
      PERMISSIONS.REPORTS_READ,
    ],
  },
  {
    code: RoleCode.WELFARE_ADMIN,
    name: 'Social Welfare Administrator',
    description: 'Welfare assistance applications, reviews, disbursements, and blood donors.',
    permissions: [
      PERMISSIONS.MEMBERS_READ,
      PERMISSIONS.WELFARE_READ,
      PERMISSIONS.WELFARE_REVIEW,
      PERMISSIONS.WELFARE_APPROVE,
      PERMISSIONS.VOLUNTEERS_MANAGE,
      PERMISSIONS.BLOOD_DONORS_MANAGE,
      PERMISSIONS.REPORTS_READ,
    ],
  },
  {
    code: RoleCode.FINANCE_ADMIN,
    name: 'Finance Administrator',
    description: 'Donation campaigns, receipts, expenses, and financial approvals.',
    permissions: [
      PERMISSIONS.FINANCE_READ,
      PERMISSIONS.DONATIONS_MANAGE,
      PERMISSIONS.EXPENSES_MANAGE,
      PERMISSIONS.FINANCE_APPROVE,
      PERMISSIONS.REPORTS_READ,
      PERMISSIONS.REPORTS_EXPORT,
    ],
  },
  {
    code: RoleCode.MODERATOR,
    name: 'Content & Community Moderator',
    description: 'Public announcements, gallery moderation, job spam moderation.',
    permissions: [
      PERMISSIONS.CMS_MANAGE,
      PERMISSIONS.ANNOUNCEMENTS_MANAGE,
      PERMISSIONS.COMMUNITY_SHARE_MODERATE,
      PERMISSIONS.GALLERY_MANAGE,
      PERMISSIONS.CAREERS_MANAGE,
      PERMISSIONS.MATRIMONIAL_REPORTS_MANAGE,
    ],
  },
  {
    code: RoleCode.VOLUNTEER,
    name: 'Verified Volunteer',
    description: 'Authorized volunteer coordination and event check-in support.',
    permissions: [PERMISSIONS.EVENTS_MANAGE],
  },
  {
    code: RoleCode.MEMBER,
    name: 'Community Member',
    description: 'Standard community member access to self-service modules.',
    permissions: [],
  },
];

async function main() {
  console.log('Seeding Babar Community database...');

  // 1. Seed Permissions
  for (const code of Object.values(PERMISSIONS)) {
    const [module] = code.split(':');
    await prisma.permission.upsert({
      where: { code },
      update: { module },
      create: {
        code,
        module,
        description: `Permission for ${code}`,
      },
    });
  }

  const allPermissions = await prisma.permission.findMany();
  const permMap = new Map(allPermissions.map((p) => [p.code, p.id]));

  // 2. Seed Roles & RolePermissions
  const roleMap = new Map<string, string>();
  for (const def of ROLE_DEFINITIONS) {
    const role = await prisma.role.upsert({
      where: { code: def.code },
      update: { name: def.name, description: def.description, isSystem: true },
      create: {
        code: def.code,
        name: def.name,
        description: def.description,
        isSystem: true,
      },
    });
    roleMap.set(def.code, role.id);

    for (const permCode of def.permissions) {
      const permId = permMap.get(permCode);
      if (permId) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
          update: {},
          create: { roleId: role.id, permissionId: permId },
        });
      }
    }
  }

  // 3. Seed Departments
  const departments = [
    {
      code: 'MATRIMONIAL',
      nameEn: 'Matrimonial Committee',
      nameGu: 'લગ્ન વિષયક સમિતિ',
      nameHi: 'वैवाहिक समिति',
      description: 'Manages verified matrimonial profiles and family introductions.',
    },
    {
      code: 'EDUCATION',
      nameEn: 'Education & Scholarship Committee',
      nameGu: 'શિક્ષણ અને શિષ્યવૃત્તિ સમિતિ',
      nameHi: 'शिक्षा एवं छात्रवृत्ति समिति',
      description: 'Student development, conventions, scholarships, and career mentorship.',
    },
    {
      code: 'WELFARE',
      nameEn: 'Social Welfare & Medical Aid Committee',
      nameGu: 'સામાજિક કલ્યાણ અને તબીબી સહાય સમિતિ',
      nameHi: 'समाज कल्याण एवं चिकित्सा सहायता समिति',
      description: 'Confidential medical, emergency, senior citizen, and family assistance.',
    },
    {
      code: 'EVENTS',
      nameEn: 'Events & Youth Committee',
      nameGu: 'કાર્યક્રમ અને યુવા સમિતિ',
      nameHi: 'कार्यक्रम एवं युवा समिति',
      description: 'Cultural gatherings, conventions, and volunteer coordination.',
    },
    {
      code: 'FINANCE',
      nameEn: 'Finance & Transparency Committee',
      nameGu: 'નાણાકીય અને પારદર્શિતા સમિતિ',
      nameHi: 'वित्त एवं पारदर्शिता समिति',
      description: 'Donation campaigns, receipts, and audited expense approvals.',
    },
  ];

  for (const dept of departments) {
    await prisma.department.upsert({
      where: { code: dept.code },
      update: dept,
      create: dept,
    });
  }

  // 4. Seed Synthetic Demo Users (NEVER in production unless ALLOW_DEMO_SEED=true)
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== 'true') {
    console.log('Skipping synthetic demo accounts & sample content in production.');
    return;
  }
  const demoPassword = process.env.SEED_DEMO_PASSWORD || 'BabarDemo@2026';
  const passwordHash = await argon2.hash(demoPassword, { type: argon2.argon2id });

  const syntheticUsers = [
    {
      email: 'superadmin@babarcommunity.test',
      fullName: 'Community System Administrator (Demo)',
      memberNumber: 'BC-ADM-0001',
      role: RoleCode.SUPER_ADMIN,
      city: 'Ahmedabad',
      district: 'Ahmedabad',
      state: 'Gujarat',
      village: 'Demo Nagar',
    },
    {
      email: 'welfare.admin@babarcommunity.test',
      fullName: 'Welfare Committee Coordinator (Demo)',
      memberNumber: 'BC-WLF-0002',
      role: RoleCode.WELFARE_ADMIN,
      city: 'Surat',
      district: 'Surat',
      state: 'Gujarat',
      village: 'Demo Pur',
    },
    {
      email: 'member.demo@babarcommunity.test',
      fullName: 'Synthetic Demo Member',
      memberNumber: 'BC-MEM-0003',
      role: RoleCode.MEMBER,
      city: 'Rajkot',
      district: 'Rajkot',
      state: 'Gujarat',
      village: 'Demo Gram',
    },
  ];

  for (const su of syntheticUsers) {
    const user = await prisma.user.upsert({
      where: { email: su.email },
      update: { fullName: su.fullName, emailVerified: true, isActive: true },
      create: {
        email: su.email,
        fullName: su.fullName,
        passwordHash,
        preferredLanguage: LocaleCode.en,
        emailVerified: true,
        emailVerifiedAt: new Date(),
        privacyConsentAt: new Date(),
        termsAcceptedAt: new Date(),
        isActive: true,
      },
    });

    const roleId = roleMap.get(su.role)!;
    const existingRole = await prisma.userRole.findFirst({
      where: { userId: user.id, roleId },
    });
    if (!existingRole) {
      await prisma.userRole.create({
        data: { userId: user.id, roleId },
      });
    }

    const memberRoleId = roleMap.get(RoleCode.MEMBER)!;
    if (su.role !== RoleCode.MEMBER) {
      const hasMemberRole = await prisma.userRole.findFirst({
        where: { userId: user.id, roleId: memberRoleId },
      });
      if (!hasMemberRole) {
        await prisma.userRole.create({
          data: { userId: user.id, roleId: memberRoleId },
        });
      }
    }

    const member = await prisma.memberProfile.upsert({
      where: { userId: user.id },
      update: { fullName: su.fullName, verificationStatus: VerificationStatus.VERIFIED },
      create: {
        userId: user.id,
        memberNumber: su.memberNumber,
        fullName: su.fullName,
        nativeVillage: su.village,
        education: 'Graduate',
        occupation: 'Community Coordinator (Synthetic)',
        verificationStatus: VerificationStatus.VERIFIED,
        verifiedAt: new Date(),
      },
    });

    const existingAddr = await prisma.memberAddress.findFirst({ where: { memberId: member.id } });
    if (!existingAddr) {
      await prisma.memberAddress.create({
        data: {
          memberId: member.id,
          city: su.city,
          district: su.district,
          state: su.state,
          country: 'India',
          isPrimary: true,
        },
      });
    }

    await prisma.privacyPreference.upsert({
      where: { memberId: member.id },
      update: {},
      create: {
        memberId: member.id,
        showInDirectory: false,
        showPhoneToMembers: false,
        showEmailToMembers: false,
        showAddressToMembers: false,
        showOccupation: true,
      },
    });
  }

  // 5. Configurable Leadership Placeholders (explicitly flagged isPlaceholder: true)
  const leadershipCount = await prisma.leadershipProfile.count();
  if (leadershipCount === 0) {
    await prisma.leadershipProfile.createMany({
      data: [
        {
          fullName: 'President (Configurable via Admin CMS)',
          designationEn: 'Community President',
          designationGu: 'સમાજ પ્રમુખ',
          designationHi: 'समाज अध्यक्ष',
          bioEn: 'Configure verified office bearer details from the Admin CMS panel.',
          bioGu: 'એડમિન CMS પેનલમાંથી ચકાસાયેલ હોદ્દેદારની વિગતો અપડેટ કરો.',
          bioHi: 'एडमिन CMS पैनल से सत्यापित पदाधिकारी का विवरण अपडेट करें।',
          city: 'Gujarat',
          sortOrder: 1,
          isPlaceholder: true,
          status: ContentStatus.PUBLISHED,
        },
        {
          fullName: 'General Secretary (Configurable via Admin CMS)',
          designationEn: 'General Secretary',
          designationGu: 'મહામંત્રી',
          designationHi: 'महासचिव',
          bioEn: 'Configure verified office bearer details from the Admin CMS panel.',
          bioGu: 'એડમિન CMS પેનલમાંથી ચકાસાયેલ હોદ્દેદારની વિગતો અપડેટ કરો.',
          bioHi: 'एडमिन CMS पैनल से सत्यापित पदाधिकारी का विवरण अपडेट करें।',
          city: 'Gujarat',
          sortOrder: 2,
          isPlaceholder: true,
          status: ContentStatus.PUBLISHED,
        },
        {
          fullName: 'Treasurer (Configurable via Admin CMS)',
          designationEn: 'Community Treasurer',
          designationGu: 'ખજાનચી',
          designationHi: 'कोषाध्यक्ष',
          bioEn: 'Configure verified office bearer details from the Admin CMS panel.',
          bioGu: 'એડમિન CMS પેનલમાંથી ચકાસાયેલ હોદ્દેદારની વિગતો અપડેટ કરો.',
          bioHi: 'एडमिन CMS पैनल से सत्यापित पदाधिकारी का विवरण अपडेट करें।',
          city: 'Gujarat',
          sortOrder: 3,
          isPlaceholder: true,
          status: ContentStatus.PUBLISHED,
        },
      ],
    });
  }

  // 6. Multilingual Announcements
  await prisma.announcement.upsert({
    where: { slug: 'welcome-babar-community-digital-platform' },
    update: {},
    create: {
      slug: 'welcome-babar-community-digital-platform',
      titleEn: 'Welcome to the Official Babar Community Digital Platform',
      titleGu: 'બાબર સમાજના સત્તાવાર ડિજિટલ પ્લેટફોર્મ પર આપનું સ્વાગત છે',
      titleHi: 'बाबर समाज के आधिकारिक डिजिटल प्लेटफॉर्म पर आपका स्वागत है',
      bodyEn: 'Register your family profile, explore student scholarships, connect through verified matrimonial services, and stay updated on upcoming conventions.',
      bodyGu: 'તમારું પરિવાર પ્રોફાઇલ નોંધાવો, વિદ્યાર્થી શિષ્યવૃત્તિઓ વિશે જાણો, ચકાસાયેલ લગ્ન સેવાઓનો લાભ લો અને આગામી અધિવેશનોની માહિતી મેળવો.',
      bodyHi: 'अपनी पारिवारिक प्रोफ़ाइल पंजीकृत करें, छात्रवृत्तियों की जानकारी प्राप्त करें, सत्यापित वैवाहिक सेवाओं से जुड़ें और आगामी अधिवेशनों की जानकारी पाएं।',
      category: 'ANNOUNCEMENT',
      isPinned: true,
      showInBar: true,
      status: ContentStatus.PUBLISHED,
      publishedAt: new Date(),
    },
  });

  // 7. Sample Convention & Events
  const convention = await prisma.convention.upsert({
    where: { slug: 'annual-students-convention-2026' },
    update: {},
    create: {
      slug: 'annual-students-convention-2026',
      year: 2026,
      title: 'Annual Students Convention & Career Summit 2026',
      titleGu: 'વાર્ષિક વિદ્યાર્થી અધિવેશન અને કારકિર્દી સંમેલન ૨૦૨૬',
      titleHi: 'वार्षिक विद्यार्थी अधिवेशन एवं करियर सम्मेलन 2026',
      description: 'Empowering students with scholarship awards, competitive exam mentorship, career guidance panels, and academic recognition.',
      descriptionGu: 'શિષ્યવૃત્તિ વિતરણ, સ્પર્ધાત્મક પરીક્ષા માર્ગદર્શન, કારકિર્દી સેમિનાર અને તેજસ્વી તારલાઓના સન્માન સાથે વિદ્યાર્થી અધિવેશન.',
      descriptionHi: 'छात्रवृत्ति वितरण, प्रतियोगी परीक्षा मार्गदर्शन, करियर परामर्श सत्र और मेधावी छात्रों के सम्मान का वार्षिक कार्यक्रम।',
      venue: 'Babar Samaj Cultural Bhavan (Configurable)',
      city: 'Ahmedabad',
      startDate: new Date('2026-12-20T09:00:00Z'),
      endDate: new Date('2026-12-20T18:00:00Z'),
      registrationOpenAt: new Date('2026-10-01T00:00:00Z'),
      registrationCloseAt: new Date('2026-12-15T23:59:59Z'),
      registrationFee: 0,
      maxCapacity: 500,
      status: EventStatus.PUBLISHED,
    },
  });

  await prisma.event.upsert({
    where: { slug: 'annual-students-convention-2026-main' },
    update: {},
    create: {
      conventionId: convention.id,
      slug: 'annual-students-convention-2026-main',
      category: EventCategory.CONVENTION,
      title: 'Annual Students Convention 2026 — Main Assembly',
      titleGu: 'વાર્ષિક વિદ્યાર્થી અધિવેશન ૨૦૨૬ — મુખ્ય સત્ર',
      titleHi: 'वार्षिक विद्यार्थी अधिवेशन 2026 — मुख्य सत्र',
      description: 'Main assembly with keynote mentorship talks, felicitation ceremony, and QR attendance check-in.',
      descriptionGu: 'મુખ્ય વક્તાઓના માર્ગદર્શન, સન્માન સમારોહ અને QR હાજરી સાથે મુખ્ય સત્ર.',
      descriptionHi: 'मुख्य वक्ताओं के मार्गदर्शन, सम्मान समारोह और QR उपस्थिति के साथ मुख्य सत्र।',
      venue: 'Babar Samaj Cultural Bhavan (Configurable)',
      city: 'Ahmedabad',
      startAt: new Date('2026-12-20T09:30:00Z'),
      endAt: new Date('2026-12-20T17:30:00Z'),
      registrationDeadline: new Date('2026-12-15T23:59:59Z'),
      maxParticipants: 500,
      isRegistrationOpen: true,
      status: EventStatus.PUBLISHED,
    },
  });

  // 8. Sample Scholarship & Donation Campaign
  await prisma.scholarship.upsert({
    where: { code: 'BC-EDU-2026-MERIT' },
    update: {},
    create: {
      code: 'BC-EDU-2026-MERIT',
      title: 'Babar Community Higher Education Merit & Need Scholarship',
      titleGu: 'બાબર સમાજ ઉચ્ચ શિક્ષણ મેરિટ અને જરૂરિયાત શિષ્યવૃત્તિ',
      titleHi: 'बाबर समाज उच्च शिक्षा मेरिट एवं आवश्यकता छात्रवृत्ति',
      description: 'Financial support for verified community students pursuing undergraduate, postgraduate, or professional technical courses.',
      descriptionGu: 'સ્નાતક, અનુસ્નાતક અથવા વ્યાવસાયિક અભ્યાસક્રમો કરતા ચકાસાયેલ સમાજના વિદ્યાર્થીઓ માટે આર્થિક સહાય.',
      descriptionHi: 'स्नातक, स्नातकोत्तर या व्यावसायिक पाठ्यक्रमों में अध्ययनरत सत्यापित समाज के छात्रों के लिए आर्थिक सहायता।',
      eligibility: 'Verified community member or dependent student with >= 65% in prior academic year.',
      amountPerStudent: 15000,
      academicYear: '2026-27',
      deadline: new Date('2026-12-31T23:59:59Z'),
      isActive: true,
    },
  });

  await prisma.donationCampaign.upsert({
    where: { slug: 'community-education-welfare-fund' },
    update: {},
    create: {
      slug: 'community-education-welfare-fund',
      title: 'Community Education & Medical Relief Fund',
      titleGu: 'સમાજ શિક્ષણ અને તબીબી સહાય ભંડોળ',
      titleHi: 'समाज शिक्षा एवं चिकित्सा सहायता कोष',
      description: 'Transparent community fund dedicated to student scholarships and verified emergency medical assistance.',
      descriptionGu: 'વિદ્યાર્થી શિષ્યવૃત્તિ અને ચકાસાયેલ કટોકટી તબીબી સહાય માટે પારદર્શક સમાજ ભંડોળ.',
      descriptionHi: 'छात्रवृत्ति और सत्यापित आपातकालीन चिकित्सा सहायता के लिए पारदर्शी समाज कोष।',
      goalAmount: 1000000,
      startDate: new Date('2026-01-01T00:00:00Z'),
      status: ContentStatus.PUBLISHED,
    },
  });

  // 9. CMS Pages
  const cmsPages = [
    {
      slug: 'about',
      en: { title: 'About Babar Community', subtitle: 'United by heritage, service, and shared progress', body: 'Babar Community brings together families across cities and villages into one trusted, transparent digital home.' },
      gu: { title: 'બાબર સમાજ પરિચય', subtitle: 'વારસો, સેવા અને સહિયારી પ્રગતિથી જોડાયેલો સમાજ', body: 'બાબર સમાજ વિવિધ શહેરો અને ગામોમાં વસતા પરિવારોને એક વિશ્વસનીય અને પારદર્શક ડિજિટલ મંચ પર જોડે છે.' },
      hi: { title: 'बाबर समाज परिचय', subtitle: 'विरासत, सेवा और साझा प्रगति से जुड़ा समाज', body: 'बाबर समाज विभिन्न शहरों और गांवों में बसे परिवारों को एक विश्वसनीय और पारदर्शी डिजिटल मंच पर जोड़ता है।' },
    },
    {
      slug: 'history',
      en: { title: 'Community History & Heritage', subtitle: 'Preserving our roots for future generations', body: 'Our community history reflects decades of mutual support, cultural values, education, and social unity. Administrators can update authentic historical milestones via the CMS.' },
      gu: { title: 'સમાજનો ઇતિહાસ અને વારસો', subtitle: 'ભાવિ પેઢી માટે આપણા મૂળનું જતન', body: 'આપણા સમાજનો ઇતિહાસ પરસ્પર સહયોગ, સાંસ્કૃતિક મૂલ્યો, શિક્ષણ અને સામાજિક એકતાનું પ્રતીક છે. સંચાલકો CMS દ્વારા અધિકૃત વિગતો અપડેટ કરી શકે છે.' },
      hi: { title: 'समाज का इतिहास और विरासत', subtitle: 'आने वाली पीढ़ियों के लिए जड़ों का संरक्षण', body: 'हमारे समाज का इतिहास आपसी सहयोग, सांस्कृतिक मूल्यों, शिक्षा और सामाजिक एकता का प्रतीक है। व्यवस्थापक CMS से प्रामाणिक विवरण अपडेट कर सकते हैं।' },
    },
    {
      slug: 'mission-vision',
      en: { title: 'Mission & Vision', subtitle: 'One Community. One Family. One Digital Platform.', body: 'To empower every family with accessible education, dignified welfare assistance, verified matrimonial connections, and transparent community governance.' },
      gu: { title: 'ધ્યેય અને દ્રષ્ટિ', subtitle: 'એક સમાજ, એક પરિવાર, એક ડિજિટલ પ્લેટફોર્મ.', body: 'દરેક પરિવારને સુલભ શિક્ષણ, ગૌરવપૂર્ણ કલ્યાણ સહાય, ચકાસાયેલ લગ્ન જોડાણ અને પારદર્શક સમાજ સંચાલન પૂરું પાડવું.' },
      hi: { title: 'लक्ष्य एवं दृष्टिकोण', subtitle: 'एक समाज, एक परिवार, एक डिजिटल प्लेटफॉर्म।', body: 'प्रत्येक परिवार को सुलभ शिक्षा, सम्मानजनक कल्याण सहायता, सत्यापित वैवाहिक जुड़ाव और पारदर्शी समाज प्रशासन प्रदान करना।' },
    },
    {
      slug: 'privacy-policy',
      en: { title: 'Privacy Policy & Data Protection', subtitle: 'DPDP Act Compliant Consent & Privacy Safeguards', body: 'Personal contact details, matrimonial profiles, financial records, and medical welfare requests are protected by strict consent and role-based access controls.' },
      gu: { title: 'ગોપનીયતા નીતિ અને ડેટા સુરક્ષા', subtitle: 'સંમતિ અને ગોપનીયતા રક્ષણ', body: 'વ્યક્તિગત સંપર્ક વિગતો, લગ્ન પ્રોફાઇલ્સ, નાણાકીય દસ્તાવેજો અને તબીબી સહાયની અરજીઓ કડક સંમતિ અને ભૂમિકા આધારિત સુરક્ષા હેઠળ સુરક્ષિત છે.' },
      hi: { title: 'गोपनीयता नीति और डेटा सुरक्षा', subtitle: 'सहमति एवं गोपनीयता सुरक्षा उपाय', body: 'व्यक्तिगत संपर्क विवरण, वैवाहिक प्रोफ़ाइल, वित्तीय रिकॉर्ड और चिकित्सा सहायता आवेदन सख्त सहमति और भूमिका-आधारित पहुंच नियंत्रण से सुरक्षित हैं।' },
    },
    {
      slug: 'terms',
      en: { title: 'Terms & Conditions', subtitle: 'Platform Usage Guidelines', body: 'Members agree to provide accurate information, respect community dignity, refrain from unauthorized scraping or sharing of private member details, and abide by moderation policies.' },
      gu: { title: 'નિયમો અને શરતો', subtitle: 'પ્લેટફોર્મ ઉપયોગની માર્ગદર્શિકા', body: 'સભ્યો સાચી માહિતી આપવા, સમાજની ગરિમા જાળવવા અને અન્ય સભ્યોની ખાનગી માહિતીનો દુરુપયોગ ન કરવા સંમત થાય છે.' },
      hi: { title: 'नियम एवं शर्तें', subtitle: 'प्लेटफॉर्म उपयोग दिशानिर्देश', body: 'सदस्य सटीक जानकारी प्रदान करने, समाज की गरिमा बनाए रखने और निजी सदस्य विवरणों का दुरुपयोग न करने के लिए सहमत होते हैं।' },
    },
  ];

  for (const p of cmsPages) {
    const page = await prisma.page.upsert({
      where: { slug: p.slug },
      update: {},
      create: { slug: p.slug, status: ContentStatus.PUBLISHED },
    });

    for (const loc of ['en', 'gu', 'hi'] as const) {
      const t = p[loc];
      await prisma.pageTranslation.upsert({
        where: { pageId_locale: { pageId: page.id, locale: loc as LocaleCode } },
        update: { title: t.title, subtitle: t.subtitle, bodyMarkdown: t.body },
        create: {
          pageId: page.id,
          locale: loc as LocaleCode,
          title: t.title,
          subtitle: t.subtitle,
          bodyMarkdown: t.body,
        },
      });
    }
  }

  // 10. Media Categories & Default Gallery Album
  const mediaCategories = [
    { slug: 'community-events', nameEn: 'Community Events', nameGu: 'સમાજના કાર્યક્રમો', nameHi: 'सामुदायिक कार्यक्रम', sortOrder: 1 },
    { slug: 'students-convention', nameEn: "Students' Convention", nameGu: 'વિદ્યાર્થી અધિવેશન', nameHi: 'विद्यार्थी अधिवेशन', sortOrder: 2 },
    { slug: 'education', nameEn: 'Education', nameGu: 'શિક્ષણ', nameHi: 'शिक्षा', sortOrder: 3 },
    { slug: 'social-welfare', nameEn: 'Social Welfare', nameGu: 'સામાજિક કલ્યાણ', nameHi: 'समाज कल्याण', sortOrder: 4 },
    { slug: 'celebrations', nameEn: 'Celebrations', nameGu: 'ઉજવણીઓ', nameHi: 'उत्सव एवं समारोह', sortOrder: 5 },
    { slug: 'community-activities', nameEn: 'Community Activities', nameGu: 'સામાજિક પ્રવૃત્તિઓ', nameHi: 'सामुदायिक गतिविधियां', sortOrder: 6 },
    { slug: 'videos', nameEn: 'Videos', nameGu: 'વિડિયો', nameHi: 'वीडियो', sortOrder: 7 },
    { slug: 'live-events', nameEn: 'Live Events', nameGu: 'લાઇવ કાર્યક્રમો', nameHi: 'लाइव कार्यक्रम', sortOrder: 8 },
  ];

  for (const mc of mediaCategories) {
    await prisma.mediaCategory.upsert({
      where: { slug: mc.slug },
      update: mc,
      create: mc,
    });
  }

  const eventsCat = await prisma.mediaCategory.findUnique({ where: { slug: 'community-events' } });
  if (eventsCat) {
    await prisma.galleryAlbum.upsert({
      where: { slug: 'community-gatherings-archive' },
      update: {},
      create: {
        slug: 'community-gatherings-archive',
        categoryId: eventsCat.id,
        titleEn: 'Community Gatherings & Milestones',
        titleGu: 'સમાજ સંમેલનો અને પ્રસંગો',
        titleHi: 'समाज सम्मेलन एवं कार्यक्रम',
        descriptionEn: 'Official album for verified community photographs managed by administrators.',
        descriptionGu: 'સંચાલકો દ્વારા અપલોડ કરાયેલ સત્તાવાર સમાજ ફોટો આલ્બમ.',
        descriptionHi: 'प्रशासकों द्वारा प्रबंधित आधिकारिक समाज फोटो एल्बम।',
        isPublished: true,
      },
    });
  }

  // 11. Job Categories (14 Standard Categories)
  const jobCategories = [
    { slug: 'it-software', nameEn: 'IT & Software', nameGu: 'IT અને સોફ્ટવેર', nameHi: 'आईटी एवं सॉफ्टवेयर', sortOrder: 1 },
    { slug: 'engineering', nameEn: 'Engineering', nameGu: 'એન્જિનિયરિંગ', nameHi: 'इंजीनियरिंग', sortOrder: 2 },
    { slug: 'government-jobs', nameEn: 'Government Jobs', nameGu: 'સરકારી નોકરીઓ', nameHi: 'सरकारी नौकरियां', sortOrder: 3 },
    { slug: 'banking-finance', nameEn: 'Banking & Finance', nameGu: 'બેંકિંગ અને ફાઇનાન્સ', nameHi: 'बैंकिंग एवं वित्त', sortOrder: 4 },
    { slug: 'education-teaching', nameEn: 'Education & Teaching', nameGu: 'શિક્ષણ અને અધ્યાપન', nameHi: 'शिक्षा एवं अध्यापन', sortOrder: 5 },
    { slug: 'healthcare', nameEn: 'Healthcare', nameGu: 'આરોગ્ય સેવાઓ', nameHi: 'स्वास्थ्य सेवाएं', sortOrder: 6 },
    { slug: 'business-management', nameEn: 'Business & Management', nameGu: 'વ્યવસાય અને મેનેજમેન્ટ', nameHi: 'व्यवसाय एवं प्रबंधन', sortOrder: 7 },
    { slug: 'marketing', nameEn: 'Marketing', nameGu: 'માર્કેટિંગ', nameHi: 'मार्केटिंग', sortOrder: 8 },
    { slug: 'accounting', nameEn: 'Accounting', nameGu: 'એકાઉન્ટિંગ', nameHi: 'लेखा एवं अकाउंटिंग', sortOrder: 9 },
    { slug: 'sales', nameEn: 'Sales', nameGu: 'સેલ્સ', nameHi: 'सेल्स', sortOrder: 10 },
    { slug: 'skilled-technical', nameEn: 'Skilled & Technical Jobs', nameGu: 'કુશળ અને ટેકનિકલ નોકરીઓ', nameHi: 'कुशल एवं तकनीकी नौकरियां', sortOrder: 11 },
    { slug: 'private-sector', nameEn: 'Private Sector Jobs', nameGu: 'ખાનગી ક્ષેત્રની નોકરીઓ', nameHi: 'निजी क्षेत्र की नौकरियां', sortOrder: 12 },
    { slug: 'internships', nameEn: 'Internships', nameGu: 'ઇન્ટર્નશિપ', nameHi: 'इंटर्नशिप', sortOrder: 13 },
    { slug: 'fresher-opportunities', nameEn: 'Fresher Opportunities', nameGu: 'ફ્રેશર્સ માટે તકો', nameHi: 'फ्रेशर्स के लिए अवसर', sortOrder: 14 },
  ];

  for (const jc of jobCategories) {
    await prisma.jobCategory.upsert({
      where: { slug: jc.slug },
      update: jc,
      create: jc,
    });
  }

  // Ensure Super Admin has a verified default EmployerProfile for official community job postings
  const superAdminUser = await prisma.user.findUnique({
    where: { email: 'superadmin@babarcommunity.test' },
    include: { memberProfile: true },
  });
  if (superAdminUser?.memberProfile) {
    await prisma.employerProfile.upsert({
      where: { memberId: superAdminUser.memberProfile.id },
      update: { isVerified: true, isActive: true, verificationStatus: VerificationStatus.VERIFIED },
      create: {
        memberId: superAdminUser.memberProfile.id,
        companyName: 'Babar Community Placement Cell',
        employerFullName: 'Super Administrator',
        industry: 'Community & Education',
        city: 'Rajkot',
        contactEmail: 'careers@babarcommunity.test',
        description: 'Official community career & placement desk.',
        verificationStatus: VerificationStatus.VERIFIED,
        isVerified: true,
        isActive: true,
      },
    });
  }

  // 12. Seed Cities & City Administration Teams (Rajkot as Central Fallback City)
  const seedCities = [
    { code: 'RAJKOT', name: 'Rajkot', state: 'Gujarat', district: 'Rajkot', isFallbackCentral: true },
    { code: 'AHMEDABAD', name: 'Ahmedabad', state: 'Gujarat', district: 'Ahmedabad', isFallbackCentral: false },
    { code: 'SURAT', name: 'Surat', state: 'Gujarat', district: 'Surat', isFallbackCentral: false },
    { code: 'VADODARA', name: 'Vadodara', state: 'Gujarat', district: 'Vadodara', isFallbackCentral: false },
    { code: 'BHAVNAGAR', name: 'Bhavnagar', state: 'Gujarat', district: 'Bhavnagar', isFallbackCentral: false },
  ];

  const cityRecords: Record<string, { id: string; name: string }> = {};
  for (const c of seedCities) {
    const rec = await prisma.city.upsert({
      where: { code: c.code },
      update: { name: c.name, state: c.state, district: c.district, isFallbackCentral: c.isFallbackCentral, isActive: true },
      create: { ...c, isActive: true },
    });
    cityRecords[c.code] = { id: rec.id, name: rec.name };
  }

  const cityAdminPass = process.env.SEED_DEMO_PASSWORD || 'BabarDemo@2026';
  const cityAdminPassHash = await argon2.hash(cityAdminPass);
  const cityAdminRole = await prisma.role.findUnique({ where: { code: RoleCode.CITY_ADMIN } });

  const cityAdminAccounts = [
    {
      email: 'rajkot.admin@babarcommunity.test',
      fullName: 'Rajkot Central City Admin',
      cityCode: 'RAJKOT',
      assignments: [
        { departmentCode: 'ALL' as const, roleTitle: 'Rajkot City Admin' },
        { departmentCode: 'MATRIMONIAL' as const, roleTitle: 'Rajkot Matrimonial Manager' },
        { departmentCode: 'JOBS' as const, roleTitle: 'Rajkot Jobs Manager' },
        { departmentCode: 'EVENTS' as const, roleTitle: 'Rajkot Events Manager' },
        { departmentCode: 'CONVENTIONS' as const, roleTitle: 'Rajkot Conventions Manager' },
        { departmentCode: 'SUPPORT' as const, roleTitle: 'Rajkot Member Support Team' },
      ],
    },
    {
      email: 'ahmedabad.admin@babarcommunity.test',
      fullName: 'Ahmedabad City Admin',
      cityCode: 'AHMEDABAD',
      assignments: [
        { departmentCode: 'ALL' as const, roleTitle: 'Ahmedabad City Admin' },
      ],
    },
    {
      email: 'surat.admin@babarcommunity.test',
      fullName: 'Surat City Admin',
      cityCode: 'SURAT',
      assignments: [
        { departmentCode: 'ALL' as const, roleTitle: 'Surat City Admin' },
      ],
    },
  ];

  const superAdminRec = await prisma.user.findUnique({ where: { email: 'superadmin@babarcommunity.test' } });
  if (superAdminRec) {
    const existingMain = await prisma.websiteAdmin.findFirst({
      where: { userId: superAdminRec.id, tier: 'MAIN_WEBSITE_ADMIN' },
    });
    if (!existingMain) {
      const mainAdmin = await prisma.websiteAdmin.create({
        data: {
          userId: superAdminRec.id,
          cityId: null,
          tier: 'MAIN_WEBSITE_ADMIN',
          roleCode: RoleCode.SUPER_ADMIN,
          departmentCode: 'ALL',
          fullName: superAdminRec.fullName,
          designationEn: 'Main Website Administrator',
          designationGu: 'મુખ્ય વેબસાઇટ સંચાલક',
          designationHi: 'मुख्य वेबसाइट प्रशासक',
          responsibilityEn:
            'Manages the complete Babar Community Digital Platform, oversees all city administrators, configures global permissions, and reviews city operations.',
          responsibilityGu:
            'સમગ્ર બાબર સમાજ ડિજિટલ પ્લેટફોર્મ, તમામ શહેર સંચાલકો, વૈશ્વિક પરવાનગીઓ અને શહેર-સ્તરીય કામગીરીનું સંચાલન કરે છે.',
          responsibilityHi:
            'संपूर्ण बाबर समाज डिजिटल प्लेटफॉर्म, सभी शहर प्रशासकों, वैश्विक अनुमतियों और शहर-स्तरीय संचालन का प्रबंधन करते हैं।',
          permissionsJson: Object.values(PERMISSIONS),
          isActive: true,
          sortOrder: 1,
        },
      });
      await prisma.websiteAdminHistory.create({
        data: {
          websiteAdminId: mainAdmin.id,
          action: 'APPOINTED',
          newRoleCode: RoleCode.SUPER_ADMIN,
          newPermissionsJson: Object.values(PERMISSIONS),
          reason: 'Initial Main Website Administrator appointment',
          actorId: superAdminRec.id,
        },
      });
    }
  }

  for (const ca of cityAdminAccounts) {
    const u = await prisma.user.upsert({
      where: { email: ca.email },
      update: { fullName: ca.fullName, isActive: true, emailVerified: true },
      create: {
        email: ca.email,
        fullName: ca.fullName,
        passwordHash: cityAdminPassHash,
        preferredLanguage: LocaleCode.en,
        emailVerified: true,
        emailVerifiedAt: new Date(),
        privacyConsentAt: new Date(),
        termsAcceptedAt: new Date(),
        isActive: true,
      },
    });
    if (cityAdminRole) {
      const hasUr = await prisma.userRole.findFirst({
        where: { userId: u.id, roleId: cityAdminRole.id, departmentId: null },
      });
      if (!hasUr) {
        await prisma.userRole.create({
          data: { userId: u.id, roleId: cityAdminRole.id },
        });
      }
    }
    const cityRec = cityRecords[ca.cityCode];
    if (cityRec) {
      // Ensure every city administrator also has a central MemberProfile with consistent Member ID
      await prisma.memberProfile.upsert({
        where: { userId: u.id },
        update: {
          fullName: ca.fullName,
          city: cityRec.name,
          cityId: cityRec.id,
          assignedCityId: cityRec.id,
          verificationStatus: VerificationStatus.VERIFIED,
        },
        create: {
          userId: u.id,
          memberNumber: `BC-${ca.cityCode.slice(0, 3)}-ADM`,
          fullName: ca.fullName,
          city: cityRec.name,
          cityId: cityRec.id,
          assignedCityId: cityRec.id,
          verificationStatus: VerificationStatus.VERIFIED,
          verifiedAt: new Date(),
        },
      });

      for (const asgn of ca.assignments) {
        await prisma.cityAdminAssignment.upsert({
          where: {
            cityId_userId_departmentCode: {
              cityId: cityRec.id,
              userId: u.id,
              departmentCode: asgn.departmentCode,
            },
          },
          update: { roleTitle: asgn.roleTitle, isActive: true },
          create: {
            cityId: cityRec.id,
            userId: u.id,
            departmentCode: asgn.departmentCode,
            roleTitle: asgn.roleTitle,
            isActive: true,
          },
        });
      }

      const existingWebAdmin = await prisma.websiteAdmin.findFirst({
        where: { userId: u.id, cityId: cityRec.id, tier: 'CITY_ADMIN' },
      });
      if (!existingWebAdmin) {
        const cityAdminPerms =
          ROLE_DEFINITIONS.find((r) => r.code === RoleCode.CITY_ADMIN)?.permissions || [];
        const pageMatrix = buildPagePermissionMatrix({
          departmentCode: 'ALL',
          permissionCodes: cityAdminPerms,
        });
        const createdWa = await prisma.websiteAdmin.create({
          data: {
            userId: u.id,
            cityId: cityRec.id,
            tier: 'CITY_ADMIN',
            roleCode: RoleCode.CITY_ADMIN,
            departmentCode: 'ALL',
            fullName: ca.fullName,
            designationEn: `${cityRec.name} City Website Admin`,
            designationGu: `${cityRec.name} શહેર વેબસાઇટ એડમિન`,
            designationHi: `${cityRec.name} शहर वेबसाइट एडमिन`,
            responsibilityEn: `Manages ${cityRec.name} member verifications, local events, approved city announcements, and city-level community reporting.`,
            responsibilityGu: `${cityRec.name} શહેરના સભ્યોની ચકાસણી, સ્થાનિક કાર્યક્રમો, શહેરની જાહેરાતો અને શહેર અહેવાલોનું સંચાલન કરે છે.`,
            responsibilityHi: `${cityRec.name} शहर के सदस्य सत्यापन, स्थानीय कार्यक्रम, शहर की घोषणाएं और शहर रिपोर्ट का प्रबंधन करते हैं।`,
            permissionsJson: cityAdminPerms,
            pagePermissionsJson: pageMatrix,
            isActive: true,
            sortOrder: ca.cityCode === 'RAJKOT' ? 1 : 2,
            appointedById: superAdminRec?.id || null,
            reportingToUserId: superAdminRec?.id || null,
          },
        });
        await prisma.websiteAdminHistory.create({
          data: {
            websiteAdminId: createdWa.id,
            action: 'APPOINTED',
            newCityId: cityRec.id,
            newRoleCode: RoleCode.CITY_ADMIN,
            newPermissionsJson: cityAdminPerms,
            reason: `Appointed as ${cityRec.name} City Website Administrator`,
            actorId: superAdminRec?.id || null,
          },
        });
      } else if (!existingWebAdmin.reportingToUserId && superAdminRec?.id) {
        await prisma.websiteAdmin.update({
          where: { id: existingWebAdmin.id },
          data: { reportingToUserId: superAdminRec.id },
        });
      }
    }
  }

  // 7. Seed Department-Scoped Managers (Rajkot Jobs, Events, Matrimonial) for Centralized Permission Isolation
  const deptManagerRole = await prisma.role.findUnique({
    where: { code: RoleCode.CITY_DEPARTMENT_MANAGER },
  });
  const rajkotCity = cityRecords['RAJKOT'];
  const rajkotCityAdmin = await prisma.user.findUnique({
    where: { email: 'rajkot.admin@babarcommunity.test' },
  });

  if (rajkotCity) {
    const deptManagers = [
      {
        email: 'rajkot.jobs@babarcommunity.test',
        fullName: 'Rajkot Jobs & Careers Manager (Demo)',
        memberNumber: 'BC-RJK-JOB1',
        departmentCode: 'JOBS' as const,
        designationEn: 'Rajkot Jobs Manager',
        designationGu: 'રાજકોટ નોકરી મેનેજર',
        designationHi: 'राजकोट नौकरी प्रबंधक',
        responsibilityEn:
          'Views and manages Rajkot job postings, reviews job applications, and monitors Rajkot recruitment reports.',
        permCodes: [
          PERMISSIONS.CITIES_READ,
          PERMISSIONS.JOBS_MANAGE,
          PERMISSIONS.JOBS_APPLICATIONS_MANAGE,
          PERMISSIONS.EMPLOYERS_MANAGE,
          PERMISSIONS.REPORTS_READ,
        ],
      },
      {
        email: 'rajkot.events@babarcommunity.test',
        fullName: 'Rajkot Events Coordinator (Demo)',
        memberNumber: 'BC-RJK-EVT1',
        departmentCode: 'EVENTS' as const,
        designationEn: 'Rajkot Events Manager',
        designationGu: 'રાજકોટ કાર્યક્રમ મેનેજર',
        designationHi: 'राजकोट कार्यक्रम प्रबंधक',
        responsibilityEn:
          'Creates and edits Rajkot community events, manages registrations, and publishes approved events.',
        permCodes: [
          PERMISSIONS.CITIES_READ,
          PERMISSIONS.EVENTS_MANAGE,
          PERMISSIONS.CONVENTIONS_MANAGE,
          PERMISSIONS.REPORTS_READ,
        ],
      },
      {
        email: 'rajkot.matrimonial@babarcommunity.test',
        fullName: 'Rajkot Matrimonial Coordinator (Demo)',
        memberNumber: 'BC-RJK-MAT1',
        departmentCode: 'MATRIMONIAL' as const,
        designationEn: 'Rajkot Matrimonial Manager',
        designationGu: 'રાજકોટ મેટ્રિમોનિયલ મેનેજર',
        designationHi: 'राजकोट वैवाहिक प्रबंधक',
        responsibilityEn:
          'Reviews and verifies Rajkot matrimonial biodata submissions, moderates photos, and manages matrimonial reports.',
        permCodes: [
          PERMISSIONS.CITIES_READ,
          PERMISSIONS.MATRIMONIAL_READ,
          PERMISSIONS.MATRIMONIAL_MODERATE,
          PERMISSIONS.MATRIMONIAL_REPORTS_MANAGE,
          PERMISSIONS.REPORTS_READ,
        ],
      },
    ];

    for (const dm of deptManagers) {
      const dmUser = await prisma.user.upsert({
        where: { email: dm.email },
        update: { fullName: dm.fullName, isActive: true, emailVerified: true },
        create: {
          email: dm.email,
          fullName: dm.fullName,
          passwordHash: cityAdminPassHash,
          preferredLanguage: LocaleCode.en,
          emailVerified: true,
          emailVerifiedAt: new Date(),
          privacyConsentAt: new Date(),
          termsAcceptedAt: new Date(),
          isActive: true,
        },
      });

      if (deptManagerRole) {
        const hasDmRole = await prisma.userRole.findFirst({
          where: { userId: dmUser.id, roleId: deptManagerRole.id, departmentId: null },
        });
        if (!hasDmRole) {
          await prisma.userRole.create({
            data: { userId: dmUser.id, roleId: deptManagerRole.id },
          });
        }
      }

      await prisma.memberProfile.upsert({
        where: { userId: dmUser.id },
        update: {
          fullName: dm.fullName,
          city: rajkotCity.name,
          cityId: rajkotCity.id,
          assignedCityId: rajkotCity.id,
          verificationStatus: VerificationStatus.VERIFIED,
        },
        create: {
          userId: dmUser.id,
          memberNumber: dm.memberNumber,
          fullName: dm.fullName,
          city: rajkotCity.name,
          cityId: rajkotCity.id,
          assignedCityId: rajkotCity.id,
          verificationStatus: VerificationStatus.VERIFIED,
          verifiedAt: new Date(),
        },
      });

      const pageMatrix = buildPagePermissionMatrix({
        departmentCode: dm.departmentCode,
        permissionCodes: dm.permCodes,
      });
      const derivedCodes = deriveBackendPermissionsFromMatrix(pageMatrix, true);

      await prisma.cityAdminAssignment.upsert({
        where: {
          cityId_userId_departmentCode: {
            cityId: rajkotCity.id,
            userId: dmUser.id,
            departmentCode: dm.departmentCode,
          },
        },
        update: {
          roleTitle: dm.designationEn,
          permissionsJson: derivedCodes,
          isActive: true,
        },
        create: {
          cityId: rajkotCity.id,
          userId: dmUser.id,
          departmentCode: dm.departmentCode,
          roleTitle: dm.designationEn,
          permissionsJson: derivedCodes,
          isActive: true,
        },
      });

      const existingDmWa = await prisma.websiteAdmin.findFirst({
        where: { userId: dmUser.id, cityId: rajkotCity.id, departmentCode: dm.departmentCode },
      });
      if (!existingDmWa) {
        const createdDm = await prisma.websiteAdmin.create({
          data: {
            userId: dmUser.id,
            cityId: rajkotCity.id,
            tier: 'CITY_TEAM_MANAGER',
            roleCode: RoleCode.CITY_DEPARTMENT_MANAGER,
            departmentCode: dm.departmentCode,
            fullName: dm.fullName,
            designationEn: dm.designationEn,
            designationGu: dm.designationGu,
            designationHi: dm.designationHi,
            responsibilityEn: dm.responsibilityEn,
            permissionsJson: derivedCodes,
            pagePermissionsJson: pageMatrix,
            isActive: true,
            sortOrder: 5,
            appointedById: superAdminRec?.id || null,
            reportingToUserId: rajkotCityAdmin?.id || superAdminRec?.id || null,
          },
        });
        await prisma.websiteAdminHistory.create({
          data: {
            websiteAdminId: createdDm.id,
            action: 'APPOINTED',
            newCityId: rajkotCity.id,
            newRoleCode: RoleCode.CITY_DEPARTMENT_MANAGER,
            newPermissionsJson: derivedCodes,
            reason: `Appointed as ${dm.designationEn}`,
            actorId: superAdminRec?.id || null,
          },
        });
      }
    }
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
