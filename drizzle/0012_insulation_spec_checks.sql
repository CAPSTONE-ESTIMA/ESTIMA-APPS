-- SCRUM-56: enforce insulation spec validation at the database level too
-- (thickness and quantity must be > 0), matching the Zod rules in features/insulation/schema.ts.
DO $$ BEGIN
  ALTER TABLE "insulation_works" ADD CONSTRAINT "insulation_works_thickness_positive" CHECK ("thickness_mm" > 0);
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "insulation_works" ADD CONSTRAINT "insulation_works_quantity_positive" CHECK ("quantity" > 0);
EXCEPTION WHEN duplicate_object THEN null;
END $$;
