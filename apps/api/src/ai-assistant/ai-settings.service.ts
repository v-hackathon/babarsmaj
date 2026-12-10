import { Injectable } from '@nestjs/common';
import {
  AiAssistantSettings,
  AiLanguageCode,
  AiSuggestedQuestionItem,
  AuthUserSummary,
  PublicAiAssistantConfig,
} from '@babar/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';

const AI_SETTINGS_KEY = 'ai_assistant_settings';

export const DEFAULT_SUGGESTED_QUESTIONS: AiSuggestedQuestionItem[] = [
  {
    id: 'sq-about',
    category: 'ABOUT',
    en: 'What is Babar Community and its mission?',
    gu: 'બાબર કોમ્યુનિટી અને તેનો હેતુ શું છે?',
    hi: 'बाबर कम्युनिटी और इसका उद्देश्य क्या है?',
  },
  {
    id: 'sq-register',
    category: 'MEMBERSHIP',
    en: 'How do I register as a member and verify my profile?',
    gu: 'સભ્ય તરીકે નોંધણી કેવી રીતે કરવી અને પ્રોફાઇલ વેરિફાઇ કેવી રીતે કરવી?',
    hi: 'सदस्य के रूप में पंजीकरण और प्रोफ़ाइल सत्यापन कैसे करें?',
  },
  {
    id: 'sq-matrimonial',
    category: 'MATRIMONIAL',
    en: 'How does the Babar Community Matrimonial portal work?',
    gu: 'બાબર કોમ્યુનિટી મેટ્રિમોનિયલ પોર્ટલ કેવી રીતે કાર્ય કરે છે?',
    hi: 'बाबर कम्युनिटी मैट्रिमोनियल पोर्टल कैसे काम करता है?',
  },
  {
    id: 'sq-jobs',
    category: 'JOBS',
    en: 'How can I browse jobs or post a job as an employer?',
    gu: 'નોકરી કેવી રીતે શોધવી અથવા એમ્પ્લોયર તરીકે જોબ કેવી રીતે પોસ્ટ કરવી?',
    hi: 'नौकरी कैसे खोजें या नियोक्ता के रूप में नौकरी कैसे पोस्ट करें?',
  },
  {
    id: 'sq-events',
    category: 'EVENTS',
    en: 'What upcoming community events are available and how to register?',
    gu: 'આગામી સમાજના કાર્યક્રમો કયા છે અને રજિસ્ટ્રેશન કેવી રીતે કરવું?',
    hi: 'आगामी सामुदायिक कार्यक्रम कौन से हैं और पंजीकरण कैसे करें?',
  },
  {
    id: 'sq-scholarships',
    category: 'SCHOLARSHIPS',
    en: 'Who is eligible for student scholarships and how to apply?',
    gu: 'વિદ્યાર્થી શિષ્યવૃત્તિ માટે કોણ પાત્ર છે અને અરજી કેવી રીતે કરવી?',
    hi: 'छात्र छात्रवृत्ति के लिए कौन पात्र है और आवेदन कैसे करें?',
  },
  {
    id: 'sq-welfare',
    category: 'WELFARE',
    en: 'How do I request medical or social welfare assistance?',
    gu: 'તબીબી અથવા સામાજિક કલ્યાણ સહાય માટે અરજી કેવી રીતે કરવી?',
    hi: 'चिकित्सा या सामाजिक कल्याण सहायता के लिए आवेदन कैसे करें?',
  },
  {
    id: 'sq-cities',
    category: 'CITIES_ADMIN',
    en: 'Who are the city-wise website administrators?',
    gu: 'શહેર મુજબ વેબસાઇટ એડમિનિસ્ટ્રેટર કોણ છે?',
    hi: 'शहर-वार वेबसाइट प्रशासक कौन हैं?',
  },
];

export const DEFAULT_AI_ASSISTANT_SETTINGS: AiAssistantSettings = {
  enabled: true,
  enabledLanguages: ['en', 'gu', 'hi'],
  voiceInputEnabled: true,
  conversationHistoryEnabled: true,
  welcomeMessages: {
    en: 'Namaste! Welcome to Babar Community. How can I help you today?',
    gu: 'નમસ્તે! બાબર કોમ્યુનિટીમાં આપનું સ્વાગત છે. આજે હું આપની શું મદદ કરી શકું?',
    hi: 'नमस्ते! बाबर कम्युनिटी में आपका स्वागत है। आज मैं आपकी क्या मदद कर सकता हूँ?',
  },
  suggestedQuestions: DEFAULT_SUGGESTED_QUESTIONS,
  behaviorMode: 'STRICT_COMMUNITY',
  useExternalAiWhenConfigured: true,
  rateLimitPerMinute: 20,
  retentionDays: 30,
  supportPhone: '+91 79 2658 0000',
  supportEmail: 'support@babarcommunity.org',
  supportHours: 'Mon–Sat, 10:00 AM – 6:00 PM IST',
  supportPageUrl: '/contact',
};

