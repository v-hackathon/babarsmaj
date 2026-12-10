import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ContentStatus,
  ExpenseStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import { PdfService } from '../pdf/pdf.module';
import { NotificationService } from '../notifications/notifications.service';
import { AuthUserSummary } from '@babar/shared-types';
import { donationCreateSchema } from '@babar/validation';
import { escapeHtml } from '../common/utils/security-sanitize.util';

@Injectable()
export class FinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly pdfService: PdfService,
    private readonly notifications: NotificationService,
  ) {}

  async listPublicCampaigns() {
    const campaigns = await this.prisma.donationCampaign.findMany({
      where: { status: ContentStatus.PUBLISHED },
      orderBy: { startDate: 'desc' },
    });

    return Promise.all(
      campaigns.map(async (c) => {
        const agg = await this.prisma.donation.aggregate({
          where: { campaignId: c.id, paymentStatus: PaymentStatus.SUCCEEDED },
          _sum: { amount: true },
          _count: { _all: true },
        });
        const expAgg = await this.prisma.expense.aggregate({
          where: { campaignId: c.id, status: { in: [ExpenseStatus.APPROVED, ExpenseStatus.PAID] } },
          _sum: { amount: true },
        });
        return {
          ...c,
          collectedAmount: Number(agg._sum.amount ?? 0),
          donationCount: agg._count._all,
          approvedExpensesAmount: Number(expAgg._sum.amount ?? 0),
        };
      }),
    );
  }

  async createCampaign(body: {
    slug: string;
    title: string;
    titleGu?: string;
    titleHi?: string;
    description: string;
    descriptionGu?: string;
    descriptionHi?: string;
    goalAmount: number;
    startDate: string;
    endDate?: string;
  }) {
    if (!body?.slug?.trim() || !body?.title?.trim() || !body?.description?.trim()) {
      throw new BadRequestException('Slug, title, and description are required.');
    }
    const goalAmount = Number(body.goalAmount);
    if (!Number.isFinite(goalAmount) || goalAmount <= 0) {
      throw new BadRequestException('Goal amount must be greater than zero.');
    }
    return this.prisma.donationCampaign.create({
      data: {
        slug: body.slug.trim().toLowerCase().slice(0, 120),
        title: body.title.trim().slice(0, 180),
        titleGu: body.titleGu?.trim().slice(0, 180),
        titleHi: body.titleHi?.trim().slice(0, 180),
        description: body.description.trim().slice(0, 4000),
        descriptionGu: body.descriptionGu?.trim().slice(0, 4000),
        descriptionHi: body.descriptionHi?.trim().slice(0, 4000),
        goalAmount: new Prisma.Decimal(goalAmount),
        startDate: new Date(body.startDate),
        endDate: body.endDate ? new Date(body.endDate) : null,
        status: ContentStatus.PUBLISHED,
      },
    });
  }

  async createDonation(
    actor: AuthUserSummary | undefined,
    body: unknown,
    idempotencyKey?: string,
  ) {
    const parsed = donationCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const input = parsed.data;
    const idemKey = idempotencyKey || crypto.randomUUID();

    const existingTx = await this.prisma.paymentTransaction.findUnique({
      where: { idempotencyKey: idemKey },
      include: { donation: { include: { receipt: true } } },
    });
    if (existingTx) {
      const sameOwner = actor?.memberId
        ? existingTx.donation.memberId === actor.memberId
        : !existingTx.donation.memberId &&
          existingTx.donation.donorEmail.trim().toLowerCase() ===
            input.donorEmail.trim().toLowerCase();
      if (!sameOwner || existingTx.donation.campaignId !== input.campaignId) {
        throw new ConflictException('Idempotency key belongs to a different donation.');
      }
      return existingTx.donation;
    }

    const campaign = await this.prisma.donationCampaign.findUnique({
      where: { id: input.campaignId },
    });
    if (!campaign || campaign.status !== ContentStatus.PUBLISHED) {
      throw new NotFoundException('Active donation campaign not found.');
    }

    const donationRef = `BCD-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`;
    const isOfflinePending = input.paymentMethod === 'CASH_OFFICE' || input.paymentMethod === 'BANK_TRANSFER';
    const initialStatus = isOfflinePending ? PaymentStatus.PENDING : PaymentStatus.PENDING;

    const donation = await this.prisma.$transaction(async (tx) => {
      const d = await tx.donation.create({
        data: {
          donationReference: donationRef,
          campaignId: input.campaignId,
          memberId: actor?.memberId ?? null,
          donorName: input.donorName,
          donorEmail: input.donorEmail,
          donorPhone: input.donorPhone,
          amount: new Prisma.Decimal(input.amount),
          currency: input.currency,
          isAnonymousPublic: input.isAnonymousPublic,
          donorConsentAt: new Date(),
          paymentStatus: initialStatus,
          notes: input.notes,
        },
      });

      await tx.paymentTransaction.create({
        data: {
          donationId: d.id,
          idempotencyKey: idemKey,
          gatewayProvider: input.paymentMethod === 'CARD_GATEWAY' ? 'RAZORPAY' : 'MANUAL_LEDGER',
          method: input.paymentMethod as PaymentMethod,
          amount: new Prisma.Decimal(input.amount),
          status: initialStatus,
        },
      });

      return d;
    });

    await this.auditService.log({
      actorId: actor?.id ?? null,
      action: 'DONATION_INITIATED',
      entityType: 'Donation',
      entityId: donation.id,
    });

    return donation;
  }

  async confirmDonationPayment(
    actor: AuthUserSummary,
    donationId: string,
    gatewayPaymentId?: string,
  ) {
    const donation = await this.prisma.donation.findUnique({
      where: { id: donationId },
      include: { member: { select: { userId: true } }, receipt: true },
    });
    if (!donation) throw new NotFoundException('Donation not found.');

    const receiptNumber =
      donation.receipt?.receiptNumber ||
      `BCR-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`;

    const updated = await this.prisma.$transaction(async (tx) => {
      const d = await tx.donation.update({
        where: { id: donationId },
        data: { paymentStatus: PaymentStatus.SUCCEEDED },
      });
      await tx.paymentTransaction.updateMany({
        where: { donationId },
        data: { status: PaymentStatus.SUCCEEDED, gatewayPaymentId },
      });
      if (!donation.receipt) {
        await tx.receipt.create({
          data: {
            donationId,
            receiptNumber,
            disclaimer:
              'Community Contribution Receipt. Tax exemption applies only if valid statutory registration is configured and verified.',
          },
        });
      }
      return d;
    });

    if (donation.member?.userId) {
      await this.notifications.notifyUser({
        userId: donation.member.userId,
        type: 'DONATION_RECEIPT',
        title: `Donation Receipt Issued (${receiptNumber})`,
        body: `Thank you for your contribution of INR ${donation.amount}. Receipt ${receiptNumber} is ready.`,
        linkUrl: '/donations',
        sendEmail: true,
      });
    }

    await this.auditService.log({
      actorId: actor.id,
      action: 'DONATION_CONFIRMED',
      entityType: 'Donation',
      entityId: donationId,
    });

    return updated;
  }

  async handlePaymentWebhook(signature: string, rawBody: string, payload: Record<string, any>) {
    const secret = this.configService.get<string>('RAZORPAY_WEBHOOK_SECRET');
    if (!secret) {
      throw new BadRequestException('Payment gateway webhook is not configured.');
    }
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    if (
      !signature ||
      signature.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
    ) {
      throw new UnauthorizedException('Invalid webhook signature.');
    }

    const eventName = payload?.event;
    if (eventName && eventName !== 'payment.captured' && eventName !== 'order.paid') {
      return { ignored: true };
    }
    const paymentEntity = payload?.payload?.payment?.entity;
    const orderId = paymentEntity?.order_id;
    const paymentId = paymentEntity?.id;
    if (!orderId || paymentEntity?.status !== 'captured') {
      return { ignored: true };
    }

    const txRecord = await this.prisma.paymentTransaction.findFirst({
      where: { gatewayOrderId: orderId },
      include: { donation: { include: { receipt: true } } },
    });
    if (!txRecord || txRecord.status === PaymentStatus.SUCCEEDED) {
      return { idempotent: true };
    }

    const expectedSubunits = Math.round(Number(txRecord.amount) * 100);
    if (
      typeof paymentEntity.amount === 'number' &&
      paymentEntity.amount < expectedSubunits
    ) {
      throw new BadRequestException('Captured payment amount does not match donation total.');
    }
    if (
      typeof paymentEntity.currency === 'string' &&
      txRecord.donation?.currency &&
      paymentEntity.currency.toUpperCase() !== txRecord.donation.currency.toUpperCase()
    ) {
      throw new BadRequestException('Captured payment currency mismatch.');
    }

    const receiptNumber = `BCR-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`;
    await this.prisma.$transaction(async (tx) => {
      await tx.paymentTransaction.update({
        where: { id: txRecord.id },
        data: { status: PaymentStatus.SUCCEEDED, gatewayPaymentId: paymentId, webhookPayload: payload },
      });
      await tx.donation.update({
        where: { id: txRecord.donationId },
        data: { paymentStatus: PaymentStatus.SUCCEEDED },
      });
      if (!txRecord.donation?.receipt) {
        await tx.receipt.create({
          data: {
            donationId: txRecord.donationId,
            receiptNumber,
            disclaimer:
              'Community Contribution Receipt. Tax exemption applies only if valid statutory registration is configured and verified.',
          },
        });
      }
    });

    return { processed: true };
  }

  async myDonations(userId: string) {
    const member = await this.prisma.memberProfile.findUniqueOrThrow({ where: { userId } });
    return this.prisma.donation.findMany({
      where: { memberId: member.id },
      include: { campaign: { select: { title: true, slug: true } }, receipt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async listDonationsAdmin() {
    return this.prisma.donation.findMany({
      include: {
        campaign: { select: { title: true } },
        receipt: true,
        transactions: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  async generateReceiptPdf(actor: AuthUserSummary, donationId: string): Promise<Buffer> {
    const donation = await this.prisma.donation.findUnique({
      where: { id: donationId },
      include: { campaign: true, receipt: true, member: { select: { userId: true } } },
    });
    if (!donation || !donation.receipt) {
      throw new NotFoundException('Confirmed donation receipt not found.');
    }
    const isAdmin =
      actor.roles.includes('SUPER_ADMIN' as never) ||
      actor.permissions.includes('donations:manage') ||
      actor.permissions.includes('finance:read');
    if (!isAdmin && donation.member?.userId !== actor.id) {
      throw new UnauthorizedException('Forbidden');
    }

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
    <style>
      body{font-family:sans-serif;padding:32px;color:#202938}
      .box{border:2px solid #101D35;padding:28px;border-radius:8px}
      .hdr{border-bottom:3px solid #D6A84B;padding-bottom:12px;margin-bottom:18px}
      .hdr h1{margin:0;color:#101D35;font-size:22px}
      table{width:100%;border-collapse:collapse;font-size:14px}
      td{padding:8px 10px;border-bottom:1px solid #eee}
      td.k{font-weight:bold;color:#101D35;width:38%}
      .disc{margin-top:20px;font-size:11px;color:#64748B;background:#F7F5EF;padding:10px}
    </style></head><body>
      <div class="box">
        <div class="hdr"><h1>BABAR COMMUNITY — OFFICIAL CONTRIBUTION RECEIPT</h1></div>
        <table>
          <tr><td class="k">Receipt Number</td><td>${escapeHtml(donation.receipt.receiptNumber)}</td></tr>
          <tr><td class="k">Donation Reference</td><td>${escapeHtml(donation.donationReference)}</td></tr>
          <tr><td class="k">Campaign</td><td>${escapeHtml(donation.campaign.title)}</td></tr>
          <tr><td class="k">Donor Name</td><td>${escapeHtml(donation.donorName)}</td></tr>
          <tr><td class="k">Amount</td><td>${escapeHtml(donation.currency)} ${escapeHtml(donation.amount)}</td></tr>
          <tr><td class="k">Issued Date</td><td>${escapeHtml(donation.receipt.issuedAt.toISOString().slice(0, 10))}</td></tr>
        </table>
        <div class="disc">${escapeHtml(donation.receipt.disclaimer)}</div>
      </div>
    </body></html>`;

    return this.pdfService.renderHtmlToPdf(html);
  }

  // Expenses
  async createExpense(
    actor: AuthUserSummary,
    body: {
      campaignId?: string;
      departmentId?: string;
      category: string;
      title: string;
      description?: string;
      amount: number;
      expenseDate: string;
      vendorName?: string;
    },
  ) {
    const expenseCode = `BCX-${new Date().getFullYear()}-${crypto.randomInt(10000, 99999)}`;
    return this.prisma.expense.create({
      data: {
        expenseCode,
        campaignId: body.campaignId || null,
        departmentId: body.departmentId || null,
        category: body.category,
        title: body.title,
        description: body.description,
        amount: new Prisma.Decimal(body.amount),
        expenseDate: new Date(body.expenseDate),
        vendorName: body.vendorName,
        createdById: actor.id,
        status: ExpenseStatus.PENDING_APPROVAL,
      },
    });
  }

  async listExpensesAdmin() {
    return this.prisma.expense.findMany({
      include: {
        campaign: { select: { title: true } },
        department: { select: { nameEn: true } },
        approvals: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async approveExpense(
    actor: AuthUserSummary,
    expenseId: string,
    body: { decision: ExpenseStatus; remarks?: string },
  ) {
    const expense = await this.prisma.expense.findUnique({ where: { id: expenseId } });
    if (!expense) throw new NotFoundException('Expense not found.');

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.expense.update({
        where: { id: expenseId },
        data: { status: body.decision },
      });
      await tx.financialApproval.create({
        data: {
          expenseId,
          approverId: actor.id,
          decision: body.decision,
          remarks: body.remarks,
        },
      });
      return updated;
    });
  }
}
