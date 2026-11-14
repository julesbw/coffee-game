#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
artifact_dir="${1:-$repo_root/dist}"
if [[ "$artifact_dir" != /* ]]; then artifact_dir="$repo_root/$artifact_dir"; fi

if [[ ! -d "$artifact_dir" || ! -f "$artifact_dir/index.html" ]]; then
  echo "Production artifact is missing index.html: $artifact_dir" >&2
  exit 1
fi
if ! command -v rg >/dev/null 2>&1; then
  echo "rg is required for production artifact validation." >&2
  exit 1
fi

forbidden_files="$(find "$artifact_dir" -type f \( -name '*.map' -o -name '*.ts' -o -name '*.tsx' -o -name '.env' -o -name '.env.*' -o -name '*.pem' -o -name '*.key' \) -print)"
if [[ -n "$forbidden_files" ]]; then
  echo "Development or sensitive files found in production artifacts:" >&2
  echo "$forbidden_files" >&2
  exit 1
fi

forbidden_dirs="$(find "$artifact_dir" -type d \( -name '.git' -o -name 'node_modules' -o -name 'src' \) -print)"
if [[ -n "$forbidden_dirs" ]]; then
  echo "Repository directories found in production artifacts:" >&2
  echo "$forbidden_dirs" >&2
  exit 1
fi

if rg -n --glob '*.js' --glob '*.html' --glob '*.json' 'BaristaLab|__cafeLabDebug|DEVELOPMENT TOOL|src/lab|/lab/barista|__APP_VERSION__|__BUILD_COMMIT__' "$artifact_dir"; then
  echo "Development-only route, source placeholder, or Lab marker found in production artifacts." >&2
  exit 1
fi

echo "Production artifact validated: $artifact_dir"
