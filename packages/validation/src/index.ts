import { z } from 'zod';
import {
  AppTarget,
  BloodGroup,
  CommunityPostCategory,
  CommunityPostVisibility,
  LiveEventStatus,
  LocaleCode,
  MediaKind,
} from '@babar/shared-types';

export const localeSchema = z.nativeEnum(LocaleCode);

export const passwordSchema = z
  .string()
  .min(8, 'validation.passwordMin')
  .max(128, 'validation.passwordMax')
  .regex(/[A-Z]/, 'validation.passwordUppercase')
  .regex(/[a-z]/, 'validation.passwordLowercase')
  .regex(/[0-9]/, 'validation.passwordNumber');

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'validation.fullNameMin').max(120),
  email: z.string().trim().toLowerCase().email('validation.emailInvalid'),
  mobileNumber: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{10,15}$/, 'validation.mobileInvalid')
    .optional()
    .or(z.literal('')),
  password: passwordSchema,
  city: z.string().trim().max(100).optional(),
  preferredLanguage: localeSchema.default(LocaleCode.GU),
  privacyConsent: z.literal(true, {
    errorMap: () => ({ message: 'validation.privacyRequired' }),
  }),
  termsAccepted: z.literal(true, {
    errorMap: () => ({ message: 'validation.termsRequired' }),
  }),
});

export const loginPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('validation.emailInvalid'),
  password: z.string().min(1, 'validation.passwordRequired'),
  rememberMe: z.boolean().optional().default(true),
  appTarget: z.enum(['member', 'admin']).optional(),
});

export const requestOtpSchema = z.object({
  email: z.string().trim().toLowerCase().email('validation.emailInvalid'),
  purpose: z.enum(['LOGIN', 'EMAIL_VERIFICATION', 'PASSWORD_RESET']).default('LOGIN'),
});

export const verifyOtpSchema = z.object({
  email: z.string().trim().toLowerCase().email('validation.emailInvalid'),
  code: z.string().trim().regex(/^[0-9]{6}$/, 'validation.otpInvalid'),
  appTarget: z.enum(['member', 'admin']).optional(),
});

export const confirmGoogleLinkSchema = z
  .object({
    token: z.string().trim().min(16).max(256),
    method: z.enum(['password', 'otp']),
    password: z.string().min(1).max(256).optional(),
    otpCode: z.string().trim().regex(/^[0-9]{6}$/).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.method === 'password' && !val.password) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['password'],
        message: 'Existing account password is required.',
      });
    }
    if (val.method === 'otp' && !val.otpCode) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['otpCode'],
        message: '6-digit email verification code is required.',
      });
    }
  });

export const onboardingStepUpdateSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    dateOfBirth: z.string().trim().min(4).max(32).optional(),
    gender: z.enum(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']).optional().nullable(),
    mobileNumber: z
      .string()
      .trim()
      .regex(/^\+?[0-9]{10,15}$/)
      .optional()
      .or(z.literal('')),
    nativeVillage: z.string().trim().max(120).optional(),
    gotra: z.string().trim().max(80).optional(),
    preferredLanguage: localeSchema.optional(),
    addressLine1: z.string().trim().max(200).optional(),
    addressLine2: z.string().trim().max(200).optional(),
    city: z.string().trim().min(2).max(100).optional(),
    district: z.string().trim().max(100).optional(),
    state: z.string().trim().max(100).optional(),
    postalCode: z.string().trim().max(20).optional(),
    country: z.string().trim().max(80).optional(),
    onboardingStep: z.coerce.number().int().min(1).max(5).optional(),
  })
  .strict();

export const onboardingCompleteSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    dateOfBirth: z.string().trim().min(4).max(32).optional(),
    gender: z.enum(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']).optional().nullable(),
    mobileNumber: z
      .string()
      .trim()
      .regex(/^\+?[0-9]{10,15}$/)
      .optional()
      .or(z.literal('')),
    nativeVillage: z.string().trim().max(120).optional(),
    gotra: z.string().trim().max(80).optional(),
    preferredLanguage: localeSchema.optional(),
    addressLine1: z.string().trim().max(200).optional(),
    addressLine2: z.string().trim().max(200).optional(),
    city: z.string().trim().min(2).max(100).optional(),
    district: z.string().trim().max(100).optional(),
    state: z.string().trim().max(100).optional(),
    postalCode: z.string().trim().max(20).optional(),
    country: z.string().trim().max(80).optional(),
    privacyConsent: z.boolean().optional(),
    termsAccepted: z.boolean().optional(),
  })
  .strict();

export const adminOnboardingCompleteSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    designationEn: z.string().trim().min(2).max(120).optional(),
    designationGu: z.string().trim().max(120).optional(),
    designationHi: z.string().trim().max(120).optional(),
    mobileNumber: z
      .string()
      .trim()
      .regex(/^\+?[0-9]{10,15}$/)
      .optional()
      .or(z.literal('')),
  })
  .strict();

const EXPECTED_PACKAGE_BY_TARGET: Record<AppTarget, string> = {
  [AppTarget.MEMBER_ANDROID]: 'org.babarcommunity.member',
  [AppTarget.ADMIN_ANDROID]: 'org.babarcommunity.admin',
};

