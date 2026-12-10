import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import * as fs from 'fs/promises';
import * as path from 'path';
import { LocaleCode } from '@babar/shared-types';
import { escapeHtml } from '../common/utils/security-sanitize.util';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter?: nodemailer.Transporter;
  private readonly fromAddress: string;

  constructor(private readonly configService: ConfigService) {
    const host = this.configService.get<string>('SMTP_HOST');
    this.fromAddress =
      this.configService.get<string>('SMTP_FROM') ||
      'Babar Community <noreply@babarcommunity.org>';

    if (host) {
      this.transporter = nodemailer.createTransport({
        host,
        port: Number(this.configService.get<string>('SMTP_PORT') || 587),
        secure: this.configService.get<string>('SMTP_SECURE') === 'true',
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
        auth: {
          user: this.configService.get<string>('SMTP_USER'),
          pass: this.configService.get<string>('SMTP_PASS'),
        },
      });
    }
  }

  async sendEmail(params: {
    to: string;
    subject: string;
    html: string;
    text: string;
  }): Promise<void> {
    if (this.transporter) {
      await this.transporter.sendMail({
        from: this.fromAddress,
        to: params.to,
        subject: params.subject,
        html: params.html,
        text: params.text,
      });
      return;
    }

    if (process.env.NODE_ENV === 'production') {
      throw new Error('SMTP_HOST is required in production. Cannot write sensitive emails to local outbox.');
    }

    // Development fallback: write sanitized mail record to local outbox without exposing secrets in API responses
    const outboxDir = path.resolve('./storage/private/dev-outbox');
    await fs.mkdir(outboxDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    await fs.writeFile(
      path.join(outboxDir, `${stamp}-${params.to.replace(/[^a-zA-Z0-9]/g, '_')}.json`),
      JSON.stringify({ to: params.to, subject: params.subject, text: params.text, createdAt: new Date().toISOString() }, null, 2),
    );
    this.logger.log(`[DEV OUTBOX] Queued email to ${params.to} | Subject: ${params.subject}`);
  }

  async sendOtpEmail(email: string, code: string, locale: LocaleCode, purpose: string): Promise<void> {
    const copy: Record<LocaleCode, { subject: string; line: string }> = {
      en: {
        subject: `Babar Community — Your Verification Code (${purpose})`,
        line: `Your 6-digit verification code is ${code}. It expires in 10 minutes. Never share this code with anyone.`,
      },
      gu: {
        subject: `બાબર સમાજ — તમારો ચકાસણી કોડ (${purpose})`,
        line: `તમારો 6-અંકનો ચકાસણી કોડ ${code} છે. તે 10 મિનિટમાં સમાપ્ત થશે. આ કોડ કોઈની સાથે શેર કરશો નહીં.`,
      },
      hi: {
        subject: `बाबर समाज — आपका सत्यापन कोड (${purpose})`,
        line: `आपका 6-अंकीय सत्यापन कोड ${code} है। यह 10 मिनट में समाप्त हो जाएगा। इसे किसी के साथ साझा न करें।`,
      },
    };
    const msg = copy[locale] ?? copy.en;
    await this.sendEmail({
      to: email,
      subject: msg.subject,
      text: msg.line,
      html: `<div style="font-family:sans-serif;padding:24px;background:#F7F5EF;color:#202938"><h2 style="color:#101D35">Babar Community</h2><p>${escapeHtml(msg.line)}</p><div style="font-size:28px;font-weight:bold;letter-spacing:6px;color:#101D35;padding:16px;background:#fff;border:1px solid #D6A84B;display:inline-block">${escapeHtml(code)}</div></div>`,
    });
  }
}

@Global()
@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
