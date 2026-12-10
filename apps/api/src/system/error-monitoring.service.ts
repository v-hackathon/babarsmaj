import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import { AuditService } from '../audit/audit.module';

export interface RecordedSystemError {
  referenceId: string;
  requestId: string;
  errorType: string;
  errorCode: string;
  statusCode: number;
  route: string;
  module: string;
  userId: string | null;
  frequency: number;
  summary: string;
  timestamp: string;
}

const SENSITIVE_KEY_PATTERN =
  /password|secret|token|authorization|cookie|jwt|api[-_]?key|credential|database_url|private[-_]?key/i;

@Injectable()
export class ErrorMonitoringService {
  private readonly logger = new Logger(ErrorMonitoringService.name);
  private readonly recentBuffer: RecordedSystemError[] = [];
  private readonly frequencyMap = new Map<string, { count: number; lastSeenAt: string; module: string; statusCode: number; errorType: string; route: string }>();

  constructor(private readonly auditService: AuditService) {}

  createReferenceId(): string {
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `ERR-${day}-${suffix}`;
  }

  scrubMessage(raw: string): string {
    if (!raw) return 'An error occurred while processing the request.';
    return raw
      // Strip Postgres/Redis connection strings
      .replace(/(postgres(?:ql)?|redis|mysql|mongodb):\/\/[^\s"']+/gi, '[REDACTED_DSN]')
      // Strip JWTs / Bearer tokens / API keys
      .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
      .replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, '[REDACTED_TOKEN]')
      .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_API_KEY]')
      .replace(/\bsk-[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_API_KEY]')
      .replace(/\bGOCSPX-[0-9A-Za-z_-]{10,}\b/g, '[REDACTED_SECRET]')
      // Strip local filesystem Windows/Unix paths
      .replace(/[A-Za-z]:\\[^\s"']+/g, '[INTERNAL_PATH]')
      .replace(/\/(home|Users|var|srv|app|usr)\/[^\s"']+/g, '[INTERNAL_PATH]')
      .slice(0, 280);
  }

  scrubMetadata(obj: Record<string, unknown> | undefined): Record<string, unknown> {
    if (!obj) return {};
    const scrubValue = (val: unknown): unknown => {
      if (typeof val === 'string') return this.scrubMessage(val);
      if (Array.isArray(val)) return val.map((item) => scrubValue(item));
      if (val && typeof val === 'object') {
        return this.scrubMetadata(val as Record<string, unknown>);
      }
      return val;
    };
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = scrubValue(v);
      }
    }
    return out;
  }

  inferModuleFromRoute(route: string): string {
    const clean = route.replace(/^\/api\/v1\//, '/').split('?')[0];
    const seg = clean.split('/').filter(Boolean)[0] || 'platform';
    return seg.toLowerCase();
  }

  recordError(params: {
    statusCode: number;
    errorCode: string;
    errorType: string;
    route: string;
    summary: string;
    requestId?: string;
    referenceId?: string;
    userId?: string | null;
    ipAddress?: string;
    userAgent?: string;
  }): RecordedSystemError {
    const referenceId = params.referenceId || this.createReferenceId();
    const requestId = params.requestId || crypto.randomUUID();
    const cleanRoute = (params.route || '/').split('?')[0].slice(0, 180);
    const mod = this.inferModuleFromRoute(cleanRoute);
    const now = new Date().toISOString();
    const safeSummary = this.scrubMessage(params.summary);

    const freqKey = `${params.statusCode}:${params.errorCode}:${cleanRoute}`;
    const existing = this.frequencyMap.get(freqKey);
    const nextFreq = (existing?.count || 0) + 1;

    if (this.frequencyMap.size > 400 && !existing) {
      const oldestKey = this.frequencyMap.keys().next().value;
      if (oldestKey) this.frequencyMap.delete(oldestKey);
    }

    this.frequencyMap.set(freqKey, {
      count: nextFreq,
      lastSeenAt: now,
      module: mod,
      statusCode: params.statusCode,
      errorType: params.errorType,
      route: cleanRoute,
    });

    const entry: RecordedSystemError = {
      referenceId,
      requestId,
      errorType: params.errorType,
      errorCode: params.errorCode,
      statusCode: params.statusCode,
      route: cleanRoute,
      module: mod,
      userId: params.userId ?? null,
      frequency: nextFreq,
      summary: safeSummary,
      timestamp: now,
    };

    this.recentBuffer.unshift(entry);
    if (this.recentBuffer.length > 200) {
      this.recentBuffer.length = 200;
    }

    // Persist notable / server / security / crash events into AuditLog safely (no secrets, no stack traces)
    const shouldPersistToAudit =
      (params.statusCode >= 500 && params.errorCode !== 'CLIENT_RUNTIME_ERROR') ||
      [401, 403, 405, 413, 415, 429].includes(params.statusCode) ||
      (params.errorCode === 'CLIENT_RUNTIME_ERROR' && Boolean(params.userId));

    if (shouldPersistToAudit) {
      void this.auditService
        .log({
          actorId: params.userId ?? null,
          action: 'SYSTEM_ERROR_RECORDED',
          entityType: 'SystemError',
          entityId: referenceId,
          metadata: {
            errorType: params.errorType,
            errorCode: params.errorCode,
            statusCode: params.statusCode,
            route: cleanRoute,
            module: mod,
            requestId,
            frequency: nextFreq,
            summary: safeSummary,
            timestamp: now,
          },
          ipAddress: params.ipAddress,
          userAgent: params.userAgent,
        })
        .catch((err) => {
          this.logger.warn(`Failed to persist audit error record ${referenceId}: ${String(err)}`);
        });
    }

    return entry;
  }

  getSummary(limit = 50) {
    const cap = Math.min(Math.max(limit, 1), 150);
    const frequencies = Array.from(this.frequencyMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 25);

    return {
      recent: this.recentBuffer.slice(0, cap),
      frequencies,
    };
  }
}