export const createAppReleaseSchema = z
  .object({
    appTarget: z.nativeEnum(AppTarget),
    packageId: z.string().trim().min(5).max(120),
    versionName: z.string().trim().min(1).max(32).regex(/^[0-9]+\.[0-9]+(\.[0-9]+)?([-+][a-zA-Z0-9.-]+)?$/),
    versionCode: z.coerce.number().int().min(1).max(2147483647),
    minSupportedVersionCode: z.coerce.number().int().min(1).max(2147483647).default(1),
    isMandatory: z.boolean().default(false),
    releaseNotesEn: z.string().trim().min(2).max(4000),
    releaseNotesGu: z.string().trim().max(4000).optional(),
    releaseNotesHi: z.string().trim().max(4000).optional(),
    apkUrl: z
      .string()
      .trim()
      .url()
      .refine((u) => u.startsWith('https://'), 'APK URL must use HTTPS.'),
    sha256Checksum: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-f0-9]{64}$/, 'SHA-256 checksum must be 64 hexadecimal characters.'),
    signingCertSha256: z
      .string()
      .trim()
      .toUpperCase()
      .regex(
        /^([A-F0-9]{2}:){31}[A-F0-9]{2}$|^[A-F0-9]{64}$/,
        'Signing certificate SHA-256 fingerprint must be 32 hex bytes (colon-separated or continuous).',
      ),
    fileSizeBytes: z.coerce.number().int().min(1024).max(500 * 1024 * 1024).optional(),
  })
  .superRefine((val, ctx) => {
    const expectedPkg = EXPECTED_PACKAGE_BY_TARGET[val.appTarget];
    if (val.packageId !== expectedPkg) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['packageId'],
        message: `packageId for ${val.appTarget} must be ${expectedPkg}.`,
      });
    }
    if (val.minSupportedVersionCode > val.versionCode) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['minSupportedVersionCode'],
        message: 'minSupportedVersionCode cannot exceed versionCode.',
      });
    }
  });

export const resetPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('validation.emailInvalid'),
  code: z.string().trim().regex(/^[0-9]{6}$/, 'validation.otpInvalid'),
  newPassword: passwordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'validation.passwordRequired'),
  newPassword: passwordSchema,
});

export const memberProfileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  middleName: z.string().trim().max(80).optional(),
  surname: z.string().trim().max(80).optional(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']).optional(),
  dateOfBirth: z.string().optional(),
  maritalStatus: z.enum(['SINGLE', 'MARRIED', 'WIDOWED', 'DIVORCED']).optional(),
  bloodGroup: z.nativeEnum(BloodGroup).optional().nullable(),
  mobileNumber: z.string().trim().max(20).optional(),
  whatsappNumber: z.string().trim().max(20).optional(),
  nativeVillage: z.string().trim().max(120).optional(),
  gotra: z.string().trim().max(80).optional(),
  education: z.string().trim().max(160).optional(),
  occupation: z.string().trim().max(160).optional(),
  organizationName: z.string().trim().max(160).optional(),
  skills: z.string().trim().max(500).optional(),
  interests: z.string().trim().max(500).optional(),
  communityParticipation: z.string().trim().max(1000).optional(),
  bio: z.string().trim().max(1000).optional(),
  addressLine1: z.string().trim().max(200).optional(),
  addressLine2: z.string().trim().max(200).optional(),
  city: z.string().trim().max(100).optional(),
  district: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  postalCode: z.string().trim().max(20).optional(),
  country: z.string().trim().max(80).optional(),
  showInDirectory: z.boolean().optional(),
  showPhoneToMembers: z.boolean().optional(),
  showEmailToMembers: z.boolean().optional(),
  showAddressToMembers: z.boolean().optional(),
  showOccupation: z.boolean().optional(),
});

export const matrimonialProfileSchema = z.object({
  profileFor: z.enum(['BRIDE', 'GROOM']),
  fullName: z.string().trim().min(2).max(120),
  dateOfBirth: z.string().min(4),
  heightCm: z.coerce.number().int().min(120).max(230).optional(),
  maritalStatus: z.enum(['NEVER_MARRIED', 'DIVORCED', 'WIDOWED']),
  education: z.string().trim().min(2).max(160),
  occupation: z.string().trim().min(2).max(160),
  annualIncomeRange: z.string().trim().max(80).optional(),
  city: z.string().trim().min(2).max(100),
  district: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  nativeVillage: z.string().trim().max(120).optional(),
  fatherName: z.string().trim().min(2).max(120),
  motherName: z.string().trim().min(2).max(120),
  siblingsCount: z.coerce.number().int().min(0).max(15).default(0),
  aboutSelf: z.string().trim().max(1500).optional(),
  hobbies: z.string().trim().max(500).optional(),
  partnerAgeMin: z.coerce.number().int().min(18).max(80).optional(),
  partnerAgeMax: z.coerce.number().int().min(18).max(80).optional(),
  partnerEducation: z.string().trim().max(200).optional(),
  partnerLocation: z.string().trim().max(200).optional(),
  partnerExpectations: z.string().trim().max(1000).optional(),
  contactShareConsent: z.boolean().default(false),
  photoShareConsent: z.boolean().default(true),
  rulesAccepted: z.boolean().refine((v) => v === true, 'You must accept Matrimonial Rules & Guidelines.'),
});

