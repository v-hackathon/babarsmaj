-- CreateEnum
DO $$ BEGIN
    CREATE TYPE "AiKnowledgeSourceType" AS ENUM ('FAQ', 'PDF', 'URL', 'COMMUNITY_INFO');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- CreateEnum
DO $$ BEGIN
    CREATE TYPE "AiFeedbackType" AS ENUM ('HELPFUL', 'NOT_HELPFUL', 'INCORRECT');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_knowledge_entries" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "source_type" "AiKnowledgeSourceType" NOT NULL DEFAULT 'FAQ',
    "category" TEXT NOT NULL,
    "question_en" TEXT NOT NULL,
    "question_gu" TEXT,
    "question_hi" TEXT,
    "answer_en" TEXT NOT NULL,
    "answer_gu" TEXT,
    "answer_hi" TEXT,
    "keywords" TEXT,
    "source_url" TEXT,
    "source_title" TEXT,
    "document_file_name" TEXT,
    "extracted_text" TEXT,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "priority" INTEGER NOT NULL DEFAULT 0,
    "hit_count" INTEGER NOT NULL DEFAULT 0,
    "created_by_user_id" UUID,
    "approved_by_user_id" UUID,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_knowledge_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_conversations" (
    "id" UUID NOT NULL,
    "session_token" TEXT NOT NULL,
    "user_id" UUID,
    "preferred_language" "LocaleCode" NOT NULL DEFAULT 'en',
    "is_cleared_by_user" BOOLEAN NOT NULL DEFAULT false,
    "last_page_path" TEXT,
    "message_count" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_messages" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "language" "LocaleCode" NOT NULL DEFAULT 'en',
    "content" TEXT NOT NULL,
    "redacted_content" TEXT,
    "sources_json" JSONB,
    "matched_entry_ids" JSONB,
    "provider_used" TEXT,
    "prompt_tokens" INTEGER NOT NULL DEFAULT 0,
    "completion_tokens" INTEGER NOT NULL DEFAULT 0,
    "estimated_cost_usd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "is_unavailable" BOOLEAN NOT NULL DEFAULT false,
    "is_personalized" BOOLEAN NOT NULL DEFAULT false,
    "feedback" "AiFeedbackType",
    "feedback_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_unanswered_questions" (
    "id" UUID NOT NULL,
    "question_text" TEXT NOT NULL,
    "normalized_text" TEXT NOT NULL,
    "language" "LocaleCode" NOT NULL DEFAULT 'en',
    "page_path" TEXT,
    "reason" TEXT NOT NULL DEFAULT 'NO_MATCH',
    "feedback_message_id" UUID,
    "user_name" TEXT,
    "user_email" TEXT,
    "user_phone" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "occurrence_count" INTEGER NOT NULL DEFAULT 1,
    "resolved_entry_id" UUID,
    "reviewed_by_user_id" UUID,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_unanswered_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_security_events" (
    "id" UUID NOT NULL,
    "event_type" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'MEDIUM',
    "user_id" UUID,
    "session_token" TEXT,
    "ip_address" TEXT,
    "prompt_snippet" TEXT,
    "details_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_security_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ai_knowledge_entries_slug_key" ON "ai_knowledge_entries"("slug");
CREATE INDEX IF NOT EXISTS "ai_knowledge_entries_status_category_idx" ON "ai_knowledge_entries"("status", "category");
CREATE INDEX IF NOT EXISTS "ai_knowledge_entries_source_type_status_idx" ON "ai_knowledge_entries"("source_type", "status");

CREATE UNIQUE INDEX IF NOT EXISTS "ai_conversations_session_token_key" ON "ai_conversations"("session_token");
CREATE INDEX IF NOT EXISTS "ai_conversations_user_id_created_at_idx" ON "ai_conversations"("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "ai_conversations_expires_at_idx" ON "ai_conversations"("expires_at");

CREATE INDEX IF NOT EXISTS "ai_messages_conversation_id_created_at_idx" ON "ai_messages"("conversation_id", "created_at");
CREATE INDEX IF NOT EXISTS "ai_messages_role_language_created_at_idx" ON "ai_messages"("role", "language", "created_at");
CREATE INDEX IF NOT EXISTS "ai_messages_feedback_idx" ON "ai_messages"("feedback");

CREATE INDEX IF NOT EXISTS "ai_unanswered_questions_status_reason_created_at_idx" ON "ai_unanswered_questions"("status", "reason", "created_at");
CREATE INDEX IF NOT EXISTS "ai_unanswered_questions_normalized_text_idx" ON "ai_unanswered_questions"("normalized_text");

CREATE INDEX IF NOT EXISTS "ai_security_events_event_type_created_at_idx" ON "ai_security_events"("event_type", "created_at");
CREATE INDEX IF NOT EXISTS "ai_security_events_ip_address_created_at_idx" ON "ai_security_events"("ip_address", "created_at");

-- AddForeignKey
DO $$ BEGIN
    ALTER TABLE "ai_messages" ADD CONSTRAINT "ai_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "ai_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;
