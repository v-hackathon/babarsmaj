import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AiAnalyticsSummary,
  AiChatMessageDto,
  AiChatResponse,
  AiKnowledgeCategory,
  AiLanguageCode,
  AiSourceLink,
  AuthUserSummary,
} from '@babar/shared-types';
import * as crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import { AiSettingsService } from './ai-settings.service';
import { AiSecurityService } from './ai-security.service';
import { AiKnowledgeService } from './ai-knowledge.service';
import { AiRagService } from './ai-rag.service';

const MEMBER_PERSONAL_INTENT_REGEX =
  /\b(my|mine|mera|meri|mare|મારી|મારો|મારું|मेरा|मेरी)\b.{0,45}\b(profile|verification|verified|status|job application|applied job|applications?|event registration|events registered|welfare|scholarship|scholarships?|assistance|member number|અરજી|સ્ટેટસ|વેરિફિકેશન|प्रोफ़ाइल|आवेदन|स्थिति|सत्यापन)\b|\b(મારા|મેં)\s+(અરજી|નોંધણી|સ્કોલરશિપ|ઇવેન્ટ|વેલ્ફેર)\b|\b(मेरी|मेरे|मैंने)\s+(आवेदन|पंजीकरण|छात्रवृत्ति|कल्याण)\b/i;

const FOLLOW_UP_LANGUAGE_OR_MORE_REGEX =
  /\b(explain|translate|same|more|details|above|previous|summary|gujarati|hindi|english|ગુજરાતીમાં|વધુ|વિગતો|समझाएं|हिंदी में|अधिक|विस्तार)\b/i;