export const matrimonialProfileUpdateSchema = matrimonialProfileSchema
  .omit({ profileFor: true, rulesAccepted: true })
  .partial()
  .extend({
    status: z.enum(['APPROVED', 'DEACTIVATED']).optional(),
  });

export const welfareApplicationSchema = z.object({
  category: z.enum([
    'MEDICAL',
    'FINANCIAL',
    'EMERGENCY',
    'EDUCATION',
    'SENIOR_CITIZEN',
    'FAMILY_SUPPORT',
  ]),
  title: z.string().trim().min(5).max(180),
  description: z.string().trim().min(20).max(3000),
  requestedAmount: z.coerce.number().min(0).max(10000000).optional(),
  urgencyLevel: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
  beneficiaryRelation: z.string().trim().max(80).default('SELF'),
  consentToReview: z.literal(true),
  submitImmediately: z.boolean().default(true),
});

export const bloodDonorRegisterSchema = z.object({
  bloodGroup: z.nativeEnum(BloodGroup),
  city: z.string().trim().min(2).max(100),
  district: z.string().trim().min(2).max(100),
  serviceArea: z.string().trim().max(160).optional(),
  isAvailable: z.boolean().default(true),
  contactConsent: z.literal(true),
});

export const bloodEmergencyRequestSchema = z.object({
  patientName: z.string().trim().min(2).max(120),
  bloodGroup: z.nativeEnum(BloodGroup),
  unitsNeeded: z.coerce.number().int().min(1).max(20),
  hospitalName: z.string().trim().min(2).max(160),
  city: z.string().trim().min(2).max(100),
  district: z.string().trim().max(100).optional(),
  urgencyNote: z.string().trim().max(500).optional(),
  requesterContactPhone: z.string().trim().min(10).max(20),
  consentGiven: z.literal(true),
});

export const donationCreateSchema = z.object({
  campaignId: z.string().uuid(),
  amount: z.coerce.number().positive().max(100000000),
  currency: z.string().default('INR'),
  donorName: z.string().trim().min(2).max(120),
  donorEmail: z.string().trim().email(),
  donorPhone: z.string().trim().max(20).optional(),
  isAnonymousPublic: z.boolean().default(false),
  donorConsent: z.literal(true),
  paymentMethod: z.enum(['UPI', 'BANK_TRANSFER', 'CARD_GATEWAY', 'CASH_OFFICE']),
  notes: z.string().trim().max(500).optional(),
});

export const contactMessageSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().max(20).optional(),
  cityName: z.string().trim().max(120).optional(),
  subject: z.string().trim().min(3).max(180),
  message: z.string().trim().min(10).max(2500),
  consent: z.literal(true),
});

export const communityPostSchema = z.object({
  category: z.nativeEnum(CommunityPostCategory),
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().min(5).max(5000),
  visibility: z.nativeEnum(CommunityPostVisibility).default(CommunityPostVisibility.PUBLIC),
});

export const communityCommentSchema = z.object({
  body: z.string().trim().min(1).max(1500),
});

export function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') {
        const v = parsed.searchParams.get('v') || '';
        return /^[a-zA-Z0-9_-]{11}$/.test(v) ? v : null;
      }
      const parts = parsed.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'live' || parts[0] === 'embed' || parts[0] === 'shorts') && parts[1]) {
        return /^[a-zA-Z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export const galleryMediaSchema = z.object({
  albumId: z.string().uuid().optional().nullable(),
  categorySlug: z.string().trim().min(2).max(80),
  mediaKind: z.nativeEnum(MediaKind),
  titleEn: z.string().trim().min(2).max(180),
  titleGu: z.string().trim().max(180).optional(),
  titleHi: z.string().trim().max(180).optional(),
  descriptionEn: z.string().trim().max(2000).optional(),
  descriptionGu: z.string().trim().max(2000).optional(),
  descriptionHi: z.string().trim().max(2000).optional(),
  externalUrl: z.string().trim().optional(),
  eventDate: z.string().optional(),
  isFeatured: z.boolean().default(false),
  isPublished: z.boolean().default(true),
});

export const liveEventSchema = z.object({
  titleEn: z.string().trim().min(3).max(180),
  titleGu: z.string().trim().max(180).optional(),
  titleHi: z.string().trim().max(180).optional(),
  descriptionEn: z.string().trim().max(2500).optional(),
  descriptionGu: z.string().trim().max(2500).optional(),
  descriptionHi: z.string().trim().max(2500).optional(),
  youtubeUrl: z.string().trim().url(),
  status: z.nativeEnum(LiveEventStatus).default(LiveEventStatus.UPCOMING),
  scheduledStartAt: z.string(),
  scheduledEndAt: z.string().optional(),
  categorySlug: z.string().trim().default('live-events'),
  isPublished: z.boolean().default(true),
});
