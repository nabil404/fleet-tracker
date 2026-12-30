CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
CREATE TYPE "public"."source_name" AS ENUM('traccar');--> statement-breakpoint
CREATE TYPE "public"."tracker_kind" AS ENUM('phone', 'vehicle_tracker', 'simulator');--> statement-breakpoint
CREATE TABLE "telemetry" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "telemetry_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"company_id" text NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"tracker_id" uuid NOT NULL,
	"source" "source_name" NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"location" geometry(Point, 4326),
	"speed_kmh" double precision,
	"course" double precision,
	"altitude_m" double precision,
	"accuracy_m" double precision,
	"ignition" boolean,
	"battery_percent" double precision,
	CONSTRAINT "telemetry_speed_with_location" CHECK (("telemetry"."location" is null) = ("telemetry"."speed_kmh" is null))
);
--> statement-breakpoint
CREATE TABLE "tracker_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" text NOT NULL,
	"tracker_id" uuid NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "trackers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" text NOT NULL,
	"unique_id" text NOT NULL,
	"name" text NOT NULL,
	"kind" "tracker_kind" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trackers_unique_id_unique" UNIQUE("unique_id")
);
--> statement-breakpoint
CREATE TABLE "vehicle_latest_positions" (
	"vehicle_id" uuid PRIMARY KEY NOT NULL,
	"company_id" text NOT NULL,
	"telemetry_id" bigint NOT NULL,
	"fix_time" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vehicles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "telemetry" ADD CONSTRAINT "telemetry_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telemetry" ADD CONSTRAINT "telemetry_tracker_id_trackers_id_fk" FOREIGN KEY ("tracker_id") REFERENCES "public"."trackers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracker_assignments" ADD CONSTRAINT "tracker_assignments_tracker_id_trackers_id_fk" FOREIGN KEY ("tracker_id") REFERENCES "public"."trackers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracker_assignments" ADD CONSTRAINT "tracker_assignments_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_latest_positions" ADD CONSTRAINT "vehicle_latest_positions_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_latest_positions" ADD CONSTRAINT "vehicle_latest_positions_telemetry_id_telemetry_id_fk" FOREIGN KEY ("telemetry_id") REFERENCES "public"."telemetry"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "telemetry_tracker_recorded_at" ON "telemetry" USING btree ("tracker_id","recorded_at",("location" is null));--> statement-breakpoint
CREATE INDEX "telemetry_vehicle_recorded_at" ON "telemetry" USING btree ("vehicle_id","recorded_at" DESC);--> statement-breakpoint
ALTER TABLE "tracker_assignments" ADD CONSTRAINT "tracker_assignments_no_overlap"
  EXCLUDE USING gist ("tracker_id" WITH =, tstzrange("starts_at", "ends_at", '[)') WITH &&);
