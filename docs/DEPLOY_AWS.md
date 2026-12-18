# AWS deployment path

## Deployed host

The Sydney deployment uses AWS CLI profile `broplay`, EC2 instance `i-0df441c2024b71afe`, and Elastic IP `52.62.228.216` (`eipalloc-09ac8969e7cecf60e`). The deployed application revision is `6930bd1`. It runs the production Compose file with a 20 GiB encrypted gp3 disk and persistent Docker volumes. The t3.small instance uses standard CPU credits. Usage consumes the project's Free plan credits.

The production build completed. The web container returned HTTP 200, the game health endpoint returned healthy, and a two-client test verified room creation, readiness, starting a match and identical authoritative dice results. Public ingress allows TCP 80 and 443. Temporary SSH rules were removed after verification.

The GoDaddy apex A record resolves to `52.62.228.216`. HTTPS returns the Bro Play homepage, `www.smartcampuss.online` redirects to the apex, and a two-player room passed creation, readiness, start and synchronized roll checks over public WSS. The Elastic IP stays assigned to this deployment until it is explicitly released.

Resend credentials and sender verification remain pending. Configure `RESEND_API_KEY` and `RESEND_FROM` in the host's private `.env`, recreate the game container, and complete a real email verification before treating that feature as live.

The previous public address was `54.79.189.158`. It was absent from the EC2 inventory in this AWS project, so the old application must be identified in its own hosting project before it can be retired.

The host was created through direct AWS APIs. CloudFormation failed its delegated permission checks before creating resources, and its empty failed stack was removed. Systems Manager registers the instance but Run Command returns AccessDenied. Operational verification used EC2 Instance Connect with pinned host-key verification, SSH ingress restricted to the operator's current IP, and rule removal in a finally block. The first-boot script is in `deploy/bootstrap.sh`.

## Production at smartcampuss.online

The production Compose file runs one authoritative game process, one Next.js process and Caddy on a single host. Caddy serves HTTPS and forwards WebSocket upgrades on `/ws`. Game state and TLS certificates use named volumes. Keep the EC2 disk persistent and back up the game volume before updates.

1. Identify the existing application and take its backup. Record its DNS address and TTL. Prepare the replacement on an EC2 host with Docker Engine and Compose. Permit inbound TCP 80 and 443. Restrict administrative access to the operator.
2. Clone the release. Configure a verified sender for the domain in Resend using the DNS records shown for that account. Preserve existing mail records. Put `RESEND_FROM` and a restricted sending key in a private host-side `.env` file readable only by the deploy user.
3. Run `docker compose -f compose.production.yaml up -d --build`. On a memory-constrained machine, build the same images on a compatible larger builder, transfer them and run Compose with `--no-build`. Check `docker compose -f compose.production.yaml ps` and the game health status.
4. Update the apex address in the authoritative DNS zone to the new host. Check for a conflicting apex AAAA record before switching. Caddy requests the public certificate when the domain reaches the gateway.
5. Load the home page over HTTPS. Join the same private room in two independent browser profiles and check that both see the same roll after a reconnect. Complete one email verification. Retire the old application only after those live checks succeed.
6. To roll back the cutover, restore the recorded DNS target while the previous host is still available. For a later Bro Play release rollback, redeploy the prior image and restore its compatible volume backup if necessary.

Bro Play currently runs as two processes: Next.js on port 3000 and the persistent WebSocket game server on port 2567. A single EC2 instance can host both for an early test deployment. This is a capacity assumption, not a measured guarantee. Test the chosen instance and watch memory, CPU, network, and credits.

AWS's [current EC2 Free Tier documentation](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-free-tier-usage.html) says eligible instances and credits depend on account eligibility; the new Free plan lasts up to six months or until credits run out. Select only an instance and AMI marked eligible in your account. Set an AWS Budget alert before launching.

## Recommended small deployment

1. Launch an eligible Amazon Linux 2023 EC2 instance. Keep SSH limited to your IP. Open ports 80 and 443 publicly. Do not expose 3000 or 2567 publicly after configuring the reverse proxy.
2. Install Node 20+, npm, and Nginx. Clone this repository on the instance. Run `npm ci` and `npm run build`. Building on a small instance may exhaust memory; build a Docker image elsewhere if that happens.
3. Copy `.env.example` to an environment file. Set `NEXT_PUBLIC_GAME_SERVER_URL=wss://YOUR_DOMAIN/ws`, `ALLOWED_ORIGIN=https://YOUR_DOMAIN`, and `DATA_FILE` to a path on the persistent EBS volume. The public URL is baked into the web build, so rebuild after changing it.
4. Run `npm start` and `npm run server` as separate systemd services under an unprivileged user, each configured to restart on failure. Start the game server with `DATA_FILE` set; its room and guest snapshots are written atomically to that path.
5. Configure Nginx with `/` proxied to 127.0.0.1:3000 and `/ws` proxied to 127.0.0.1:2567 with WebSocket upgrade headers. Terminate HTTPS with a trusted certificate. An example is below.
6. Check `https://YOUR_DOMAIN`, `https://YOUR_DOMAIN/play/ludo?mode=online`, and the server `/health` endpoint from the instance. Test with two independent browsers before inviting users.

```nginx
server {
  listen 443 ssl;
  server_name YOUR_DOMAIN;
  ssl_certificate /path/to/fullchain.pem;
  ssl_certificate_key /path/to/privkey.pem;

  location /ws {
    proxy_pass http://127.0.0.1:2567/;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_read_timeout 70s;
  }
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

Docker Compose is also provided for local development. For production on a very small instance, direct systemd services avoid Docker's extra memory use. Keep the snapshot file on persistent storage and back it up. The current file store supports one game-server process only; it has no cross-instance coordination or transactional rankings. PostgreSQL and Redis belong in the next milestone after capacity and cost have been measured. Voice needs a separately sized LiveKit deployment or Cloud account and is not enabled in this release.
