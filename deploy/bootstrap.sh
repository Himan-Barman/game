#!/bin/bash
set -euxo pipefail
exec > >(tee /var/log/broplay-bootstrap.log) 2>&1
dnf install -y docker git
systemctl enable --now docker
fallocate -l 2G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
mkdir -p /usr/local/lib/docker/cli-plugins
curl -fL --retry 3 https://github.com/docker/compose/releases/download/v2.40.3/docker-compose-linux-x86_64 -o /usr/local/lib/docker/cli-plugins/docker-compose
chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
curl -fL --retry 3 https://github.com/docker/buildx/releases/download/v0.39.1/buildx-v0.39.1.linux-amd64 -o /usr/local/lib/docker/cli-plugins/docker-buildx
chmod +x /usr/local/lib/docker/cli-plugins/docker-buildx
git clone https://github.com/Himan-Barman/game.git /opt/broplay
cd /opt/broplay
git checkout 6930bd1
docker compose -f compose.production.yaml up -d --build