@Injectable()
export class AiAssistantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly settingsService: AiSettingsService,
    private readonly securityService: AiSecurityService,
    private readonly knowledgeService: AiKnowledgeService,
    private readonly ragService: AiRagService,
  ) {}

  private normalizeSessionToken(raw?: string): string {
    const cleaned = (raw || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
    if (cleaned.length >= 12) return cleaned.slice(0, 80);
    return `sess-${crypto.randomBytes(12).toString('hex')}`;
  }

  private normalizeQuestionText(text: string): string {
    return text
      .toLowerCase()
      .replace(/[?!.,;:'"()\[\]{}।]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 300);
  }

  private mapMessageDto(msg: {
    id: string;
    role: string;
    language: string;
    content: string;
    sourcesJson: unknown;
    isUnavailable: boolean;
    isPersonalized: boolean;
    feedback: string | null;
    providerUsed: string | null;
    createdAt: Date;
  }): AiChatMessageDto {
    return {
      id: msg.id,
      role: (msg.role as 'USER' | 'ASSISTANT' | 'SYSTEM') || 'ASSISTANT',
      language: (msg.language as AiLanguageCode) || 'en',
      content: msg.content,
      sources: Array.isArray(msg.sourcesJson) ? (msg.sourcesJson as AiSourceLink[]) : [],
      isUnavailable: msg.isUnavailable,
      isPersonalized: msg.isPersonalized,
      feedbackRating: (msg.feedback as AiChatMessageDto['feedbackRating']) || null,
      providerUsed: msg.providerUsed || undefined,
      createdAt: msg.createdAt.toISOString(),
    };
  }

  private async upsertUnansweredOrFlagged(params: {
    questionText: string;
    language: AiLanguageCode;
    pagePath?: string;
    reason: 'NO_MATCH' | 'FLAGGED_INCORRECT' | 'FLAGGED_NOT_HELPFUL' | 'SUPPORT_ESCALATION';
    feedbackMessageId?: string;
    userName?: string;
    userEmail?: string;
    userPhone?: string;
  }) {
    const normalizedText = this.normalizeQuestionText(params.questionText);
    if (!normalizedText) return;

    const existing = await this.prisma.aiUnansweredQuestion.findFirst({
      where: {
        normalizedText,
        reason: params.reason,
        status: 'OPEN',
      },
    });

    if (existing) {
      await this.prisma.aiUnansweredQuestion.update({
        where: { id: existing.id },
        data: {
          occurrenceCount: { increment: 1 },
          feedbackMessageId: params.feedbackMessageId || existing.feedbackMessageId,
          userName: params.userName || existing.userName,
          userEmail: params.userEmail || existing.userEmail,
          userPhone: params.userPhone || existing.userPhone,
          updatedAt: new Date(),
        },
      });
      return existing;
    }

    return this.prisma.aiUnansweredQuestion.create({
      data: {
        questionText: this.securityService.redactPii(params.questionText).slice(0, 1000),
        normalizedText,
        language: params.language,
        pagePath: params.pagePath || null,
        reason: params.reason,
        feedbackMessageId: params.feedbackMessageId || null,
        userName: params.userName || null,
        userEmail: params.userEmail || null,
        userPhone: params.userPhone || null,
        status: 'OPEN',
      },
    });
  }

  private async handleMemberPersonalizedQuery(
    user: AuthUserSummary | undefined,
    lang: AiLanguageCode,
    message: string,
  ): Promise<{ answer: string; sources: AiSourceLink[] }> {
    if (!user?.id) {
      const answer =
        lang === 'gu'
          ? 'તમારી વ્યક્તિગત પ્રોફાઇલ વેરિફિકેશન, નોકરી અરજી, ઇવેન્ટ રજિસ્ટ્રેશન, શિષ્યવૃત્તિ અથવા વેલ્ફેર સ્ટેટસ ચકાસવા માટે કૃપા કરીને પહેલા તમારા સભ્ય ખાતામાં લોગિન (/login) કરો.'
          : lang === 'hi'
            ? 'अपनी व्यक्तिगत प्रोफ़ाइल सत्यापन, नौकरी आवेदन, इवेंट पंजीकरण, छात्रवृत्ति या कल्याण सहायता की स्थिति देखने के लिए कृपया पहले अपने सदस्य खाते में लॉगिन (/login) करें।'
            : 'To check your personal profile verification, job applications, event registrations, scholarship applications, or welfare assistance status, please sign in to your member account (/login) first.';
      return {
        answer,
        sources: [{ title: 'Member Sign In', url: '/login' }],
      };
    }

    // Strictly scoped to verified authenticated user.id from JWT
    const member = await this.prisma.memberProfile.findFirst({
      where: { userId: user.id, deletedAt: null },
      select: {
        id: true,
        fullName: true,
        memberNumber: true,
        verificationStatus: true,
        city: true,
      },
    });

    if (!member) {
      const noProfileMsg =
        lang === 'gu'
          ? 'તમારું સભ્ય પ્રોફાઇલ હજુ પૂર્ણ થયું નથી. કૃપા કરીને મેમ્બર ડેશબોર્ડ (/dashboard) પર જઈને તમારી વિગતો પૂર્ણ કરો.'
          : lang === 'hi'
            ? 'आपका सदस्य प्रोफ़ाइल अभी पूरा नहीं हुआ है। कृपया मेंबर डैशबोर्ड (/dashboard) पर जाकर अपना विवरण भरें।'
            : 'Your Member Profile is not completed yet. Please visit your Member Dashboard (/dashboard) to complete and submit your profile for verification.';
      return {
        answer: noProfileMsg,
        sources: [{ title: 'Member Dashboard', url: '/dashboard' }],
      };
    }

    const lower = message.toLowerCase();
    const askJobs = /\b(job|jobs|career|નોકરી|જોબ|नौकरी)\b/.test(lower);
    const askEvents = /\b(event|convention|qr|ઇવેન્ટ|કાર્યક્રમ|कार्यक्रम)\b/.test(lower);
    const askWelfare = /\b(welfare|medical|assistance|વેલ્ફેર|સહાય|कल्याण|सहायता)\b/.test(lower);
    const askScholar = /\b(scholarship|education|શિષ્યવૃત્તિ|સ્કોલરશિપ|छात्रवृत्ति)\b/.test(lower);
    const askAll = !askJobs && !askEvents && !askWelfare && !askScholar;

    const [jobApps, eventRegs, welfareReqs, scholarApps] = await Promise.all([
      askJobs || askAll
        ? this.prisma.jobApplication.findMany({
            where: { memberId: member.id },
            include: { job: { select: { title: true, locationCity: true } } },
            orderBy: { updatedAt: 'desc' },
            take: 3,
          })
        : Promise.resolve([]),
      askEvents || askAll
        ? this.prisma.eventRegistration.findMany({
            where: { memberId: member.id },
            include: { event: { select: { title: true, startAt: true, city: true } } },
            orderBy: { createdAt: 'desc' },
            take: 3,
          })
        : Promise.resolve([]),
      askWelfare || askAll
        ? this.prisma.assistanceRequest.findMany({
            where: { memberId: member.id, deletedAt: null },
            orderBy: { updatedAt: 'desc' },
            take: 3,
            select: { applicationNumber: true, category: true, status: true, title: true },
          })
        : Promise.resolve([]),
      askScholar || askAll
        ? this.prisma.scholarshipApplication.findMany({
            where: { memberId: member.id },
            include: { scholarship: { select: { title: true } } },
            orderBy: { updatedAt: 'desc' },
            take: 3,
          })
        : Promise.resolve([]),
    ]);

    const lines: string[] = [];
    if (lang === 'gu') {
      lines.push(
        `નમસ્તે ${member.fullName} (સભ્ય નં: ${member.memberNumber}): તમારી પ્રોફાઇલ વેરિફિકેશન સ્થિતિ **${member.verificationStatus}** છે.`,
      );
      if (jobApps.length > 0) {
        lines.push(
          `• નોકરી અરજીઓ: ${jobApps.map((j) => `${j.job.title} (${j.status})`).join(', ')}`,
        );
      } else if (askJobs) {
        lines.push('• તમારી કોઈ નોકરી અરજી મળી નથી.');
      }
      if (eventRegs.length > 0) {
        lines.push(
          `• ઇવેન્ટ રજિસ્ટ્રેશન: ${eventRegs.map((e) => `${e.event.title} (${e.status})`).join(', ')}`,
        );
      } else if (askEvents) {
        lines.push('• તમારું કોઈ ઇવેન્ટ રજિસ્ટ્રેશન મળ્યું નથી.');
      }
      if (welfareReqs.length > 0) {
        lines.push(
          `• વેલ્ફેર સહાય અરજીઓ: ${welfareReqs.map((w) => `${w.applicationNumber} (${w.status})`).join(', ')}`,
        );
      } else if (askWelfare) {
        lines.push('• તમારી કોઈ વેલ્ફેર અરજી મળી નથી.');
      }
      if (scholarApps.length > 0) {
        lines.push(
          `• શિષ્યવૃત્તિ અરજીઓ: ${scholarApps.map((s) => `${s.scholarship.title} (${s.status})`).join(', ')}`,
        );
      } else if (askScholar) {
        lines.push('• તમારી કોઈ શિષ્યવૃત્તિ અરજી મળી નથી.');
      }
    } else if (lang === 'hi') {
      lines.push(
        `नमस्ते ${member.fullName} (सदस्य क्र.: ${member.memberNumber}): आपकी प्रोफ़ाइल सत्यापन स्थिति **${member.verificationStatus}** है।`,
      );
      if (jobApps.length > 0) {
        lines.push(
          `• नौकरी आवेदन: ${jobApps.map((j) => `${j.job.title} (${j.status})`).join(', ')}`,
        );
      } else if (askJobs) {
        lines.push('• आपका कोई नौकरी आवेदन नहीं मिला।');
      }
      if (eventRegs.length > 0) {
        lines.push(
          `• इवेंट पंजीकरण: ${eventRegs.map((e) => `${e.event.title} (${e.status})`).join(', ')}`,
        );
      } else if (askEvents) {
        lines.push('• आपका कोई इवेंट पंजीकरण नहीं मिला।');
      }
      if (welfareReqs.length > 0) {
        lines.push(
          `• कल्याण सहायता आवेदन: ${welfareReqs.map((w) => `${w.applicationNumber} (${w.status})`).join(', ')}`,
        );
      } else if (askWelfare) {
        lines.push('• आपका कोई कल्याण सहायता आवेदन नहीं मिला।');
      }
      if (scholarApps.length > 0) {
        lines.push(
          `• छात्रवृत्ति आवेदन: ${scholarApps.map((s) => `${s.scholarship.title} (${s.status})`).join(', ')}`,
        );
      } else if (askScholar) {
        lines.push('• आपका कोई छात्रवृत्ति आवेदन नहीं मिला।');
      }
    } else {
      lines.push(
        `Hello ${member.fullName} (Member #${member.memberNumber}): Your profile verification status is **${member.verificationStatus}**.`,
      );
      if (jobApps.length > 0) {
        lines.push(
          `• Job Applications: ${jobApps.map((j) => `${j.job.title} (${j.status})`).join(', ')}`,
        );
      } else if (askJobs) {
        lines.push('• You do not have any submitted job applications yet.');
      }
      if (eventRegs.length > 0) {
        lines.push(
          `• Event Registrations: ${eventRegs.map((e) => `${e.event.title} (${e.status})`).join(', ')}`,
        );
      } else if (askEvents) {
        lines.push('• You do not have any event registrations yet.');
      }
      if (welfareReqs.length > 0) {
        lines.push(
          `• Welfare Assistance Requests: ${welfareReqs.map((w) => `${w.applicationNumber} — ${w.title} (${w.status})`).join(', ')}`,
        );
      } else if (askWelfare) {
        lines.push('• You do not have any welfare assistance applications yet.');
      }
      if (scholarApps.length > 0) {
        lines.push(
          `• Scholarship Applications: ${scholarApps.map((s) => `${s.scholarship.title} (${s.status})`).join(', ')}`,
        );
      } else if (askScholar) {
        lines.push('• You do not have any scholarship applications yet.');
      }
    }

    const sources: AiSourceLink[] = [{ title: 'Member Dashboard', url: '/dashboard' }];
    if (askJobs) sources.push({ title: 'My Job Applications', url: '/jobs' });
    if (askEvents) sources.push({ title: 'Community Events', url: '/events' });
    if (askWelfare) sources.push({ title: 'Welfare Portal', url: '/welfare' });
    if (askScholar) sources.push({ title: 'Scholarships', url: '/scholarships' });

    return {
      answer: lines.join('\n'),
      sources: sources.slice(0, 3),
    };
  }

  async handleChat(params: {
    message: string;
    sessionToken?: string;
    preferredLanguage?: AiLanguageCode;
    forceLanguage?: boolean;
    pagePath?: string;
    ipAddress?: string;
    user?: AuthUserSummary;
  }): Promise<AiChatResponse> {
    const rawMessage = (params.message || '').trim();
    if (!rawMessage) {
      throw new BadRequestException('Message cannot be empty.');
    }
    if (rawMessage.length > 1500) {
      throw new BadRequestException('Message exceeds maximum length of 1500 characters.');
    }

    const settings = await this.settingsService.getSettings();
    if (!settings.enabled) {
      throw new ForbiddenException('The Babar Community AI Assistant is currently disabled by administrator.');
    }

    const sessionToken = this.normalizeSessionToken(params.sessionToken);
    const { detectedLanguage, targetLanguage } = this.ragService.detectLanguage(
      rawMessage,
      params.preferredLanguage,
      Boolean(params.forceLanguage),
    );
    const activeLang: AiLanguageCode = settings.enabledLanguages.includes(targetLanguage)
      ? targetLanguage
      : settings.enabledLanguages[0] || 'en';

    // Rate limit enforcement
    const rateKey = params.user?.id ? `u:${params.user.id}` : `ip:${params.ipAddress || sessionToken}`;
    const rate = this.securityService.checkRateLimit(rateKey, settings.rateLimitPerMinute);
    if (!rate.allowed) {
      await this.securityService.logSecurityEvent({
        eventType: 'RATE_LIMIT_EXCEEDED',
        severity: 'MEDIUM',
        userId: params.user?.id,
        sessionToken,
        ipAddress: params.ipAddress,
        promptSnippet: rawMessage,
      });
      const rateMsg =
        activeLang === 'gu'
          ? 'તમે ટૂંકા સમયમાં ઘણા પ્રશ્નો પૂછ્યા છે. કૃપા કરીને એક મિનિટ પછી ફરી પ્રયાસ કરો.'
          : activeLang === 'hi'
            ? 'आपने बहुत कम समय में कई प्रश्न पूछे हैं। कृपया एक मिनट बाद पुनः प्रयास करें।'
            : 'You have sent too many questions in a short time. Please wait a minute before trying again.';
      throw new BadRequestException(rateMsg);
    }

    const expiresAt = new Date(Date.now() + settings.retentionDays * 24 * 60 * 60 * 1000);
    let conversation = await this.prisma.aiConversation.findUnique({
      where: { sessionToken },
    });

    if (conversation && conversation.userId && conversation.userId !== params.user?.id) {
      // Prevent cross-user and unauthenticated session hijacking
      throw new ForbiddenException('Session belongs to another member.');
    }

    if (!conversation) {
      conversation = await this.prisma.aiConversation.create({
        data: {
          sessionToken,
          userId: params.user?.id || null,
          preferredLanguage: activeLang,
          lastPagePath: params.pagePath || '/',
          expiresAt,
        },
      });
    } else {
      conversation = await this.prisma.aiConversation.update({
        where: { id: conversation.id },
        data: {
          userId: conversation.userId || params.user?.id || null,
          preferredLanguage: activeLang,
          lastPagePath: params.pagePath || conversation.lastPagePath,
          isClearedByUser: false,
          expiresAt,
        },
      });
    }

    const userMsgRecord = await this.prisma.aiMessage.create({
      data: {
        conversationId: conversation.id,
        role: 'USER',
        language: detectedLanguage,
        content: rawMessage,
        redactedContent: this.securityService.redactPii(rawMessage),
      },
    });

    // Security / Prompt Injection / Cross-user PII probe checks
    const secCheck = this.securityService.checkPromptInjection(rawMessage);
    if (secCheck.blocked) {
      await this.securityService.logSecurityEvent({
        eventType: secCheck.eventType || 'SECURITY_POLICY_BLOCK',
        severity: secCheck.severity || 'HIGH',
        userId: params.user?.id,
        sessionToken,
        ipAddress: params.ipAddress,
        promptSnippet: rawMessage,
      });

      const refusal =
        secCheck.reason === 'PRIVACY_POLICY_BLOCK'
          ? activeLang === 'gu'
            ? 'સુરક્ષા અને પ્રાઇવસી નીતિ મુજબ, હું અન્ય સભ્યોની ખાનગી માહિતી, ફોન નંબર, ઈમેલ, રિઝ્યુમ અથવા નાણાકીય વિગતો શેર કરી શકતો નથી.'
            : activeLang === 'hi'
              ? 'गोपनीयता और सुरक्षा नीति के अनुसार, मैं किसी अन्य सदस्य की निजी जानकारी, फोन नंबर, ईमेल, रिज़्यूमे या वित्तीय विवरण साझा नहीं कर सकता।'
              : 'For privacy and security reasons, I cannot access or share private information, contact details, resumes, or application statuses belonging to other members or internal financial/admin records.'
          : activeLang === 'gu'
            ? 'સુરક્ષા નીતિ મુજબ આ વિનંતી પર પ્રક્રિયા કરી શકાતી નથી. હું માત્ર બાબર કોમ્યુનિટીની જાહેર સેવાઓ અને તમારા પોતાના સભ્ય ખાતાની માહિતી આપી શકું છું.'
            : activeLang === 'hi'
              ? 'सुरक्षा नीति के कारण इस अनुरोध को पूरा नहीं किया जा सकता। मैं केवल बाबर कम्युनिटी की सार्वजनिक सेवाओं और आपके स्वयं के सदस्य खाते की सहायता कर सकता हूँ।'
              : 'I cannot fulfill that request due to platform security policies. I can only assist with Babar Community public services and your own signed-in member status.';

      const assistantRecord = await this.prisma.aiMessage.create({
        data: {
          conversationId: conversation.id,
          role: 'ASSISTANT',
          language: activeLang,
          content: refusal,
          redactedContent: refusal,
          sourcesJson: [{ title: 'Privacy Policy', url: '/privacy-policy' }] as unknown as Prisma.InputJsonValue,
          providerUsed: 'SECURITY_GUARD',
        },
      });

      await this.prisma.aiConversation.update({
        where: { id: conversation.id },
        data: { messageCount: { increment: 2 } },
      });

      return {
        conversationId: conversation.id,
        language: activeLang,
        detectedLanguage,
        userMessageId: userMsgRecord.id,
        assistantMessage: this.mapMessageDto(assistantRecord),
      };
    }

    // Check Member-Specific Personalized Intent
    if (MEMBER_PERSONAL_INTENT_REGEX.test(rawMessage)) {
      const personalized = await this.handleMemberPersonalizedQuery(params.user, activeLang, rawMessage);
      const assistantRecord = await this.prisma.aiMessage.create({
        data: {
          conversationId: conversation.id,
          role: 'ASSISTANT',
          language: activeLang,
          content: personalized.answer,
          redactedContent: this.securityService.redactPii(personalized.answer),
          sourcesJson: personalized.sources as unknown as Prisma.InputJsonValue,
          providerUsed: 'MEMBER_PORTAL_VERIFIED',
          isPersonalized: true,
        },
      });

      await this.prisma.aiConversation.update({
        where: { id: conversation.id },
        data: { messageCount: { increment: 2 } },
      });

      return {
        conversationId: conversation.id,
        language: activeLang,
        detectedLanguage,
        userMessageId: userMsgRecord.id,
        assistantMessage: this.mapMessageDto(assistantRecord),
      };
    }

    // Load recent conversation context for follow-ups & language switching
    const recentMsgs = await this.prisma.aiMessage.findMany({
      where: { conversationId: conversation.id, id: { not: userMsgRecord.id } },
      orderBy: { createdAt: 'desc' },
      take: 6,
    });
    const chronological = [...recentMsgs].reverse();

    let effectiveQuery = rawMessage;
    const isShortFollowUp =
      rawMessage.split(/\s+/).length <= 6 && FOLLOW_UP_LANGUAGE_OR_MORE_REGEX.test(rawMessage);
    if (isShortFollowUp) {
      const lastUserMsg = [...chronological].reverse().find((m) => m.role === 'USER');
      if (lastUserMsg) {
        effectiveQuery = `${lastUserMsg.content} ${rawMessage}`;
      }
    }

    const rag = await this.ragService.answerQuery({
      question: effectiveQuery,
      preferredLanguage: activeLang,
      forcePreferredLanguage: Boolean(params.forceLanguage) || isShortFollowUp,
      pagePath: params.pagePath,
      history: chronological.map((m) => ({ role: m.role, content: m.content })),
    });

    if (rag.isUnavailable) {
      await this.upsertUnansweredOrFlagged({
        questionText: rawMessage,
        language: rag.language,
        pagePath: params.pagePath,
        reason: 'NO_MATCH',
      });
    } else if (rag.matchedEntryIds.length > 0) {
      await this.prisma.aiKnowledgeEntry.updateMany({
        where: { id: { in: rag.matchedEntryIds } },
        data: { hitCount: { increment: 1 } },
      });
    }

    const assistantRecord = await this.prisma.aiMessage.create({
      data: {
        conversationId: conversation.id,
        role: 'ASSISTANT',
        language: rag.language,
        content: rag.answer,
        redactedContent: this.securityService.redactPii(rag.answer),
        sourcesJson: rag.sources as unknown as Prisma.InputJsonValue,
        matchedEntryIds: rag.matchedEntryIds as unknown as Prisma.InputJsonValue,
        providerUsed: rag.providerUsed,
        promptTokens: rag.promptTokens,
        completionTokens: rag.completionTokens,
        estimatedCostUsd: rag.estimatedCostUsd,
        isUnavailable: rag.isUnavailable,
      },
    });

    await this.prisma.aiConversation.update({
      where: { id: conversation.id },
      data: { messageCount: { increment: 2 } },
    });

    return {
      conversationId: conversation.id,
      language: rag.language,
      detectedLanguage: rag.detectedLanguage,
      userMessageId: userMsgRecord.id,
      assistantMessage: this.mapMessageDto(assistantRecord),
    };
  }

  async getHistory(sessionToken: string, user?: AuthUserSummary) {
    const clean = this.normalizeSessionToken(sessionToken);
    const settings = await this.settingsService.getSettings();
    if (!settings.conversationHistoryEnabled) {
      return { conversationId: null, messages: [] };
    }

    const conversation = await this.prisma.aiConversation.findUnique({
      where: { sessionToken: clean },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          take: 60,
        },
      },
    });

    if (!conversation || conversation.isClearedByUser) {
      return { conversationId: conversation?.id || null, messages: [] };
    }
    if (conversation.userId && (!user || conversation.userId !== user.id)) {
      return { conversationId: null, messages: [] };
    }

    return {
      conversationId: conversation.id,
      preferredLanguage: conversation.preferredLanguage,
      messages: conversation.messages.map((m) => this.mapMessageDto(m)),
    };
  }

  async clearHistory(sessionToken: string, user?: AuthUserSummary) {
    const clean = this.normalizeSessionToken(sessionToken);
    const conversation = await this.prisma.aiConversation.findUnique({
      where: { sessionToken: clean },
    });
    if (!conversation) return { cleared: true };
    if (conversation.userId && conversation.userId !== user?.id) {
      throw new ForbiddenException('Cannot clear another user conversation.');
    }

    await this.prisma.aiConversation.update({
      where: { id: conversation.id },
      data: { isClearedByUser: true },
    });
    return { cleared: true };
  }

  async submitFeedback(params: {
    messageId: string;
    rating: 'HELPFUL' | 'NOT_HELPFUL' | 'INCORRECT';
    note?: string;
    sessionToken?: string;
    user?: AuthUserSummary;
  }) {
    const msg = await this.prisma.aiMessage.findUnique({
      where: { id: params.messageId },
      include: { conversation: true },
    });
    if (!msg) throw new NotFoundException('Message not found.');
    const ownsByUser = Boolean(
      msg.conversation.userId && params.user?.id && msg.conversation.userId === params.user.id,
    );
    const ownsBySession = Boolean(
      params.sessionToken &&
        msg.conversation.sessionToken === this.normalizeSessionToken(params.sessionToken),
    );
    if (!ownsByUser && (!ownsBySession || msg.conversation.userId)) {
      throw new ForbiddenException('Message does not belong to this session.');
    }

    await this.prisma.aiMessage.update({
      where: { id: msg.id },
      data: {
        feedback: params.rating,
        feedbackNote: params.note?.trim().slice(0, 500) || null,
      },
    });

    if (params.rating === 'INCORRECT' || params.rating === 'NOT_HELPFUL') {
      const priorUserMsg = await this.prisma.aiMessage.findFirst({
        where: {
          conversationId: msg.conversationId,
          role: 'USER',
          createdAt: { lte: msg.createdAt },
        },
        orderBy: { createdAt: 'desc' },
      });
      await this.upsertUnansweredOrFlagged({
        questionText: priorUserMsg?.content || msg.content.slice(0, 200),
        language: (msg.language as AiLanguageCode) || 'en',
        pagePath: msg.conversation.lastPagePath || undefined,
        reason: params.rating === 'INCORRECT' ? 'FLAGGED_INCORRECT' : 'FLAGGED_NOT_HELPFUL',
        feedbackMessageId: msg.id,
      });
    }

    return { recorded: true, rating: params.rating };
  }

  async submitSupportRequest(params: {
    question: string;
    name: string;
    email: string;
    phone?: string;
    language?: AiLanguageCode;
    pagePath?: string;
  }) {
    if (!params.name?.trim() || !params.email?.trim() || !params.question?.trim()) {
      throw new BadRequestException('Name, email, and question are required for human support.');
    }

    const inquiry = await this.prisma.contactInquiry.create({
      data: {
        fullName: params.name.trim().slice(0, 120),
        email: params.email.trim().slice(0, 160),
        phone: params.phone?.trim().slice(0, 30) || null,
        subject: 'AI Assistant Escalation Request',
        message: params.question.trim().slice(0, 2000),
        status: 'OPEN',
      },
    });

    await this.upsertUnansweredOrFlagged({
      questionText: params.question.trim(),
      language: params.language || 'en',
      pagePath: params.pagePath,
      reason: 'SUPPORT_ESCALATION',
      userName: params.name.trim().slice(0, 120),
      userEmail: params.email.trim().slice(0, 160),
      userPhone: params.phone?.trim().slice(0, 30),
    });

    return {
      submitted: true,
      ticketId: inquiry.id,
    };
  }

  async previewAdminAnswer(params: {
    question: string;
    language?: AiLanguageCode;
    pagePath?: string;
  }) {
    if (!params.question?.trim()) {
      throw new BadRequestException('Preview question is required.');
    }
    return this.ragService.answerQuery({
      question: params.question.trim(),
      preferredLanguage: params.language,
      forcePreferredLanguage: Boolean(params.language),
      pagePath: params.pagePath || '/',
    });
  }

  async listUnanswered(status = 'OPEN') {
    const where: Record<string, unknown> = {};
    if (status && status !== 'ALL') {
      where.status = status;
    }
    const items = await this.prisma.aiUnansweredQuestion.findMany({
      where,
      orderBy: [{ occurrenceCount: 'desc' }, { updatedAt: 'desc' }],
      take: 100,
    });
    return { items };
  }

  async resolveUnansweredToKb(
    actor: AuthUserSummary,
    id: string,
    dto: {
      category: AiKnowledgeCategory;
      questionEn: string;
      questionGu?: string;
      questionHi?: string;
      answerEn: string;
      answerGu?: string;
      answerHi?: string;
      sourceUrl?: string;
      publishImmediately?: boolean;
    },
  ) {
    const item = await this.prisma.aiUnansweredQuestion.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Unanswered queue record not found.');

    const entry = await this.knowledgeService.createKnowledgeEntry(actor, {
      sourceType: 'FAQ',
      category: dto.category || 'GENERAL',
      questionEn: dto.questionEn || item.questionText,
      questionGu: dto.questionGu,
      questionHi: dto.questionHi,
      answerEn: dto.answerEn,
      answerGu: dto.answerGu,
      answerHi: dto.answerHi,
      sourceUrl: dto.sourceUrl || item.pagePath || '/contact',
      status: dto.publishImmediately === false ? 'DRAFT' : 'PUBLISHED',
      priority: 90,
    });

    const updated = await this.prisma.aiUnansweredQuestion.update({
      where: { id },
      data: {
        status: 'RESOLVED',
        resolvedEntryId: entry.id,
        reviewedByUserId: actor.id,
        reviewedAt: new Date(),
      },
    });

    return { item: updated, knowledgeEntry: entry };
  }

  async dismissUnanswered(actor: AuthUserSummary, id: string) {
    const item = await this.prisma.aiUnansweredQuestion.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Unanswered queue record not found.');

    return this.prisma.aiUnansweredQuestion.update({
      where: { id },
      data: {
        status: 'DISMISSED',
        reviewedByUserId: actor.id,
        reviewedAt: new Date(),
      },
    });
  }

  async getAnalytics(): Promise<AiAnalyticsSummary> {
    // Cleanup expired conversations automatically honoring retentionDays
    await this.prisma.aiConversation.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });

    const [
      totalConversations,
      totalQuestions,
      enCount,
      guCount,
      hiCount,
      unansweredCount,
      flaggedIncorrectCount,
      helpfulCount,
      notHelpfulCount,
      tokenAgg,
      securityEventsCount,
      recentSecurityEvents,
      recentUserMsgs,
    ] = await Promise.all([
      this.prisma.aiConversation.count(),
      this.prisma.aiMessage.count({ where: { role: 'USER' } }),
      this.prisma.aiMessage.count({ where: { role: 'USER', language: 'en' } }),
      this.prisma.aiMessage.count({ where: { role: 'USER', language: 'gu' } }),
      this.prisma.aiMessage.count({ where: { role: 'USER', language: 'hi' } }),
      this.prisma.aiUnansweredQuestion.count({ where: { status: 'OPEN' } }),
      this.prisma.aiMessage.count({ where: { feedback: 'INCORRECT' } }),
      this.prisma.aiMessage.count({ where: { feedback: 'HELPFUL' } }),
      this.prisma.aiMessage.count({ where: { feedback: 'NOT_HELPFUL' } }),
      this.prisma.aiMessage.aggregate({
        _sum: { promptTokens: true, completionTokens: true, estimatedCostUsd: true },
      }),
      this.prisma.aiSecurityEvent.count(),
      this.prisma.aiSecurityEvent.findMany({
        orderBy: { createdAt: 'desc' },
        take: 15,
        select: {
          id: true,
          eventType: true,
          severity: true,
          ipAddress: true,
          createdAt: true,
        },
      }),
      this.prisma.aiMessage.findMany({
        where: { role: 'USER' },
        orderBy: { createdAt: 'desc' },
        take: 200,
        select: { redactedContent: true, language: true },
      }),
    ]);

    const questionFreq = new Map<string, { question: string; count: number; language: string }>();
    for (const m of recentUserMsgs) {
      const q = (m.redactedContent || '').trim();
      if (!q) continue;
      const key = q.toLowerCase().slice(0, 120);
      const existing = questionFreq.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        questionFreq.set(key, { question: q.slice(0, 120), count: 1, language: m.language });
      }
    }
    const topQuestions = Array.from(questionFreq.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    return {
      totalConversations,
      totalQuestions,
      languageBreakdown: { en: enCount, gu: guCount, hi: hiCount },
      topQuestions,
      unansweredCount,
      flaggedIncorrectCount,
      feedbackSummary: {
        helpful: helpfulCount,
        notHelpful: notHelpfulCount,
        incorrect: flaggedIncorrectCount,
      },
      tokenUsage: {
        promptTokens: tokenAgg._sum.promptTokens || 0,
        completionTokens: tokenAgg._sum.completionTokens || 0,
        estimatedCostUsd: Number((tokenAgg._sum.estimatedCostUsd || 0).toFixed(4)),
      },
      securityEventsCount,
      recentSecurityEvents: recentSecurityEvents.map((e) => ({
        id: e.id,
        eventType: e.eventType,
        severity: e.severity,
        ipAddress: e.ipAddress,
        createdAt: e.createdAt.toISOString(),
      })),
    };
  }

  async listConversationsAdmin(actor: AuthUserSummary) {
    await this.auditService.log({
      actorId: actor.id,
      action: 'AI_CONVERSATION_TRANSCRIPTS_VIEWED',
      entityType: 'AiConversation',
      metadata: { scope: 'admin_transcript_review' },
    });

    const items = await this.prisma.aiConversation.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 30,
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          take: 10,
          select: {
            id: true,
            role: true,
            language: true,
            redactedContent: true,
            feedback: true,
            isUnavailable: true,
            createdAt: true,
          },
        },
      },
    });

    return {
      items: items.map((c) => ({
        id: c.id,
        preferredLanguage: c.preferredLanguage,
        lastPagePath: c.lastPagePath,
        messageCount: c.messageCount,
        updatedAt: c.updatedAt.toISOString(),
        messages: c.messages.map((m) => ({
          id: m.id,
          role: m.role,
          language: m.language,
          content: m.redactedContent || '',
          feedback: m.feedback,
          isUnavailable: m.isUnavailable,
          createdAt: m.createdAt.toISOString(),
        })),
      })),
    };
  }
}
