#!/bin/bash
# Runs once, when the database volume is empty.
set -euo pipefail

psql -v ON_ERROR_STOP=1 -U postgres -d postgres \
  -v traccar_pw="$TRACCAR_DB_PASSWORD" <<'SQL'
CREATE ROLE traccar LOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS PASSWORD :'traccar_pw';
CREATE DATABASE traccar OWNER traccar;
REVOKE CONNECT ON DATABASE traccar FROM PUBLIC;
GRANT CONNECT ON DATABASE traccar TO traccar;
SQL
