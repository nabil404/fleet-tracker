-- Written by hand. PostgreSQL does not change the type of a column that a policy or a foreign key
-- uses, so this removes them, changes the columns, and puts them back. All of it is one
-- transaction, and nobody else can read these tables until it ends.

-- The company's ID was text like "demo-company", and Better Auth made random text. The same text
-- always gives the same uuid. An ID that already is one stays the same.
CREATE FUNCTION pg_temp.to_uuid(id text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN id::uuid
    ELSE overlay(overlay(md5(id) PLACING '3' FROM 13) PLACING '8' FROM 17)::uuid
  END
$$;--> statement-breakpoint

CREATE TEMP TABLE company_tables ON COMMIT DROP AS
  SELECT c.oid::regclass AS name, c.relname
  FROM pg_class c JOIN pg_attribute a ON a.attrelid = c.oid
  WHERE a.attname = 'company_id' AND c.relkind = 'r' AND c.relnamespace = 'public'::regnamespace;--> statement-breakpoint
CREATE TEMP TABLE foreign_keys ON COMMIT DROP AS
  SELECT conrelid::regclass AS on_table, conname AS name, pg_get_constraintdef(oid) AS definition
  FROM pg_constraint WHERE contype = 'f' AND connamespace = 'public'::regnamespace;--> statement-breakpoint

DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT * FROM foreign_keys LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', t.on_table, t.name);
  END LOOP;
  FOR t IN SELECT * FROM company_tables LOOP
    EXECUTE format('DROP POLICY %I ON %s', t.relname || '_company', t.name);
    -- With FORCE, the checks of the new foreign keys below would see no rows, and pass.
    EXECUTE format('ALTER TABLE %s NO FORCE ROW LEVEL SECURITY', t.name);
    EXECUTE format('ALTER TABLE %s ALTER COLUMN company_id TYPE uuid USING pg_temp.to_uuid(company_id)', t.name);
  END LOOP;
END $$;--> statement-breakpoint

ALTER TABLE "organization"
  ALTER COLUMN "id" TYPE uuid USING pg_temp.to_uuid("id"),
  ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();--> statement-breakpoint
ALTER TABLE "session"
  ALTER COLUMN "id" TYPE uuid USING pg_temp.to_uuid("id"),
  ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid(),
  ALTER COLUMN "user_id" TYPE uuid USING "user_id"::uuid,
  ALTER COLUMN "active_organization_id" TYPE uuid USING pg_temp.to_uuid("active_organization_id");--> statement-breakpoint
ALTER TABLE "account"
  ALTER COLUMN "id" TYPE uuid USING pg_temp.to_uuid("id"),
  ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid(),
  ALTER COLUMN "user_id" TYPE uuid USING "user_id"::uuid;--> statement-breakpoint
ALTER TABLE "two_factor"
  ALTER COLUMN "id" TYPE uuid USING pg_temp.to_uuid("id"),
  ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid(),
  ALTER COLUMN "user_id" TYPE uuid USING "user_id"::uuid;--> statement-breakpoint
ALTER TABLE "verification"
  ALTER COLUMN "id" TYPE uuid USING pg_temp.to_uuid("id"),
  ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();--> statement-breakpoint

-- Our own code made the IDs below, always as uuids. Another value here is a mistake, and stops
-- the migration: "account_id" has the user's ID too, and invitation links are signed with theirs.
ALTER TABLE "user"
  ALTER COLUMN "id" TYPE uuid USING "id"::uuid,
  ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();--> statement-breakpoint
ALTER TABLE "member"
  ALTER COLUMN "id" TYPE uuid USING "id"::uuid,
  ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid(),
  ALTER COLUMN "organization_id" TYPE uuid USING pg_temp.to_uuid("organization_id"),
  ALTER COLUMN "user_id" TYPE uuid USING "user_id"::uuid;--> statement-breakpoint
ALTER TABLE "invitation"
  ALTER COLUMN "id" TYPE uuid USING "id"::uuid,
  ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid(),
  ALTER COLUMN "organization_id" TYPE uuid USING pg_temp.to_uuid("organization_id"),
  ALTER COLUMN "inviter_id" TYPE uuid USING "inviter_id"::uuid;--> statement-breakpoint
ALTER TABLE "password_history" ALTER COLUMN "user_id" TYPE uuid USING "user_id"::uuid;--> statement-breakpoint

-- See 0002_companies.sql. A setting that is not a uuid is an error, so it shows no rows either.
DROP FUNCTION app_current_company();--> statement-breakpoint
CREATE FUNCTION app_current_company() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT NULLIF(current_setting('app.current_company', true), '')::uuid $$;--> statement-breakpoint

DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT * FROM foreign_keys LOOP
    EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I %s', t.on_table, t.name, t.definition);
  END LOOP;
  FOR t IN SELECT * FROM company_tables LOOP
    EXECUTE format(
      'CREATE POLICY %I ON %s USING (company_id = app_current_company()) WITH CHECK (company_id = app_current_company())',
      t.relname || '_company', t.name
    );
    EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', t.name);
  END LOOP;
END $$;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_active_organization_id_organization_id_fk"
  FOREIGN KEY ("active_organization_id") REFERENCES "organization"("id") ON DELETE SET NULL;--> statement-breakpoint

-- The same as in 0004_force_company_policies.sql and 0006_tracker_links.sql, with the new type.
DROP FUNCTION app_tracker_assignment(text, timestamptz), app_tracker_companies(text),
  app_registered_tracker(text);--> statement-breakpoint
CREATE FUNCTION app_tracker_assignment(p_unique_id text, p_at timestamptz)
  RETURNS TABLE (company_id uuid, tracker_id uuid, vehicle_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
  AS $$
    SELECT a.company_id, a.tracker_id, a.vehicle_id
    FROM tracker_assignments a JOIN trackers t ON t.id = a.tracker_id
    WHERE t.unique_id = p_unique_id
      AND a.starts_at <= p_at AND (a.ends_at IS NULL OR a.ends_at > p_at)
  $$;--> statement-breakpoint
CREATE FUNCTION app_tracker_companies(p_unique_id text)
  RETURNS TABLE (company_id uuid, tracker_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
  AS $$
    SELECT DISTINCT a.company_id, a.tracker_id
    FROM tracker_assignments a JOIN trackers t ON t.id = a.tracker_id
    WHERE t.unique_id = p_unique_id
  $$;--> statement-breakpoint
CREATE FUNCTION app_registered_tracker(p_unique_id text)
  RETURNS TABLE (company_id uuid, tracker_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
  AS $$
    SELECT t.company_id, t.id FROM trackers t
    WHERE t.unique_id = p_unique_id AND t.removed_at IS NULL
  $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION app_tracker_assignment(text, timestamptz), app_tracker_companies(text),
  app_registered_tracker(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_tracker_assignment(text, timestamptz), app_tracker_companies(text),
  app_registered_tracker(text) TO app_user;
