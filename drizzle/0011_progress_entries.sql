-- SCRUM-51..53: progress submissions per Work Item (submit -> review -> approved/returned).
-- Columns follow the progress_entries design already captured in meta/0008_snapshot.json.
CREATE TABLE IF NOT EXISTS "progress_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"work_item_id" text NOT NULL,
	"period_label" text NOT NULL,
	"entry_date" text NOT NULL,
	"qty_this_period" double precision DEFAULT 0 NOT NULL,
	"evidence_url" text,
	"remarks" text,
	"overrun_classification" text DEFAULT 'none' NOT NULL,
	"status" text DEFAULT 'submitted' NOT NULL,
	"review_notes" text,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"source_batch_id" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "progress_entries" ADD CONSTRAINT "progress_entries_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "progress_entries" ADD CONSTRAINT "progress_entries_work_item_id_work_items_id_fk" FOREIGN KEY ("work_item_id") REFERENCES "public"."work_items"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "progress_entries" ADD CONSTRAINT "progress_entries_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "progress_entries" ADD CONSTRAINT "progress_entries_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "progress_entries_project_status_idx" ON "progress_entries" USING btree ("project_id","status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "progress_entries_work_item_idx" ON "progress_entries" USING btree ("work_item_id");
