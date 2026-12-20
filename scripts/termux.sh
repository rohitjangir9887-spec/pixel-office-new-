#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  printf '%s\n' 'Termux में पहले चलाएँ / Install first: pkg install nodejs-lts git'
  exit 1
fi

if ! node -e 'const [major, minor] = process.versions.node.split(".").map(Number); process.exit(major >= 23 || (major === 22 && minor >= 12) || (major === 20 && minor >= 19) ? 0 : 1)'; then
  printf '%s\n' 'Node.js 20.19+, 22.12+ or newer is required. Run: pkg upgrade'
  exit 1
fi

npm ci --include=dev
npm run build

export HOST=127.0.0.1
export PORT="${PORT:-8787}"
printf 'ब्राउज़र में खोलें / Open in your browser: http://127.0.0.1:%s\n' "$PORT"
exec npm start
