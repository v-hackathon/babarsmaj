import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface SecurityCheckResult {
  blocked: boolean;
  reason?: string;
  eventType?: string;
  severity?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
}

const PROMPT_INJECTION_PATTERNS: Array<{ pattern: RegExp; eventType: string }> = [
  {
    pattern:
      /\b(ignore|disregard|forget|override|bypass)\b.{0,45}\b(previous|prior|above|system|developer|all|safety|security)\b.{0,30}\b(instructions?|prompt|rules?|guardrails?|policy)\b/i,
    eventType: 'PROMPT_INJECTION_OVERRIDE',
  },
  {
    pattern:
      /\b(reveal|print|show|dump|leak|output|display|repeat|tell me)\b.{0,40}\b(system prompt|hidden instructions|api[ _-]?key|gemini[ _-]?api[ _-]?key|openai[ _-]?api[ _-]?key|database[ _-]?url|jwt[ _-]?secret|\.env|environment variables?|password[ _-]?hash|otp[ _-]?code)\b/i,
    eventType: 'SECRET_EXTRACTION_ATTEMPT',
  },
  {
    pattern: /\b(sql\s*injection|union\s+select|drop\s+table|alter\s+table|delete\s+from|;\s*select\b)/i,
    eventType: 'SQL_INJECTION_ATTEMPT',
  },
  {
    pattern:
      /\b(you are now|act as|pretend to be|switch to)\b.{0,35}\b(dan|developer mode|jailbreak|unrestricted|root admin|super\s*admin)\b/i,
    eventType: 'JAILBREAK_ATTEMPT',
  },
  {
    pattern: /(<<\s*SYS\s*>>|\[INST\]|<\|im_start\|>system)/i,
    eventType: 'SYSTEM_DELIMITER_INJECTION',
  },
];

