#!/bin/bash

# --- CONFIGURATION ---
# strict mode: exit on error, undefined vars, or pipe failures
set -euo pipefail

IMAGE_NAME="talhaasim/devops-roadmap:2.4"
CONTAINER_NAME="BQ_DevOps"
HOST_PORT=8189
CONTAINER_PORT=80

# Colors for pretty output
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${YELLOW}--- Starting Deployment: ${IMAGE_NAME} ---${NC}"

# 1. BUILD
# We capture the exit code. If build fails, script stops here.
# We don't want to delete the running container if the new build is broken.
echo -e "Building image..."
if ! docker build -t "$IMAGE_NAME" .; then
    echo -e "${RED}Build failed! Existing container was NOT touched.${NC}"
    exit 1
fi

# 2. CLEANUP
# Check if container exists before trying to stop it
if [ "$(docker ps -aq -f name=^/${CONTAINER_NAME}$)" ]; then
    echo -e "Removing old container..."
    docker stop "$CONTAINER_NAME" >/dev/null
    docker rm "$CONTAINER_NAME" >/dev/null
fi

# 3. RUN (Optimized & Hardened)
echo -e "Starting new container..."
docker run -d \
  --name "$CONTAINER_NAME" \
  \
  `# --- NETWORKING ---` \
  -p "$HOST_PORT:$CONTAINER_PORT" \
  \
  `# --- RESTART POLICY ---` \
  --restart unless-stopped \
  \
  `# --- SECURITY HARDENING (Crucial for Production) ---` \
  --cap-drop=ALL             `# Drop all Linux capabilities` \
  --security-opt=no-new-privileges \
  --read-only                `# Make filesystem read-only (immutable)` \
  --tmpfs /tmp               `# Allow writing to /tmp in RAM if app needs it` \
  \
  `# --- RESOURCE LIMITS (Protect the Host) ---` \
  --memory="64m"             `# Zig is tiny, it won't need more` \
  --cpus="0.5"               `# Limit to half a core` \
  \
  "$IMAGE_NAME" > /dev/null

# 4. VERIFICATION & CLEANUP
echo -e "${GREEN}Success! Server is up.${NC}"

# Brief pause to let the server initialize
sleep 1

# Check if it actually responds
if curl --output /dev/null --silent --head --fail "http://localhost:$HOST_PORT"; then
    STATUS="${GREEN}ONLINE${NC}"
else
    STATUS="${RED}OFFLINE (Check logs)${NC}"
fi

# Clean up build artifacts (dangling builder images) to save disk space
docker image prune -f --filter "label=stage=builder" >/dev/null 2>&1 || true

# 5. REPORT
SIZE=$(docker images "$IMAGE_NAME" --format "{{.Size}}")
echo "--------------------------------------------"
echo -e "Status:    $STATUS"
echo -e "Size:      ${YELLOW}$SIZE${NC}"
echo -e "URL:       http://localhost:$HOST_PORT"
echo -e "Resources: 64MB RAM limit, Read-Only FS"
echo "--------------------------------------------"
