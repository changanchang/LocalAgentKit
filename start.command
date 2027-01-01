#!/bin/zsh
# Optional macOS launcher. Run it yourself; it performs no install or remote call.
set -eu
cd -- "${0:A:h}"
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  echo 'Please install Node.js 22.18+ (recommended: 24 LTS) first. / 请先安装 Node.js 22.18 或以上版本。'
  exit 1
fi
exec node src/main.ts "$@"