@Injectable()
export class AiSettingsService {
  private cached: AiAssistantSettings | null = null;
  private cacheExpiresAt = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getSettings(bypassCache = false): Promise<AiAssistantSettings> {
    const now = Date.now();
    if (!bypassCache && this.cached && now < this.cacheExpiresAt) {
      return this.cached;
    }

    try {
      const record = await this.prisma.systemSetting.findUnique({
        where: { key: AI_SETTINGS_KEY },
      });
      if (!record?.value) {
        this.cached = DEFAULT_AI_ASSISTANT_SETTINGS;
        this.cacheExpiresAt = now + 3000;
        return this.cached;
      }
      const parsed = JSON.parse(record.value) as Partial<AiAssistantSettings>;
      const validLangs = (Array.isArray(parsed.enabledLanguages) ? parsed.enabledLanguages : ['en', 'gu', 'hi'])
        .filter((l): l is AiLanguageCode => l === 'en' || l === 'gu' || l === 'hi');

      const merged: AiAssistantSettings = {
        enabled: parsed.enabled !== undefined ? Boolean(parsed.enabled) : true,
        enabledLanguages: validLangs.length > 0 ? validLangs : ['en'],
        voiceInputEnabled:
          parsed.voiceInputEnabled !== undefined ? Boolean(parsed.voiceInputEnabled) : true,
        conversationHistoryEnabled:
          parsed.conversationHistoryEnabled !== undefined
            ? Boolean(parsed.conversationHistoryEnabled)
            : true,
        welcomeMessages: {
          en:
            parsed.welcomeMessages?.en?.trim() || DEFAULT_AI_ASSISTANT_SETTINGS.welcomeMessages.en,
          gu:
            parsed.welcomeMessages?.gu?.trim() || DEFAULT_AI_ASSISTANT_SETTINGS.welcomeMessages.gu,
          hi:
            parsed.welcomeMessages?.hi?.trim() || DEFAULT_AI_ASSISTANT_SETTINGS.welcomeMessages.hi,
        },
        suggestedQuestions:
          Array.isArray(parsed.suggestedQuestions) && parsed.suggestedQuestions.length > 0
            ? parsed.suggestedQuestions.slice(0, 12)
            : DEFAULT_AI_ASSISTANT_SETTINGS.suggestedQuestions,
        behaviorMode: parsed.behaviorMode === 'BALANCED' ? 'BALANCED' : 'STRICT_COMMUNITY',
        useExternalAiWhenConfigured:
          parsed.useExternalAiWhenConfigured !== undefined
            ? Boolean(parsed.useExternalAiWhenConfigured)
            : true,
        rateLimitPerMinute:
          typeof parsed.rateLimitPerMinute === 'number' && parsed.rateLimitPerMinute >= 5
            ? Math.min(120, Math.round(parsed.rateLimitPerMinute))
            : DEFAULT_AI_ASSISTANT_SETTINGS.rateLimitPerMinute,
        retentionDays:
          typeof parsed.retentionDays === 'number' && parsed.retentionDays >= 1
            ? Math.min(365, Math.round(parsed.retentionDays))
            : DEFAULT_AI_ASSISTANT_SETTINGS.retentionDays,
        supportPhone:
          typeof parsed.supportPhone === 'string' && parsed.supportPhone.trim()
            ? parsed.supportPhone.trim().slice(0, 40)
            : DEFAULT_AI_ASSISTANT_SETTINGS.supportPhone,
        supportEmail:
          typeof parsed.supportEmail === 'string' && parsed.supportEmail.trim()
            ? parsed.supportEmail.trim().slice(0, 120)
            : DEFAULT_AI_ASSISTANT_SETTINGS.supportEmail,
        supportHours:
          typeof parsed.supportHours === 'string' && parsed.supportHours.trim()
            ? parsed.supportHours.trim().slice(0, 120)
            : DEFAULT_AI_ASSISTANT_SETTINGS.supportHours,
        supportPageUrl:
          typeof parsed.supportPageUrl === 'string' && parsed.supportPageUrl.trim()
            ? parsed.supportPageUrl.trim().slice(0, 180)
            : DEFAULT_AI_ASSISTANT_SETTINGS.supportPageUrl,
      };
      this.cached = merged;
      this.cacheExpiresAt = now + 3000;
      return merged;
    } catch {
      return DEFAULT_AI_ASSISTANT_SETTINGS;
    }
  }

