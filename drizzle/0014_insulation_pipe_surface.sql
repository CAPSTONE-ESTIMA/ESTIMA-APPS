-- SCRUM-85: pipe size, equipment category and item count on the insulation register so
-- each row can be converted to M² like the client Quantity Progress Sheet. All nullable:
-- existing rows stay valid and are flagged "perlu dilengkapi" in the UI.
ALTER TABLE "insulation_works" ADD COLUMN IF NOT EXISTS "equipment_category" text;
--> statement-breakpoint
ALTER TABLE "insulation_works" ADD COLUMN IF NOT EXISTS "pipe_size_inch" text;
--> statement-breakpoint
ALTER TABLE "insulation_works" ADD COLUMN IF NOT EXISTS "pipe_od_mm" double precision;
--> statement-breakpoint
ALTER TABLE "insulation_works" ADD COLUMN IF NOT EXISTS "item_count" integer;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "insulation_works" ADD CONSTRAINT "insulation_works_pipe_od_positive" CHECK ("pipe_od_mm" IS NULL OR "pipe_od_mm" > 0);
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "insulation_works" ADD CONSTRAINT "insulation_works_item_count_nonnegative" CHECK ("item_count" IS NULL OR "item_count" >= 0);
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "insulation_project_category_idx" ON "insulation_works" USING btree ("project_id","insulation_type","equipment_category");
