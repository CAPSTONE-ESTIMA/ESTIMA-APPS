ALTER TABLE "punch_items" ADD COLUMN IF NOT EXISTS "assignee_user_id" text;--> statement-breakpoint
ALTER TABLE "punch_items" ADD COLUMN IF NOT EXISTS "rework_notes" text;--> statement-breakpoint
ALTER TABLE "punch_items" ADD COLUMN IF NOT EXISTS "rework_submitted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "punch_items" ADD COLUMN IF NOT EXISTS "rework_submitted_by" text;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "punch_items" ADD CONSTRAINT "punch_items_assignee_user_id_users_id_fk" FOREIGN KEY ("assignee_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "punch_items" ADD CONSTRAINT "punch_items_rework_submitted_by_users_id_fk" FOREIGN KEY ("rework_submitted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "punch_project_assignee_idx" ON "punch_items" USING btree ("project_id","assignee_user_id");
