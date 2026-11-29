#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_ROOT"

if [[ ! -d node_modules ]]; then
  echo "Dependencies are missing. Run npm install in $PROJECT_ROOT first." >&2
  exit 1
fi

if [[ -z "${VIRTUAL_ENV:-}" ]]; then
  python3 -m simulator.server &
else
  python -m simulator.server &
fi
API_PID=$!
npm run dev -- --host 127.0.0.1 &
VITE_PID=$!

cleanup() {
  kill "$API_PID" "$VITE_PID" 2>/dev/null || true
  wait "$API_PID" "$VITE_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "Open http://127.0.0.1:1420 when the frontend is ready."
wait
