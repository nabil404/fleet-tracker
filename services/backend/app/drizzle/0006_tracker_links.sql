-- A vehicle has one tracker at a time. Of two people who link it at once, one is refused.
-- With the company, another company's vehicle fails on its foreign key and reveals nothing.
ALTER TABLE "tracker_assignments" ADD CONSTRAINT "tracker_assignments_one_per_vehicle"
  EXCLUDE USING gist ("company_id" WITH =, "vehicle_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&);--> statement-breakpoint

-- A new tracker reports before it is on a vehicle, so the worker finds its company here.
CREATE FUNCTION app_registered_tracker(p_unique_id text)
  RETURNS TABLE (company_id text, tracker_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
  AS $$
    SELECT t.company_id, t.id FROM trackers t
    WHERE t.unique_id = p_unique_id AND t.removed_at IS NULL
  $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION app_registered_tracker(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_registered_tracker(text) TO app_user;
