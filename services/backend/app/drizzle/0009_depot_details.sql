DROP INDEX "depots_company_name";--> statement-breakpoint
ALTER TABLE "depots" ADD COLUMN "address" text NOT NULL;--> statement-breakpoint
ALTER TABLE "depots" ADD COLUMN "location" geometry(Point, 4326) NOT NULL;--> statement-breakpoint
ALTER TABLE "depots" ADD COLUMN "removed_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "depots_company_name" ON "depots" USING btree ("company_id",lower("name")) WHERE "depots"."removed_at" is null;