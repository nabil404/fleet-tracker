ALTER TABLE "invitation" ADD COLUMN "depot_id" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "depot_id" text;--> statement-breakpoint

-- Drizzle does not know about the constraints below, because Better Auth writes those tables.
ALTER TABLE "member" DROP CONSTRAINT "member_role";--> statement-breakpoint
ALTER TABLE "invitation" DROP CONSTRAINT "invitation_role";--> statement-breakpoint

-- A company keeps the owner who joined first. The others become admins.
UPDATE "member" SET "role" = 'admin'
  WHERE "role" = 'owner' AND "id" NOT IN (
    SELECT DISTINCT ON ("organization_id") "id" FROM "member"
    WHERE "role" = 'owner' ORDER BY "organization_id", "created_at", "id"
  );--> statement-breakpoint
UPDATE "member" SET "role" = 'dispatcher' WHERE "role" = 'viewer';--> statement-breakpoint
UPDATE "invitation" SET "role" = 'admin' WHERE "role" = 'owner';--> statement-breakpoint
UPDATE "invitation" SET "role" = 'dispatcher' WHERE "role" = 'viewer';--> statement-breakpoint

ALTER TABLE "member" ADD CONSTRAINT "member_role"
  CHECK ("role" IN ('owner', 'admin', 'manager', 'dispatcher'));--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_role"
  CHECK ("role" IS NOT NULL AND "role" IN ('admin', 'manager', 'dispatcher'));--> statement-breakpoint
CREATE UNIQUE INDEX "member_one_owner" ON "member" ("organization_id") WHERE "role" = 'owner';--> statement-breakpoint

-- The owner and the admins always have every depot.
ALTER TABLE "member" ADD CONSTRAINT "member_depot"
  CHECK ("depot_id" IS NULL OR "role" IN ('manager', 'dispatcher'));--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_depot"
  CHECK ("depot_id" IS NULL OR "role" IN ('manager', 'dispatcher'));
