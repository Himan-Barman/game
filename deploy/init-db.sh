#!/bin/sh
set -eu
psql -v ON_ERROR_STOP=1 --username postgres --dbname postgres --set app_password="$APP_PASSWORD" <<'SQL'
CREATE ROLE broplay LOGIN PASSWORD :'app_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE DATABASE broplay OWNER broplay;
SQL
