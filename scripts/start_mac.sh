#!/usr/bin/env bash
set -euo pipefail

IMAGE="finally-app"
CONTAINER="finally"
VOLUME="finally-data"

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

if [[ ! -f .env ]]; then
    echo ".env not found. Copy .env.example to .env and fill in your keys before starting." >&2
    exit 1
fi

BUILD=false
for arg in "$@"; do
    case "$arg" in
        --build) BUILD=true ;;
    esac
done

if $BUILD || ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
    echo "Building Docker image '$IMAGE'..."
    docker build -t "$IMAGE" .
fi

# Idempotent: remove any existing container with the same name
docker rm -f "$CONTAINER" >/dev/null 2>&1 || true

echo "Starting FinAlly container..."
docker run -d \
    --name "$CONTAINER" \
    -p 8000:8000 \
    -v "${VOLUME}:/app/db" \
    --env-file .env \
    "$IMAGE" >/dev/null

echo ""
echo "FinAlly is running at http://localhost:8000"
echo "Logs:  docker logs -f $CONTAINER"
echo "Stop:  scripts/stop_mac.sh"
