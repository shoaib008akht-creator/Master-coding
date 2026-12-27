#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
PORT="${1:-8080}"
echo "Starting CodeForge Offline IDE on http://127.0.0.1:${PORT} ..."
if command -v xdg-open >/dev/null 2>&1; then
  (sleep 1 && xdg-open "http://127.0.0.1:${PORT}" >/dev/null 2>&1) &
elif command -v open >/dev/null 2>&1; then
  (sleep 1 && open "http://127.0.0.1:${PORT}" >/dev/null 2>&1) &
fi
exec python3 server.py --host 127.0.0.1 --port "${PORT}"
