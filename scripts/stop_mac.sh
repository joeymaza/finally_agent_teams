#!/usr/bin/env bash
set -euo pipefail

CONTAINER="finally"

docker stop "$CONTAINER" >/dev/null 2>&1 || true
docker rm   "$CONTAINER" >/dev/null 2>&1 || true

echo "FinAlly stopped. Data volume 'finally-data' is preserved."
