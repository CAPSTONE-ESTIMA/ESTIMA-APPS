-- SCRUM-45: enforce immutable (append-only) audit trail at database level.
-- UPDATE, DELETE, and TRUNCATE on audit_logs are rejected. The only permitted UPDATE is the
-- FK side effect `actor_id ON DELETE SET NULL` (actor anonymisation), with every other column unchanged.
CREATE OR REPLACE FUNCTION "audit_logs_block_mutation"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE'
    AND OLD."actor_id" IS NOT NULL
    AND NEW."actor_id" IS NULL
    AND NEW."id" = OLD."id"
    AND NEW."project_id" IS NOT DISTINCT FROM OLD."project_id"
    AND NEW."action" = OLD."action"
    AND NEW."entity_type" = OLD."entity_type"
    AND NEW."entity_id" = OLD."entity_id"
    AND NEW."metadata" = OLD."metadata"
    AND NEW."created_at" = OLD."created_at" THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'audit_logs is append-only: % is not allowed', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "audit_logs_no_update_delete" ON "audit_logs";
--> statement-breakpoint
CREATE TRIGGER "audit_logs_no_update_delete"
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION "audit_logs_block_mutation"();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "audit_logs_no_truncate" ON "audit_logs";
--> statement-breakpoint
CREATE TRIGGER "audit_logs_no_truncate"
  BEFORE TRUNCATE ON "audit_logs"
  FOR EACH STATEMENT EXECUTE FUNCTION "audit_logs_block_mutation"();
