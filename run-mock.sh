#!/usr/bin/env bash
# Runs the Mulligan frontend in mock mode (simulated exchange, no backend) on http://localhost:3000
set -euo pipefail
cd "$(dirname "$0")"

if command -v pnpm >/dev/null 2>&1; then
  PNPM=(pnpm)
else
  PNPM=(npx -y pnpm@10.28.0)
fi

[ -f frontend/.env.local ] || cp frontend/.env.example frontend/.env.local

"${PNPM[@]}" install
"${PNPM[@]}" --filter @mulligan/schemas build
"${PNPM[@]}" --filter @mulligan/sdk build

cd frontend
exec "${PNPM[@]}" exec next dev -p 3000
