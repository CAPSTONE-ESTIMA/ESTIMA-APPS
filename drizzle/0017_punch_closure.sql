ALTER TABLE "punch_items" ADD COLUMN IF NOT EXISTS "verification_notes" text;--> statement-breakpoint
ALTER TABLE "punch_items" ADD COLUMN IF NOT EXISTS "closed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "punch_items" ADD COLUMN IF NOT EXISTS "closed_by" text;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "punch_items" ADD CONSTRAINT "punch_items_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
