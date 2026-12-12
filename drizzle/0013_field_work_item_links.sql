-- SCRUM-58: optional link from scaffold units and insulation items to a contract Work Item (WBS).
ALTER TABLE "scaffolds" ADD COLUMN IF NOT EXISTS "work_item_id" text;
--> statement-breakpoint
ALTER TABLE "insulation_works" ADD COLUMN IF NOT EXISTS "work_item_id" text;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "scaffolds" ADD CONSTRAINT "scaffolds_work_item_id_work_items_id_fk" FOREIGN KEY ("work_item_id") REFERENCES "public"."work_items"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "insulation_works" ADD CONSTRAINT "insulation_works_work_item_id_work_items_id_fk" FOREIGN KEY ("work_item_id") REFERENCES "public"."work_items"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "scaffolds_work_item_idx" ON "scaffolds" USING btree ("work_item_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "insulation_work_item_idx" ON "insulation_works" USING btree ("work_item_id");
