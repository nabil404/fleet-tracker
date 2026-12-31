CREATE TYPE "public"."driver_away" AS ENUM('onLeave', 'absent');--> statement-breakpoint
CREATE TYPE "public"."license_type" AS ENUM('light', 'medium', 'heavy');--> statement-breakpoint
CREATE TYPE "public"."paper_kind" AS ENUM('registration', 'fitness', 'insurance', 'routePermit');--> statement-breakpoint
CREATE TYPE "public"."shift" AS ENUM('day', 'night');--> statement-breakpoint
CREATE TYPE "public"."vehicle_type" AS ENUM('truck', 'coveredVan');--> statement-breakpoint
CREATE TABLE "depots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "depots_company_id_id" UNIQUE("company_id","id")
);
--> statement-breakpoint
ALTER TABLE "depots" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "driver_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" text NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"driver_id" uuid NOT NULL,
	"shift" "shift" NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "driver_assignments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "drivers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" text NOT NULL,
	"name" text NOT NULL,
	"phone_number" text NOT NULL,
	"emergency_contact" text,
	"depot_id" uuid NOT NULL,
	"license_type" "license_type" NOT NULL,
	"license_number" text NOT NULL,
	"license_expires_on" date NOT NULL,
	"photo_file_id" uuid,
	"away" "driver_away",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removed_at" timestamp with time zone,
	CONSTRAINT "drivers_company_id_id" UNIQUE("company_id","id")
);
--> statement-breakpoint
ALTER TABLE "drivers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "files_company_id_id" UNIQUE("company_id","id")
);
--> statement-breakpoint
ALTER TABLE "files" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "vehicle_maintenance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" text NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"expected_back_on" date NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "vehicle_maintenance" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "vehicle_papers" (
	"company_id" text NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"kind" "paper_kind" NOT NULL,
	"expires_on" date,
	"file_id" uuid,
	CONSTRAINT "vehicle_papers_vehicle_id_kind_pk" PRIMARY KEY("vehicle_id","kind")
);
--> statement-breakpoint
ALTER TABLE "vehicle_papers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "plate" text;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "type" "vehicle_type";--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "model" text;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "capacity_tonnes" double precision;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "depot_id" uuid;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "odometer_km" integer;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "next_service_km" integer;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "removed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "depots" ADD CONSTRAINT "depots_company_id_organization_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_assignments" ADD CONSTRAINT "driver_assignments_company_id_organization_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_assignments" ADD CONSTRAINT "driver_assignments_vehicle_fk" FOREIGN KEY ("company_id","vehicle_id") REFERENCES "public"."vehicles"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_assignments" ADD CONSTRAINT "driver_assignments_driver_fk" FOREIGN KEY ("company_id","driver_id") REFERENCES "public"."drivers"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_company_id_organization_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_depot_fk" FOREIGN KEY ("company_id","depot_id") REFERENCES "public"."depots"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_photo_fk" FOREIGN KEY ("company_id","photo_file_id") REFERENCES "public"."files"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_company_id_organization_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_maintenance" ADD CONSTRAINT "vehicle_maintenance_company_id_organization_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_maintenance" ADD CONSTRAINT "vehicle_maintenance_vehicle_fk" FOREIGN KEY ("company_id","vehicle_id") REFERENCES "public"."vehicles"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_papers" ADD CONSTRAINT "vehicle_papers_company_id_organization_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_papers" ADD CONSTRAINT "vehicle_papers_vehicle_fk" FOREIGN KEY ("company_id","vehicle_id") REFERENCES "public"."vehicles"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_papers" ADD CONSTRAINT "vehicle_papers_file_fk" FOREIGN KEY ("company_id","file_id") REFERENCES "public"."files"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "depots_company_name" ON "depots" USING btree ("company_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "drivers_company_phone" ON "drivers" USING btree ("company_id",regexp_replace("phone_number", '[^0-9]', '', 'g')) WHERE "drivers"."removed_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "vehicle_maintenance_one_open" ON "vehicle_maintenance" USING btree ("vehicle_id") WHERE "vehicle_maintenance"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "vehicle_maintenance_vehicle" ON "vehicle_maintenance" USING btree ("vehicle_id","started_at" DESC);--> statement-breakpoint
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_depot_fk" FOREIGN KEY ("company_id","depot_id") REFERENCES "public"."depots"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "vehicles_company_name" ON "vehicles" USING btree ("company_id",lower("name")) WHERE "vehicles"."removed_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "vehicles_company_plate" ON "vehicles" USING btree ("company_id",regexp_replace(lower("plate"), '[[:space:]-]', '', 'g')) WHERE "vehicles"."removed_at" is null;--> statement-breakpoint
CREATE POLICY "depots_company" ON "depots" AS PERMISSIVE FOR ALL TO public USING ("depots"."company_id" = app_current_company()) WITH CHECK ("depots"."company_id" = app_current_company());--> statement-breakpoint
CREATE POLICY "driver_assignments_company" ON "driver_assignments" AS PERMISSIVE FOR ALL TO public USING ("driver_assignments"."company_id" = app_current_company()) WITH CHECK ("driver_assignments"."company_id" = app_current_company());--> statement-breakpoint
CREATE POLICY "drivers_company" ON "drivers" AS PERMISSIVE FOR ALL TO public USING ("drivers"."company_id" = app_current_company()) WITH CHECK ("drivers"."company_id" = app_current_company());--> statement-breakpoint
CREATE POLICY "files_company" ON "files" AS PERMISSIVE FOR ALL TO public USING ("files"."company_id" = app_current_company()) WITH CHECK ("files"."company_id" = app_current_company());--> statement-breakpoint
CREATE POLICY "vehicle_maintenance_company" ON "vehicle_maintenance" AS PERMISSIVE FOR ALL TO public USING ("vehicle_maintenance"."company_id" = app_current_company()) WITH CHECK ("vehicle_maintenance"."company_id" = app_current_company());--> statement-breakpoint
CREATE POLICY "vehicle_papers_company" ON "vehicle_papers" AS PERMISSIVE FOR ALL TO public USING ("vehicle_papers"."company_id" = app_current_company()) WITH CHECK ("vehicle_papers"."company_id" = app_current_company());