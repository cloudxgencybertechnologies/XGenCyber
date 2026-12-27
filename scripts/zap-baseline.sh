#!/usr/bin/env bash
# OWASP ZAP Baseline Scan Automation (POSIX Bash)
# Scans local built apps: Web (port 3000), API (port 4000), Admin (port 5173)
# Uses pinned image ghcr.io/zaproxy/zaproxy:stable

set -euo pipefail

TARGET="${1:-all}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> Verifying Docker daemon status..."
if ! docker ps >/dev/null 2>&1; then
    echo "Docker is not running or not accessible" >&2
    exit 1
fi

WEB_REPORT_DIR="$ROOT_DIR/security-reports/web"
API_REPORT_DIR="$ROOT_DIR/security-reports/api"
ADMIN_REPORT_DIR="$ROOT_DIR/security-reports/admin"

mkdir -p "$WEB_REPORT_DIR" "$API_REPORT_DIR" "$ADMIN_REPORT_DIR"

# 1. Seed e2e test database
echo "==> Seeding e2e database..."
node node_modules/tsx/dist/cli.mjs e2e/support/seed.ts

# 2. Write API crawler hook for public endpoints
cat << 'EOF' > "$API_REPORT_DIR/hooks.py"
def zap_started(zap, target):
    endpoints = [
        "/api/v1/health",
        "/api/v1/public/groups",
        "/api/v1/public/services",
        "/api/v1/public/services/cloud-penetration-testing",
        "/api/v1/public/settings",
        "/api/v1/public/team",
        "/api/v1/public/faqs",
    ]
    for ep in endpoints:
        url = target.rstrip("/") + ep
        zap.core.access_url(url=url)
EOF

# 3. Start local background servers
PIDS=()
cleanup() {
    echo "==> Stopping local servers..."
    for pid in "${PIDS[@]}"; do
        kill -9 "$pid" 2>/dev/null || true
    done
}
trap cleanup EXIT INT TERM

echo "==> Starting local built servers (API, Admin, Web)..."
node node_modules/tsx/dist/cli.mjs e2e/support/startApi.ts &
PIDS+=($!)

node node_modules/tsx/dist/cli.mjs e2e/support/startAdmin.ts &
PIDS+=($!)

node node_modules/tsx/dist/cli.mjs e2e/support/startWeb.ts &
PIDS+=($!)

wait_for_port() {
    local url="$1"
    local name="$2"
    echo "    Waiting for $name at $url..."
    local ready=false
    for _ in $(seq 1 30); do
        if curl -s -o /dev/null -w "%{http_code}" "$url" 2>/dev/null | grep -qE '^(200|404|308|307)$'; then
            ready=true
            echo "    $name is ready."
            break
        fi
        sleep 1
    done
    if [ "$ready" = false ]; then
        echo "Timeout waiting for $name at $url" >&2
        exit 1
    fi
}

wait_for_port "http://localhost:4000/api/v1/health" "API Server"
wait_for_port "http://localhost:5173" "Admin Static Server"
wait_for_port "http://localhost:3000" "Web Server"

# 4. Execute ZAP baseline scans
if [ "$TARGET" = "all" ] || [ "$TARGET" = "web" ]; then
    echo "==> Running ZAP Baseline Scan on Web (http://host.docker.internal:3000)..."
    docker run --rm -e _JAVA_OPTIONS="-Djava.net.preferIPv4Stack=true" \
        -v "$WEB_REPORT_DIR:/zap/wrk/:rw" \
        ghcr.io/zaproxy/zaproxy:stable zap-baseline.py \
        -t http://host.docker.internal:3000 \
        -r report.html -J report.json -w report.md -I
fi

if [ "$TARGET" = "all" ] || [ "$TARGET" = "api" ]; then
    echo "==> Running ZAP Baseline Scan on API (http://host.docker.internal:4000)..."
    docker run --rm -e _JAVA_OPTIONS="-Djava.net.preferIPv4Stack=true" \
        -v "$API_REPORT_DIR:/zap/wrk/:rw" \
        ghcr.io/zaproxy/zaproxy:stable zap-baseline.py \
        -t http://host.docker.internal:4000 \
        --hook /zap/wrk/hooks.py \
        -r report.html -J report.json -w report.md -I
fi

if [ "$TARGET" = "all" ] || [ "$TARGET" = "admin" ]; then
    echo "==> Running ZAP Baseline Scan on Admin (http://host.docker.internal:5173)..."
    docker run --rm -e _JAVA_OPTIONS="-Djava.net.preferIPv4Stack=true" \
        -v "$ADMIN_REPORT_DIR:/zap/wrk/:rw" \
        ghcr.io/zaproxy/zaproxy:stable zap-baseline.py \
        -t http://host.docker.internal:5173 \
        -r report.html -J report.json -w report.md -I
fi

echo "==> ZAP Baseline Scans Completed Successfully."
