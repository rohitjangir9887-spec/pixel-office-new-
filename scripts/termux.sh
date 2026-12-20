#!/usr/bin/env bash
set -euo pipefail
cd -P -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

case "$PWD" in
  /sdcard|/sdcard/*|/storage|/storage/*|/mnt/media_rw|/mnt/media_rw/*)
    printf '%s\n' 'ऑफिस को Termux के $HOME में रखें। / Clone the repo under Termux $HOME, where npm can create and run files.' >&2
    exit 1
    ;;
esac

if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  printf '%s\n' 'Termux में पहले चलाएँ / Install first: pkg install nodejs-lts npm git' >&2
  exit 1
fi

if ! node -e 'const [major, minor] = process.versions.node.split(".").map(Number); process.exit(major >= 23 || (major === 22 && minor >= 12) || (major === 20 && minor >= 19) ? 0 : 1)'; then
  printf '%s\n' 'Node.js 20.19+, 22.12+ or newer is required. Run: pkg upgrade' >&2
  exit 1
fi

export npm_config_script_shell="$BASH"
export HOST=127.0.0.1
export PORT="${PORT:-8787}"
if [[ ! "$PORT" =~ ^[0-9]{1,5}$ ]] || (( 10#$PORT == 0 || 10#$PORT > 65535 )); then
  printf '%s\n' 'PORT must be between 1 and 65535. Example: PORT=8788 bash scripts/termux.sh' >&2
  exit 1
fi

case "${1:-}" in
  "")
    npm ci --include=dev --include=optional
    npm run build
    ;;
  --start)
    if [[ ! -r dist/index.html || ! -x node_modules/.bin/tsx ]]; then
      printf '%s\n' 'पहले सेटअप करें / Run bash scripts/termux.sh to install and build the app.' >&2
      exit 1
    fi
    ;;
  *)
    printf '%s\n' 'Usage: bash scripts/termux.sh [--start]' >&2
    exit 1
    ;;
esac

exec npm start
