-- SCRUM-71: Excel Import Profiles dengan mapping kolom terpisah dari calculation rule.
CREATE TABLE IF NOT EXISTS "excel_import_profiles" (
  "id" text PRIMARY KEY NOT NULL,
  "project_id" text NOT NULL,
  "name" text NOT NULL,
  "version" text DEFAULT 'v1.0' NOT NULL,
  "sheet_name" text DEFAULT 'Progress' NOT NULL,
  "header_row" integer DEFAULT 1 NOT NULL,
  "data_start_row" integer DEFAULT 2 NOT NULL,
  "date_format" text DEFAULT 'YYYY-MM-DD' NOT NULL,
  "column_mapping" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_by" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "excel_import_profiles" ADD CONSTRAINT "excel_import_profiles_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "excel_import_profiles" ADD CONSTRAINT "excel_import_profiles_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "excel_profiles_project_name_uq" ON "excel_import_profiles" USING btree ("project_id","name","version");
