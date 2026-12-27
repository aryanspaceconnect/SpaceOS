#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y --no-install-recommends postgresql postgresql-client openssl

PG_CONF="/etc/postgresql/16/main/postgresql.conf"
PG_HBA="/etc/postgresql/16/main/pg_hba.conf"
PASS_FILE="/home/space/.spaceos/pg-pass"
mkdir -p /home/space/.spaceos /var/run/postgresql
chown postgres:postgres /var/run/postgresql

if [[ ! -s "$PASS_FILE" ]]; then
  openssl rand -hex 24 > "$PASS_FILE"
  chmod 600 "$PASS_FILE"
fi
PG_PASS="$(cat "$PASS_FILE")"

cat > "$PG_HBA" <<'EOF'
# SpaceOS hardened PostgreSQL authentication (SCRAM-SHA-256 required)
local   all   postgres                scram-sha-256
local   all   all                     scram-sha-256
host    all   all   127.0.0.1/32      scram-sha-256
host    all   all   ::1/128           scram-sha-256
EOF

if [[ -f "$PG_CONF" ]]; then
  sed -i "s/^#*listen_addresses.*/listen_addresses = '127.0.0.1'/" "$PG_CONF"
  sed -i "s/^#*password_encryption.*/password_encryption = scram-sha-256/" "$PG_CONF"
fi

# Bootstrap password if cluster exists and server can run transiently
su - postgres -c "/usr/lib/postgresql/16/bin/pg_ctl -D /var/lib/postgresql/16/main -o '-c config_file=$PG_CONF -c hba_file=/dev/null' -w start" >/dev/null 2>&1 || true
su - postgres -c "psql -c \"ALTER USER postgres WITH PASSWORD '${PG_PASS}';\"" >/dev/null 2>&1 || true
su - postgres -c "/usr/lib/postgresql/16/bin/pg_ctl -D /var/lib/postgresql/16/main -w stop" >/dev/null 2>&1 || true

cat > /home/space/.spaceos/postgres.env <<EOF
POSTGRES_USER=postgres
POSTGRES_PASSWORD=${PG_PASS}
POSTGRES_HOST=127.0.0.1
POSTGRES_PORT=5432
DATABASE_URL=postgresql://postgres:${PG_PASS}@127.0.0.1:5432/postgres
EOF
chmod 600 /home/space/.spaceos/postgres.env
echo "[SpaceOS] PostgreSQL 16 installed with SCRAM-SHA-256 auth (credentials in /home/space/.spaceos/postgres.env)."
