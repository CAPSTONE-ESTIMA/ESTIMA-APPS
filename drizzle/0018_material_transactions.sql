-- SCRUM-67/68: Permintaan & Mutasi Gudang (request / issue / return).
CREATE TABLE IF NOT EXISTS "material_transactions" (
  "id" text PRIMARY KEY NOT NULL,
  "project_id" text NOT NULL,
  "material_id" text NOT NULL,
  "work_item_id" text,
  "type" text NOT NULL,
  "qty" double precision NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "request_id" text,
  "notes" text,
  "created_by" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "material_tx_type_check" CHECK ("type" IN ('request', 'issue', 'return')),
  CONSTRAINT "material_tx_status_check" CHECK ("status" IN ('pending', 'fulfilled', 'cancelled', 'posted')),
  CONSTRAINT "material_tx_qty_positive" CHECK ("qty" > 0)
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "material_transactions" ADD CONSTRAINT "material_transactions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "material_transactions" ADD CONSTRAINT "material_transactions_material_id_materials_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."materials"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "material_transactions" ADD CONSTRAINT "material_transactions_work_item_id_work_items_id_fk" FOREIGN KEY ("work_item_id") REFERENCES "public"."work_items"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "material_transactions" ADD CONSTRAINT "material_transactions_request_id_material_transactions_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."material_transactions"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "material_transactions" ADD CONSTRAINT "material_transactions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "material_tx_project_type_idx" ON "material_transactions" USING btree ("project_id","type","status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "material_tx_material_idx" ON "material_transactions" USING btree ("material_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "material_tx_work_item_idx" ON "material_transactions" USING btree ("work_item_id");
