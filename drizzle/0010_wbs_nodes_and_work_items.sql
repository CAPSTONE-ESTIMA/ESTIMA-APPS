CREATE TABLE IF NOT EXISTS "wbs_nodes" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"parent_id" text,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"node_type" text DEFAULT 'work_package' NOT NULL,
	"discipline" text DEFAULT 'general' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "work_items" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"wbs_node_id" text NOT NULL,
	"item_code" text NOT NULL,
	"equipment_or_tag" text,
	"description" text NOT NULL,
	"discipline" text DEFAULT 'scaffolding' NOT NULL,
	"uom" text DEFAULT 'm2' NOT NULL,
	"contract_qty" double precision DEFAULT 0 NOT NULL,
	"weight_factor" double precision DEFAULT 1 NOT NULL,
	"planned_qty_to_date" double precision DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "wbs_nodes" ADD CONSTRAINT "wbs_nodes_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "wbs_nodes" ADD CONSTRAINT "wbs_nodes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "work_items" ADD CONSTRAINT "work_items_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "work_items" ADD CONSTRAINT "work_items_wbs_node_id_wbs_nodes_id_fk" FOREIGN KEY ("wbs_node_id") REFERENCES "public"."wbs_nodes"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "work_items" ADD CONSTRAINT "work_items_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "wbs_nodes_project_code_uq" ON "wbs_nodes" USING btree ("project_id","code");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "wbs_nodes_project_parent_idx" ON "wbs_nodes" USING btree ("project_id","parent_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "work_items_project_code_uq" ON "work_items" USING btree ("project_id","item_code");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "work_items_project_wbs_idx" ON "work_items" USING btree ("project_id","wbs_node_id");