  async getPublicConfig(): Promise<PublicAiAssistantConfig> {
    const s = await this.getSettings();
    return {
      enabled: s.enabled,
      enabledLanguages: s.enabledLanguages,
      voiceInputEnabled: s.voiceInputEnabled,
      conversationHistoryEnabled: s.conversationHistoryEnabled,
      welcomeMessages: s.welcomeMessages,
      suggestedQuestions: s.suggestedQuestions,
      supportPhone: s.supportPhone,
      supportEmail: s.supportEmail,
      supportHours: s.supportHours,
      supportPageUrl: s.supportPageUrl,
    };
  }

  async updateSettings(
    actor: AuthUserSummary,
    body: Partial<AiAssistantSettings>,
  ): Promise<AiAssistantSettings> {
    const current = await this.getSettings(true);
    const validLangs = Array.isArray(body.enabledLanguages)
      ? body.enabledLanguages.filter(
          (l): l is AiLanguageCode => l === 'en' || l === 'gu' || l === 'hi',
        )
      : current.enabledLanguages;

    const next: AiAssistantSettings = {
      enabled: body.enabled !== undefined ? Boolean(body.enabled) : current.enabled,
      enabledLanguages: validLangs.length > 0 ? validLangs : ['en'],
      voiceInputEnabled:
        body.voiceInputEnabled !== undefined
          ? Boolean(body.voiceInputEnabled)
          : current.voiceInputEnabled,
      conversationHistoryEnabled:
        body.conversationHistoryEnabled !== undefined
          ? Boolean(body.conversationHistoryEnabled)
          : current.conversationHistoryEnabled,
      welcomeMessages: {
        en: body.welcomeMessages?.en?.trim() || current.welcomeMessages.en,
        gu: body.welcomeMessages?.gu?.trim() || current.welcomeMessages.gu,
        hi: body.welcomeMessages?.hi?.trim() || current.welcomeMessages.hi,
      },
      suggestedQuestions:
        Array.isArray(body.suggestedQuestions) && body.suggestedQuestions.length > 0
          ? body.suggestedQuestions.slice(0, 12)
          : current.suggestedQuestions,
      behaviorMode:
        body.behaviorMode === 'BALANCED' || body.behaviorMode === 'STRICT_COMMUNITY'
          ? body.behaviorMode
          : current.behaviorMode,
      useExternalAiWhenConfigured:
        body.useExternalAiWhenConfigured !== undefined
          ? Boolean(body.useExternalAiWhenConfigured)
          : current.useExternalAiWhenConfigured,
      rateLimitPerMinute:
        typeof body.rateLimitPerMinute === 'number'
          ? Math.max(5, Math.min(120, Math.round(body.rateLimitPerMinute)))
          : current.rateLimitPerMinute,
      retentionDays:
        typeof body.retentionDays === 'number'
          ? Math.max(1, Math.min(365, Math.round(body.retentionDays)))
          : current.retentionDays,
      supportPhone:
        typeof body.supportPhone === 'string' && body.supportPhone.trim()
          ? body.supportPhone.trim().slice(0, 40)
          : current.supportPhone,
      supportEmail:
        typeof body.supportEmail === 'string' && body.supportEmail.trim()
          ? body.supportEmail.trim().slice(0, 120)
          : current.supportEmail,
      supportHours:
        typeof body.supportHours === 'string' && body.supportHours.trim()
          ? body.supportHours.trim().slice(0, 120)
          : current.supportHours,
      supportPageUrl:
        typeof body.supportPageUrl === 'string' && body.supportPageUrl.trim()
          ? body.supportPageUrl.trim().slice(0, 180)
          : current.supportPageUrl,
    };

    await this.prisma.systemSetting.upsert({
      where: { key: AI_SETTINGS_KEY },
      update: {
        value: JSON.stringify(next),
      },
      create: {
        key: AI_SETTINGS_KEY,
        value: JSON.stringify(next),
        description: 'Babar Community AI Assistant configuration',
        isPublic: false,
      },
    });

    this.cached = next;
    this.cacheExpiresAt = Date.now() + 3000;

    await this.auditService.log({
      actorId: actor.id,
      action: 'AI_ASSISTANT_SETTINGS_UPDATED',
      entityType: 'SystemSetting',
      entityId: AI_SETTINGS_KEY,
      metadata: {
        enabled: next.enabled,
        enabledLanguages: next.enabledLanguages,
        behaviorMode: next.behaviorMode,
        rateLimitPerMinute: next.rateLimitPerMinute,
        retentionDays: next.retentionDays,
      },
    });

    return next;
  }
}
