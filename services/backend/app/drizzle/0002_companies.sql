-- The company that withCompany() set for this transaction. After a transaction the setting
-- becomes an empty string on that connection, not unset. NULLIF turns it into NULL, which
-- matches no row, so a query without a company finds nothing.
CREATE FUNCTION app_current_company() RETURNS text
  LANGUAGE sql STABLE
  AS $$ SELECT NULLIF(current_setting('app.current_company', true), '') $$;
--> statement-breakpoint

-- Existing rows name a company that has no record yet. The next migration requires one.
INSERT INTO "organization" ("id", "name", "slug", "created_at")
SELECT company_id, company_id, company_id, now() FROM (
  SELECT company_id FROM "vehicles"
  UNION SELECT company_id FROM "trackers"
  UNION SELECT company_id FROM "tracker_assignments"
  UNION SELECT company_id FROM "telemetry"
  UNION SELECT company_id FROM "vehicle_latest_positions"
) AS companies;
