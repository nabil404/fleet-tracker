-- Drizzle does not write FORCE. See 0004_force_company_policies.sql.
ALTER TABLE "depots" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "files" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "vehicle_papers" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "vehicle_maintenance" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "drivers" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "driver_assignments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint

-- A vehicle has one driver on each shift, and a driver one vehicle and shift, at a time. Of two
-- people who choose the same driver at once, one is refused.
ALTER TABLE "driver_assignments" ADD CONSTRAINT "driver_assignments_one_per_shift"
  EXCLUDE USING gist ("company_id" WITH =, "vehicle_id" WITH =, "shift" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&);--> statement-breakpoint
ALTER TABLE "driver_assignments" ADD CONSTRAINT "driver_assignments_one_per_driver"
  EXCLUDE USING gist ("company_id" WITH =, "driver_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&);
