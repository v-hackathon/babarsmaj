import { Module } from '@nestjs/common';
import { AiSecurityService } from './ai-security.service';
import { AiSettingsService } from './ai-settings.service';
import { AiKnowledgeService } from './ai-knowledge.service';
import { AiRagService } from './ai-rag.service';
import { AiAssistantService } from './ai-assistant.service';
import { AiAssistantController } from './ai-assistant.controller';

@Module({
  controllers: [AiAssistantController],
  providers: [
    AiSecurityService,
    AiSettingsService,
    AiKnowledgeService,
    AiRagService,
    AiAssistantService,
  ],
  exports: [AiKnowledgeService, AiSettingsService, AiAssistantService],
})
export class AiAssistantModule {}
