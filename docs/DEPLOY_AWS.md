# AWS deployment

Bro Play is hosted on one Sydney (`ap-southeast-2`) EC2 project behind Caddy at `smartcampuss.online`. The repository is `https://github.com/Himan-Barman/game`. The public ingress exposes only 80 and 443. Caddy forwards `/ws` and `/api/*` to the authoritative game service. The production Compose stack contains web, game, PostgreSQL 17, and Caddy. Database and TLS volumes use persistent EBS storage.

Before updating, back up the current game data volume and database volume. Generate separate random alphanumeric values for `POSTGRES_PASSWORD` and `DATABASE_PASSWORD`, and place them in `/opt/broplay/.env` readable only by the deployment user. The PostgreSQL init script creates a limited `broplay` role. Preserve the preexisting `game_data` volume; the new server imports its JSON snapshot on the first database start. Set `RESEND_API_KEY` and `RESEND_FROM` only after the sending domain is verified. Set `TURN_URL` and `TURN_SECRET` when a compatible TURN relay is available.

Run `docker compose -f compose.production.yaml config`, then `docker compose -f compose.production.yaml up -d --build`. Verify all services are healthy, `https://smartcampuss.online` returns the new home, `/api/config` reports accounts available, and two independent browsers can create a room and see the same roll. Test real verification/reset email before calling email live. A code push alone does not update the EC2 containers; the Compose deployment is a separate step.

Rollback uses the backed-up volumes and previous images. PostgreSQL major versions require an explicit dump/restore or `pg_upgrade`; keep the version pinned at 17 until a migration is planned. This one-process architecture supports early traffic but has no measured concurrency capacity or multi-host failover. Monitor EC2 CPU credits, memory, disk, and PostgreSQL size.

The old host at `54.79.189.158` was not present in this AWS project and cannot be safely removed until its owner and service are identified. Do not delete unrelated infrastructure based on the public IP alone.
