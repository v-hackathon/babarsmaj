import { Global, Injectable, Module } from '@nestjs/common';
import { VerificationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.module';
import { escapeHtml } from '../common/utils/security-sanitize.util';

@Injectable()
export class NotificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
  ) {}

  async notifyUser(params: {
    userId: string;
    type: string;
    title: string;
    body: string;
    linkUrl?: string;
    sendEmail?: boolean;
  }) {
    const pref = await this.prisma.notificationPreference.findUnique({
      where: {
        userId_channel_category: {
          userId: params.userId,
          channel: 'IN_APP',
          category: params.type,
        },
      },
    });
    if (pref && !pref.isEnabled) return null;

    const notif = await this.prisma.notification.create({
      data: {
        userId: params.userId,
        channel: 'IN_APP',
        type: params.type,
        title: params.title,
        body: params.body,
        linkUrl: params.linkUrl,
      },
    });

    if (params.sendEmail) {
      const user = await this.prisma.user.findUnique({ where: { id: params.userId } });
      const emailPref = await this.prisma.notificationPreference.findUnique({
        where: {
          userId_channel_category: {
            userId: params.userId,
            channel: 'EMAIL',
            category: params.type,
          },
        },
      });
      if (user?.email && (!emailPref || emailPref.isEnabled)) {
        await this.mailService.sendEmail({
          to: user.email,
          subject: `Babar Community — ${params.title}`,
          text: params.body,
          html: `<div style="font-family:sans-serif;padding:20px;background:#F7F5EF"><h2 style="color:#101D35">${escapeHtml(params.title)}</h2><p>${escapeHtml(params.body)}</p></div>`,
        });
      }
    }

    return notif;
  }

  async listForUser(userId: string) {
    const [items, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.notification.count({ where: { userId, isRead: false } }),
    ]);
    return { items, unreadCount };
  }

  async markRead(userId: string, id: string) {
    await this.prisma.notification.updateMany({
      where: { id, userId },
      data: { isRead: true, readAt: new Date() },
    });
    return { read: true };
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return { readAll: true };
  }

  async getPreferences(userId: string) {
    return this.prisma.notificationPreference.findMany({ where: { userId } });
  }

  async setPreference(
    userId: string,
    body: { channel: string; category: string; isEnabled: boolean },
  ) {
    return this.prisma.notificationPreference.upsert({
      where: {
        userId_channel_category: {
          userId,
          channel: body.channel,
          category: body.category,
        },
      },
      update: { isEnabled: body.isEnabled },
      create: {
        userId,
        channel: body.channel,
        category: body.category,
        isEnabled: body.isEnabled,
      },
    });
  }

  async broadcastToVerifiedMembers(title: string, body: string, linkUrl?: string) {
    const users = await this.prisma.user.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        memberProfile: {
          is: {
            verificationStatus: VerificationStatus.VERIFIED,
            deletedAt: null,
          },
        },
      },
      select: { id: true },
      take: 1000,
    });
    await this.prisma.notification.createMany({
      data: users.map((u) => ({
        userId: u.id,
        channel: 'IN_APP',
        type: 'ANNOUNCEMENT',
        title,
        body,
        linkUrl,
      })),
    });
    return { sentCount: users.length };
  }
}
