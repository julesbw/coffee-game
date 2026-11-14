#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

version="$(node --input-type=module -e "import { readFileSync } from 'node:fs'; console.log(JSON.parse(readFileSync('package.json', 'utf8')).version)")"
commit_sha="$(git rev-parse --short=12 HEAD 2>/dev/null || true)"
commit_sha="${commit_sha:-unknown}"
built_at="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
git_dirty='false'
if [[ -n "$(git status --porcelain)" ]]; then
  if [[ "${ALLOW_DIRTY_RELEASE:-0}" != '1' ]]; then
    echo "Working tree is not clean; commit the release before building stable artifacts." >&2
    echo "Use ALLOW_DIRTY_RELEASE=1 only for local, explicitly non-stable checks." >&2
    exit 1
  fi
  git_dirty='true'
fi
if [[ -n "${RELEASE_ID:-}" ]]; then
  release_id="$RELEASE_ID"
elif [[ "$commit_sha" == 'unknown' ]]; then
  release_id="v${version}-unknown-$(date -u '+%Y%m%dT%H%M%SZ')"
elif [[ "$git_dirty" == 'true' ]]; then
  release_id="v${version}-${commit_sha}-dirty-$(date -u '+%Y%m%dT%H%M%SZ')"
else
  release_id="v${version}-${commit_sha}"
fi
if [[ ! "$release_id" =~ ^[A-Za-z0-9._-]+$ ]]; then
  echo "RELEASE_ID contains unsupported characters: $release_id" >&2
  exit 1
fi

echo "Validating release $release_id"
npm run typecheck
npm test
if [[ "${RUN_E2E:-1}" == '1' ]]; then
  npm run test:e2e
elif [[ "${RUN_E2E:-1}" != '0' ]]; then
  echo "RUN_E2E must be 0 or 1." >&2
  exit 1
fi

VITE_COMMIT_SHA="$commit_sha" npm run build

artifact_root="${RELEASE_OUTPUT_DIR:-$repo_root/.release}"
if [[ "$artifact_root" != /* ]]; then artifact_root="$repo_root/$artifact_root"; fi
release_dir="$artifact_root/$release_id"
if [[ -e "$release_dir" ]]; then
  echo "Release directory already exists; refusing to overwrite it: $release_dir" >&2
  exit 1
fi

mkdir -p "$artifact_root"
mkdir "$release_dir"
cp -R "$repo_root/dist/." "$release_dir/"

RELEASE_FILE="$release_dir/release.json" \
APP_VERSION="$version" \
RELEASE_ID="$release_id" \
GIT_COMMIT="$commit_sha" \
GIT_DIRTY="$git_dirty" \
BUILT_AT="$built_at" \
node --input-type=module <<'NODE'
import { writeFileSync } from 'node:fs';

const metadata = {
  applicationVersion: process.env.APP_VERSION,
  releaseId: process.env.RELEASE_ID,
  gitCommit: process.env.GIT_COMMIT,
  gitDirty: process.env.GIT_DIRTY === 'true',
  builtAt: process.env.BUILT_AT,
  artifact: 'static-vite-dist',
};
writeFileSync(process.env.RELEASE_FILE, `${JSON.stringify(metadata, null, 2)}\n`, 'utf8');
NODE

"$repo_root/scripts/validate-production.sh" "$release_dir"

if [[ -n "${RELEASE_DIR_FILE:-}" ]]; then
  printf '%s\n' "$release_dir" > "$RELEASE_DIR_FILE"
fi
echo "Release prepared: $release_dir"
