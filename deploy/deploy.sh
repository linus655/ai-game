#!/usr/bin/env bash
# Build the app, copy it to the install directory and restart its systemd service.
# Run it on the server as root. Override the defaults with environment variables, for example:
#   DEPLOY_DIR=/srv/ai-game SERVICE=ai-game ./deploy/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."

DEPLOY_DIR="${DEPLOY_DIR:-/opt/ai-game}"
SERVICE="${SERVICE:-ai-game}"

npm ci --no-audit --no-fund
npm test
npm run build
install -d -o root -g root -m 755 "$DEPLOY_DIR"
rsync -a --delete --exclude '*.md' \
  dist server shared node_modules package.json package-lock.json "$DEPLOY_DIR/"
systemctl restart "$SERVICE"
systemctl is-active "$SERVICE"
