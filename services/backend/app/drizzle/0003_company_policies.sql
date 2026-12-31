ALTER TABLE "telemetry" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tracker_assignments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "trackers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "vehicle_latest_positions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "vehicles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "telemetry" DROP CONSTRAINT "telemetry_vehicle_id_vehicles_id_fk";
--> statement-breakpoint
ALTER TABLE "tracker_assignments" DROP CONSTRAINT "tracker_assignments_vehicle_id_vehicles_id_fk";
--> statement-breakpoint
ALTER TABLE "vehicle_latest_positions" DROP CONSTRAINT "vehicle_latest_positions_vehicle_id_vehicles_id_fk";
--> statement-breakpoint
-- Moved up by hand: the foreign keys below need it.
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_company_id_id" UNIQUE("company_id","id");--> statement-breakpoint
ALTER TABLE "telemetry" ADD CONSTRAINT "telemetry_company_id_organization_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telemetry" ADD CONSTRAINT "telemetry_vehicle_fk" FOREIGN KEY ("company_id","vehicle_id") REFERENCES "public"."vehicles"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracker_assignments" ADD CONSTRAINT "tracker_assignments_company_id_organization_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracker_assignments" ADD CONSTRAINT "tracker_assignments_vehicle_fk" FOREIGN KEY ("company_id","vehicle_id") REFERENCES "public"."vehicles"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trackers" ADD CONSTRAINT "trackers_company_id_organization_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_latest_positions" ADD CONSTRAINT "vehicle_latest_positions_company_id_organization_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_latest_positions" ADD CONSTRAINT "vehicle_latest_positions_vehicle_fk" FOREIGN KEY ("company_id","vehicle_id") REFERENCES "public"."vehicles"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_company_id_organization_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "telemetry_company" ON "telemetry" AS PERMISSIVE FOR ALL TO public USING ("telemetry"."company_id" = app_current_company()) WITH CHECK ("telemetry"."company_id" = app_current_company());--> statement-breakpoint
CREATE POLICY "tracker_assignments_company" ON "tracker_assignments" AS PERMISSIVE FOR ALL TO public USING ("tracker_assignments"."company_id" = app_current_company()) WITH CHECK ("tracker_assignments"."company_id" = app_current_company());--> statement-breakpoint
CREATE POLICY "tracker_assignments_lookup" ON "tracker_assignments" AS PERMISSIVE FOR SELECT TO "app_owner" USING (true);--> statement-breakpoint
CREATE POLICY "trackers_company" ON "trackers" AS PERMISSIVE FOR ALL TO public USING ("trackers"."company_id" = app_current_company()) WITH CHECK ("trackers"."company_id" = app_current_company());--> statement-breakpoint
CREATE POLICY "trackers_lookup" ON "trackers" AS PERMISSIVE FOR SELECT TO "app_owner" USING (true);--> statement-breakpoint
CREATE POLICY "vehicle_latest_positions_company" ON "vehicle_latest_positions" AS PERMISSIVE FOR ALL TO public USING ("vehicle_latest_positions"."company_id" = app_current_company()) WITH CHECK ("vehicle_latest_positions"."company_id" = app_current_company());--> statement-breakpoint
CREATE POLICY "vehicles_company" ON "vehicles" AS PERMISSIVE FOR ALL TO public USING ("vehicles"."company_id" = app_current_company()) WITH CHECK ("vehicles"."company_id" = app_current_company());