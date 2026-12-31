ALTER TABLE "trackers" ADD COLUMN "number_renewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "trackers" ADD COLUMN "phone_number" text;--> statement-breakpoint
ALTER TABLE "trackers" ADD COLUMN "faulty" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "trackers" ADD COLUMN "last_signal_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "trackers" ADD COLUMN "last_location" geometry(Point, 4326);--> statement-breakpoint
ALTER TABLE "trackers" ADD COLUMN "last_battery_percent" double precision;--> statement-breakpoint
ALTER TABLE "trackers" ADD COLUMN "removed_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "trackers_company_phone" ON "trackers" USING btree ("company_id",regexp_replace("phone_number", '[^0-9]', '', 'g')) WHERE "trackers"."removed_at" is null;--> statement-breakpoint
ALTER TABLE "trackers" DROP COLUMN "name";