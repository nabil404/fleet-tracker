ALTER TABLE "invitation" ADD COLUMN "depot_ids" text[];--> statement-breakpoint
ALTER TABLE "invitation" ADD COLUMN "phone_number" text;--> statement-breakpoint
ALTER TABLE "invitation" ADD COLUMN "name" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "depot_ids" text[];--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "phone_number" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "suspended_at" timestamp;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "removed_at" timestamp;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "last_active_at" timestamp;--> statement-breakpoint

-- Earlier invitations have no name.
UPDATE "invitation" SET "name" = "email";--> statement-breakpoint
ALTER TABLE "invitation" ALTER COLUMN "name" SET NOT NULL;--> statement-breakpoint

UPDATE "invitation" SET "depot_ids" = ARRAY["depot_id"] WHERE "depot_id" IS NOT NULL;--> statement-breakpoint
UPDATE "member" SET "depot_ids" = ARRAY["depot_id"] WHERE "depot_id" IS NOT NULL;--> statement-breakpoint

-- Drizzle does not know about the constraints below, because Better Auth writes those tables.
ALTER TABLE "invitation" DROP CONSTRAINT "invitation_depot";--> statement-breakpoint
ALTER TABLE "member" DROP CONSTRAINT "member_depot";--> statement-breakpoint
ALTER TABLE "invitation" DROP COLUMN "depot_id";--> statement-breakpoint
ALTER TABLE "member" DROP COLUMN "depot_id";--> statement-breakpoint

-- Null is every depot, which the owner and the admins always have.
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_depots" CHECK (
  "depot_ids" IS NULL OR ("role" IN ('manager', 'dispatcher') AND cardinality("depot_ids") > 0)
);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_depots" CHECK (
  "depot_ids" IS NULL OR ("role" IN ('manager', 'dispatcher') AND cardinality("depot_ids") > 0)
);--> statement-breakpoint

-- A company must not lose its owner.
ALTER TABLE "member" ADD CONSTRAINT "member_owner_stays" CHECK (
  "role" <> 'owner' OR ("suspended_at" IS NULL AND "removed_at" IS NULL)
);
