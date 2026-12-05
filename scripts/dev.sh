#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
NODE24="$(ls -d "$NVM_DIR"/versions/node/v24.*/bin 2>/dev/null | sort | tail -n 1 || true)"
if [ -n "$NODE24" ]; then
  export PATH="$NODE24:$PATH"
fi
echo "Dev server Node $(node -v)"
node scripts/embed-templates.mjs
rm -rf dist
export PITCHMOON_LOCAL_BLOBS=1
export PITCHMOON_VITE_ORIGIN=http://localhost:5173
exec node ./node_modules/netlify-cli/bin/run.js dev
