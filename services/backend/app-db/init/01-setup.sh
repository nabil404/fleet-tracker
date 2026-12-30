#!/bin/bash
# Runs once, when the database volume is empty.
set -euo pipefail

psql -v ON_ERROR_STOP=1 -U postgres -d postgres \
  -v owner_pw="$APP_OWNER_PASSWORD" \
  -v user_pw="$APP_USER_PASSWORD" <<'SQL'
CREATE ROLE app_owner LOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS PASSWORD :'owner_pw';
CREATE ROLE app_user LOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS PASSWORD :'user_pw';
CREATE DATABASE tracker OWNER app_owner;
CREATE DATABASE tracker_test OWNER app_owner;
REVOKE CONNECT ON DATABASE tracker, tracker_test FROM PUBLIC;
GRANT CONNECT ON DATABASE tracker, tracker_test TO app_owner, app_user;
SQL

for db in tracker tracker_test; do
  psql -v ON_ERROR_STOP=1 -U postgres -d "$db" <<'SQL'
CREATE EXTENSION postgis;
GRANT USAGE ON SCHEMA public TO app_user;
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO app_user;
SQL
done
