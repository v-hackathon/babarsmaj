import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Request } from 'express';
import {
  AiAssistantSettings,
  AiKnowledgeCategory,
  AiKnowledgeSourceType,
  AiLanguageCode,
  AuthUserSummary,
  PERMISSIONS,
} from '@babar/shared-types';
import { ContentStatus } from '@prisma/client';
import {
  CurrentUser,
  Public,
  RequirePermissions,
} from '../common/decorators/auth.decorators';
import { AiSettingsService } from './ai-settings.service';
import { AiKnowledgeService } from './ai-knowledge.service';
import { AiAssistantService } from './ai-assistant.service';

@ApiTags('AI Community Assistant')
@Controller('ai-assistant')
export class AiAssistantController {
  constructor(
    private readonly assistantService: AiAssistantService,
    private readonly knowledgeService: AiKnowledgeService,
    private readonly settingsService: AiSettingsService,
  ) {}

  // ============================================================================
  // PUBLIC & MEMBER CHATBOT ENDPOINTS
  // ============================================================================

  @Public()
  @SkipThrottle()
  @Get('config')
  async getPublicConfig() {
    return this.settingsService.getPublicConfig();
  }

  @Public()
  @Post('chat')
  async chat(
    @Body()
    body: {
      message: string;
      sessionToken?: string;
      preferredLanguage?: AiLanguageCode;
      forceLanguage?: boolean;
      pagePath?: string;
    },
    @Req() req: Request,
    @CurrentUser() user?: AuthUserSummary,
  ) {
    const ipAddress = req.ip || undefined;
    return this.assistantService.handleChat({
      message: body.message,
      sessionToken: body.sessionToken,
      preferredLanguage: body.preferredLanguage,
      forceLanguage: body.forceLanguage,
      pagePath: body.pagePath,
      ipAddress,
      user,
    });
  }

  @Public()
  @Get('history')
  async getHistory(
    @Query('sessionToken') sessionToken: string,
    @CurrentUser() user?: AuthUserSummary,
  ) {
    return this.assistantService.getHistory(sessionToken || '', user);
  }

  @Public()
  @Delete('history')
  async clearHistory(
    @Query('sessionToken') sessionToken: string,
    @CurrentUser() user?: AuthUserSummary,
  ) {
    return this.assistantService.clearHistory(sessionToken || '', user);
  }

  @Public()
  @Post('feedback')
  async submitFeedback(
    @CurrentUser() user: AuthUserSummary | undefined,
    @Body()
    body: {
      messageId: string;
      rating: 'HELPFUL' | 'NOT_HELPFUL' | 'INCORRECT';
      note?: string;
      sessionToken?: string;
    },
  ) {
    return this.assistantService.submitFeedback({ ...body, user });
  }

  @Public()
  @Post('support')
  async submitSupport(
    @Body()
    body: {
      question: string;
      name: string;
      email: string;
      phone?: string;
      language?: AiLanguageCode;
      pagePath?: string;
    },
  ) {
    return this.assistantService.submitSupportRequest(body);
  }

  // ============================================================================
  // ADMIN AI ASSISTANT MANAGEMENT ENDPOINTS
  // ============================================================================

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.AI_ASSISTANT_MANAGE)
  @Get('admin/settings')
  async getAdminSettings() {
    return this.settingsService.getSettings(true);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.AI_ASSISTANT_MANAGE)
  @Patch('admin/settings')
  async updateAdminSettings(
    @CurrentUser() actor: AuthUserSummary,
    @Body() body: Partial<AiAssistantSettings>,
  ) {
    return this.settingsService.updateSettings(actor, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.AI_ASSISTANT_MANAGE)
  @Get('admin/knowledge')
  async listKnowledge(
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('sourceType') sourceType?: string,
    @Query('search') search?: string,
  ) {
    return this.knowledgeService.listAdminKnowledge({
      status,
      category,
      sourceType,
      search,
    });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.AI_ASSISTANT_MANAGE)
  @Post('admin/knowledge')
  async createKnowledge(
    @CurrentUser() actor: AuthUserSummary,
    @Body()
    body: {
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
      extractedText?: string;
      priority?: number;
      status?: ContentStatus;
    },
  ) {
    return this.knowledgeService.createKnowledgeEntry(actor, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.AI_ASSISTANT_MANAGE)
  @Post('admin/knowledge/upload-pdf')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  async uploadPdfKnowledge(
    @CurrentUser() actor: AuthUserSummary,
    @UploadedFile() file: Express.Multer.File,
    @Body()
    body: {
      category?: AiKnowledgeCategory;
      titleEn?: string;
      titleGu?: string;
      titleHi?: string;
      sourceUrl?: string;
      publishImmediately?: string | boolean;
    },
  ) {
    if (!file) {
      throw new BadRequestException('PDF file is required.');
    }
    return this.knowledgeService.uploadPdfToKnowledgeBase(actor, {
      fileName: file.originalname || 'document.pdf',
      buffer: file.buffer,
      category: body.category || 'GENERAL',
      titleEn: body.titleEn,
      titleGu: body.titleGu,
      titleHi: body.titleHi,
      sourceUrl: body.sourceUrl,
      publishImmediately:
        body.publishImmediately === true || body.publishImmediately === 'true',
    });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.AI_ASSISTANT_MANAGE)
  @Post('admin/knowledge/reindex')
  async reindexKnowledge() {
    const docs = await this.knowledgeService.rebuildIndex(true);
    return { reindexed: true, totalIndexedDocuments: docs.length };
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.AI_ASSISTANT_MANAGE)
  @Patch('admin/knowledge/:id')
  async updateKnowledge(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body()
    body: Partial<{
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
    return this.knowledgeService.updateKnowledgeEntry(actor, id, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.AI_ASSISTANT_MANAGE)
  @Delete('admin/knowledge/:id')
  async deleteKnowledge(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.knowledgeService.deleteKnowledgeEntry(actor, id);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.AI_ASSISTANT_MANAGE)
  @Post('admin/preview')
  async previewAnswer(
    @Body() body: { question: string; language?: AiLanguageCode; pagePath?: string },
  ) {
    return this.assistantService.previewAdminAnswer(body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.AI_ASSISTANT_MANAGE)
  @Get('admin/unanswered')
  async listUnanswered(@Query('status') status?: string) {
    return this.assistantService.listUnanswered(status || 'OPEN');
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.AI_ASSISTANT_MANAGE)
  @Post('admin/unanswered/:id/resolve')
  async resolveUnanswered(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body()
    body: {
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
    return this.assistantService.resolveUnansweredToKb(actor, id, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.AI_ASSISTANT_MANAGE)
  @Post('admin/unanswered/:id/dismiss')
  async dismissUnanswered(@CurrentUser() actor: AuthUserSummary, @Param('id') id: string) {
    return this.assistantService.dismissUnanswered(actor, id);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.AI_ASSISTANT_MANAGE)
  @Get('admin/analytics')
  async getAnalytics() {
    return this.assistantService.getAnalytics();
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.AI_ASSISTANT_MANAGE)
  @Get('admin/conversations')
  async listConversations(@CurrentUser() actor: AuthUserSummary) {
    return this.assistantService.listConversationsAdmin(actor);
  }
}
