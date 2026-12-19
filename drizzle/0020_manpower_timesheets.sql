-- SCRUM-65: Pencatatan manhour regular & overtime per personel per tanggal (0 < total <= 24 jam/hari).
CREATE TABLE IF NOT EXISTS "manpower_timesheets" (
  "id" text PRIMARY KEY NOT NULL,
  "project_id" text NOT NULL,
  "manpower_id" text NOT NULL,
  "work_date" text NOT NULL,
  "regular_hours" double precision DEFAULT 0 NOT NULL,
  "overtime_hours" double precision DEFAULT 0 NOT NULL,
  "notes" text,
  "created_by" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "manpower_ts_regular_non_negative" CHECK ("regular_hours" >= 0),
  CONSTRAINT "manpower_ts_overtime_non_negative" CHECK ("overtime_hours" >= 0),
  CONSTRAINT "manpower_ts_total_max_24" CHECK (("regular_hours" + "overtime_hours") > 0 AND ("regular_hours" + "overtime_hours") <= 24)
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "manpower_timesheets" ADD CONSTRAINT "manpower_timesheets_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "manpower_timesheets" ADD CONSTRAINT "manpower_timesheets_manpower_id_manpower_records_id_fk" FOREIGN KEY ("manpower_id") REFERENCES "public"."manpower_records"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "manpower_timesheets" ADD CONSTRAINT "manpower_timesheets_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "manpower_timesheets_person_date_uq" ON "manpower_timesheets" USING btree ("project_id","manpower_id","work_date");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "manpower_timesheets_project_date_idx" ON "manpower_timesheets" USING btree ("project_id","work_date");
