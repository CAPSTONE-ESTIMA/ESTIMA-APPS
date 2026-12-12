ALTER TABLE "insulation_works" ADD COLUMN IF NOT EXISTS "unit_rate" double precision;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "insulation_works" ADD CONSTRAINT "insulation_works_unit_rate_nonnegative" CHECK ("unit_rate" IS NULL OR "unit_rate" >= 0);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
