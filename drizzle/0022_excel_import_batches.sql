-- SCRUM-74: Atomic commit history for 5-stage Excel imports.
CREATE TABLE IF NOT EXISTS "excel_import_batches" (
  "id" text PRIMARY KEY NOT NULL,
  "project_id" text NOT NULL,
  "profile_id" text,
  "profile_name" text NOT NULL,
  "period_label" text NOT NULL,
  "file_name" text NOT NULL,
  "checksum_sha256" text NOT NULL,
  "total_rows" integer DEFAULT 0 NOT NULL,
  "valid_rows" integer DEFAULT 0 NOT NULL,
  "warning_rows" integer DEFAULT 0 NOT NULL,
  "rejected_rows" integer DEFAULT 0 NOT NULL,
  "status" text DEFAULT 'committed' NOT NULL,
  "uploaded_by" text,
  "committed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "excel_import_batches" ADD CONSTRAINT "excel_import_batches_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "excel_import_batches" ADD CONSTRAINT "excel_import_batches_profile_id_excel_import_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."excel_import_profiles"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "excel_import_batches" ADD CONSTRAINT "excel_import_batches_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "excel_batches_project_time_idx" ON "excel_import_batches" USING btree ("project_id","committed_at");
