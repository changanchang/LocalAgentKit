#!/bin/sh
set -eu
cd -- "$(dirname -- "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 22.18+ required. / 请先安装 Node.js 22.18 或以上版本。" >&2
  exit 1
fi
exec node src/main.ts "$@"
