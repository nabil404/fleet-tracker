-- Drizzle does not write FORCE. Without it the policies skip app_owner, which owns the tables.
-- A later migration that changes rows here must set app.current_company first.
ALTER TABLE "vehicles" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "trackers" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tracker_assignments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "telemetry" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "vehicle_latest_positions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint

ALTER TABLE "member" ALTER COLUMN "role" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_role"
  CHECK ("role" IN ('owner', 'dispatcher', 'viewer'));--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_once" UNIQUE ("organization_id", "user_id");--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_role"
  CHECK ("role" IS NOT NULL AND "role" IN ('owner', 'dispatcher', 'viewer'));--> statement-breakpoint

-- The worker knows a report's tracker, not its company, and a report can belong to a
-- company that the tracker has since left. These functions run as app_owner, which the
-- *_lookup policies let read two tables. They return identifiers and nothing else.
CREATE FUNCTION app_tracker_assignment(p_unique_id text, p_at timestamptz)
  RETURNS TABLE (company_id text, tracker_id uuid, vehicle_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
  AS $$
    SELECT a.company_id, a.tracker_id, a.vehicle_id
    FROM tracker_assignments a JOIN trackers t ON t.id = a.tracker_id
    WHERE t.unique_id = p_unique_id
      AND a.starts_at <= p_at AND (a.ends_at IS NULL OR a.ends_at > p_at)
  $$;--> statement-breakpoint
CREATE FUNCTION app_active_tracker_ids(p_at timestamptz) RETURNS SETOF text
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
  AS $$
    SELECT t.unique_id
    FROM tracker_assignments a JOIN trackers t ON t.id = a.tracker_id
    WHERE a.starts_at <= p_at AND (a.ends_at IS NULL OR a.ends_at > p_at)
  $$;--> statement-breakpoint
CREATE FUNCTION app_tracker_companies(p_unique_id text)
  RETURNS TABLE (company_id text, tracker_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
  AS $$
    SELECT DISTINCT a.company_id, a.tracker_id
    FROM tracker_assignments a JOIN trackers t ON t.id = a.tracker_id
    WHERE t.unique_id = p_unique_id
  $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION app_tracker_assignment(text, timestamptz), app_active_tracker_ids(timestamptz),
  app_tracker_companies(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_tracker_assignment(text, timestamptz), app_active_tracker_ids(timestamptz),
  app_tracker_companies(text) TO app_user;
