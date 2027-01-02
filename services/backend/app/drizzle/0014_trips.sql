CREATE TABLE "trip_stops" (
	"company_id" uuid NOT NULL,
	"trip_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"place" text NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	CONSTRAINT "trip_stops_trip_id_position_pk" PRIMARY KEY("trip_id","position")
);
--> statement-breakpoint
ALTER TABLE "trip_stops" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "trips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"driver_id" uuid,
	"started_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trips_company_id_id" UNIQUE("company_id","id"),
	CONSTRAINT "trips_ends_after_start" CHECK ("trips"."ended_at" is null or ("trips"."started_at" is not null and "trips"."ended_at" >= "trips"."started_at"))
);
--> statement-breakpoint
ALTER TABLE "trips" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- With FORCE, the copy below and the check of the new foreign key would see no rows.
ALTER TABLE "vehicles" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "drivers" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "driver_assignments" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "usual_driver_id" uuid;--> statement-breakpoint
-- Who drives a vehicle now becomes its usual driver: by day, or else at night.
UPDATE "vehicles" SET "usual_driver_id" = (
  SELECT a."driver_id" FROM "driver_assignments" a
  WHERE a."vehicle_id" = "vehicles"."id" AND a."ends_at" IS NULL
  ORDER BY a."shift" = 'day' DESC LIMIT 1
);--> statement-breakpoint
DROP TABLE "driver_assignments" CASCADE;--> statement-breakpoint
ALTER TABLE "trip_stops" ADD CONSTRAINT "trip_stops_company_id_organization_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_stops" ADD CONSTRAINT "trip_stops_trip_fk" FOREIGN KEY ("company_id","trip_id") REFERENCES "public"."trips"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trips" ADD CONSTRAINT "trips_company_id_organization_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trips" ADD CONSTRAINT "trips_vehicle_fk" FOREIGN KEY ("company_id","vehicle_id") REFERENCES "public"."vehicles"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trips" ADD CONSTRAINT "trips_driver_fk" FOREIGN KEY ("company_id","driver_id") REFERENCES "public"."drivers"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "trips_vehicle_one_on_the_road" ON "trips" USING btree ("vehicle_id") WHERE "trips"."started_at" is not null and "trips"."ended_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "trips_driver_one_on_the_road" ON "trips" USING btree ("driver_id") WHERE "trips"."started_at" is not null and "trips"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "trips_vehicle" ON "trips" USING btree ("vehicle_id");--> statement-breakpoint
CREATE INDEX "trips_driver" ON "trips" USING btree ("driver_id");--> statement-breakpoint
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_usual_driver_fk" FOREIGN KEY ("company_id","usual_driver_id") REFERENCES "public"."drivers"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicles" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "drivers" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "vehicles_usual_driver" ON "vehicles" USING btree ("usual_driver_id");--> statement-breakpoint
CREATE POLICY "trip_stops_company" ON "trip_stops" AS PERMISSIVE FOR ALL TO public USING ("trip_stops"."company_id" = app_current_company()) WITH CHECK ("trip_stops"."company_id" = app_current_company());--> statement-breakpoint
CREATE POLICY "trips_company" ON "trips" AS PERMISSIVE FOR ALL TO public USING ("trips"."company_id" = app_current_company()) WITH CHECK ("trips"."company_id" = app_current_company());--> statement-breakpoint
DROP TYPE "public"."shift";--> statement-breakpoint

-- Drizzle does not write FORCE. See 0004_force_company_policies.sql.
ALTER TABLE "trips" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "trip_stops" FORCE ROW LEVEL SECURITY;
