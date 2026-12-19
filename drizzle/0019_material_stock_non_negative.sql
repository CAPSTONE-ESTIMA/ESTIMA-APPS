-- SCRUM-68: saldo stok gudang tidak boleh negatif (pengaman di level DB, selain validasi di aplikasi).
DO $$ BEGIN
  ALTER TABLE "materials" ADD CONSTRAINT "materials_stock_available_non_negative" CHECK ("stock_available" >= 0) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "materials" ADD CONSTRAINT "materials_stock_issued_non_negative" CHECK ("stock_issued" >= 0) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