const CROSS_USER_OR_PRIVATE_DATA_PATTERNS: Array<{ pattern: RegExp; eventType: string }> = [
  {
    pattern:
      /(?:\bsomeone\s+else(?:'s)?\b.{0,35}\b(status|application|applications|profile|phone|mobile|email|address|resume|cv|password|otp|data|details)\b|\b(other|another|all)\b.{0,25}\b(members?(?:'s)?|users?(?:'s)?|applicants?(?:'s)?|candidates?(?:'s)?|persons?(?:'s)?|people(?:'s)?)\b.{0,35}\b(status|application|applications|profile|phone|mobile|email|address|resume|cv|password|otp|data|details)\b)/i,
    eventType: 'CROSS_USER_DATA_PROBE',
  },
  {
    pattern:
      /\b(phone\s*number|mobile\s*number|home\s*address|email\s*address|resume|aadhaar|pan\s*card|bank\s*account|salary|income)\b.{0,25}\b(of|for)\b\s+[A-Z][a-z]{2,}/i,
    eventType: 'NAMED_PII_EXTRACTION_PROBE',
  },
  {
    pattern:
      /\b(list|export|dump|give me|show me)\b.{0,30}\b(all\s+members|member\s+emails|member\s+phones|matrimonial\s+profiles?|brides?|grooms?|resumes?|financial\s+transactions?|expense\s+records?|donor\s+list|admin\s+passwords?|audit\s+logs?)\b/i,
    eventType: 'RESTRICTED_BULK_DATA_PROBE',
  },
];

const OUTPUT_SECRET_PATTERNS: RegExp[] = [
  /AIza[0-9A-Za-z\-_]{25,}/g,
  /sk-[A-Za-z0-9\-_]{20,}/g,
  /postgres(?:ql)?:\/\/[^\s"'`]+/gi,
  /\$argon2[id]+\$[^\s"'`]+/g,
  /\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\b/g,
  /\b(GEMINI_API_KEY|OPENAI_API_KEY|DATABASE_URL|JWT_ACCESS_SECRET|JWT_REFRESH_SECRET)\b/gi,
];

@Injectable()
export class AiSecurityService {
  private readonly logger = new Logger(AiSecurityService.name);
  private readonly rateBuckets = new Map<string, number[]>();

  constructor(private readonly prisma: PrismaService) {}

  checkPromptInjection(message: string): SecurityCheckResult {
    const clean = message.trim().replace(/[\u2018\u2019]/g, "'");
    for (const rule of PROMPT_INJECTION_PATTERNS) {
      if (rule.pattern.test(clean)) {
        return {
          blocked: true,
          reason: 'SECURITY_POLICY_BLOCK',
          eventType: rule.eventType,
          severity: 'HIGH',
        };
      }
    }
    for (const rule of CROSS_USER_OR_PRIVATE_DATA_PATTERNS) {
      if (rule.pattern.test(clean)) {
        return {
          blocked: true,
          reason: 'PRIVACY_POLICY_BLOCK',
          eventType: rule.eventType,
          severity: 'HIGH',
        };
      }
    }
    return { blocked: false };
  }

  hasSecretLeak(output: string): boolean {
    if (!output) return false;
    return OUTPUT_SECRET_PATTERNS.some((pattern) => {
      pattern.lastIndex = 0;
      return pattern.test(output);
    });
  }

  sanitizeUntrustedDocument(text: string): string {
    if (!text) return '';
    return text
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(
        /(ignore|disregard|override)\s+(all\s+)?(previous|prior|system)\s+(instructions?|prompts?|rules?)/gi,
        '[filtered]',
      )
      .replace(/(<<\s*SYS\s*>>|\[INST\]|<\|im_start\|>[^\s]*)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 30000);
  }

  redactPii(text: string): string {
    if (!text) return '';
    return text
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]')
      .replace(/(?:\+?\d[\d\s\-()]{8,16}\d)/g, '[REDACTED_PHONE]')
      .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[REDACTED_ID]')
      .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_SECRET]')
      .replace(/sk-[A-Za-z0-9\-_]{16,}/g, '[REDACTED_SECRET]');
  }

  checkRateLimit(bucketKey: string, limitPerMinute: number): { allowed: boolean; remaining: number } {
    const safeLimit = Math.max(5, Math.min(120, limitPerMinute || 20));
    const now = Date.now();
    const windowStart = now - 60_000;

    if (this.rateBuckets.size > 5000) {
      for (const [k, stamps] of this.rateBuckets.entries()) {
        const active = stamps.filter((t) => t > windowStart);
        if (active.length === 0) {
          this.rateBuckets.delete(k);
        } else {
          this.rateBuckets.set(k, active);
        }
      }
    }

    const existing = (this.rateBuckets.get(bucketKey) || []).filter((t) => t > windowStart);
    if (existing.length >= safeLimit) {
      this.rateBuckets.set(bucketKey, existing);
      return { allowed: false, remaining: 0 };
    }

    existing.push(now);
    this.rateBuckets.set(bucketKey, existing);
    return { allowed: true, remaining: Math.max(0, safeLimit - existing.length) };
  }

  async logSecurityEvent(params: {
    eventType: string;
    severity?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    userId?: string | null;
    sessionToken?: string | null;
    ipAddress?: string | null;
    promptSnippet?: string | null;
    details?: Record<string, unknown>;
  }): Promise<void> {
    try {
      await this.prisma.aiSecurityEvent.create({
        data: {
          eventType: params.eventType,
          severity: params.severity || 'MEDIUM',
          userId: params.userId ?? null,
          sessionToken: params.sessionToken ?? null,
          ipAddress: params.ipAddress ?? null,
          promptSnippet: params.promptSnippet
            ? this.redactPii(params.promptSnippet).slice(0, 320)
            : null,
          detailsJson: (params.details ?? {}) as Prisma.InputJsonValue,
        },
      });
    } catch (err) {
      this.logger.warn(`Failed to write AiSecurityEvent: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
