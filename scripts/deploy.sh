#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

: "${DEPLOY_TARGET:?Set DEPLOY_TARGET to user@tailscale-host before deploying.}"
: "${DEPLOY_ROOT:?Set DEPLOY_ROOT to the absolute remote release root before deploying.}"
: "${DEPLOY_HEALTHCHECK_URL:?Set DEPLOY_HEALTHCHECK_URL to the private HTTPS URL before deploying.}"

if [[ "$DEPLOY_TARGET" == -* || "$DEPLOY_ROOT" != /* || "$DEPLOY_ROOT" == '/' || "$DEPLOY_ROOT" == *' '* || "$DEPLOY_ROOT" == *'..'* ]]; then
  echo "DEPLOY_TARGET or DEPLOY_ROOT is unsafe or malformed." >&2
  exit 1
fi
case "$DEPLOY_HEALTHCHECK_URL" in
  https://*) ;;
  *) echo "DEPLOY_HEALTHCHECK_URL must use private HTTPS (Tailscale Serve)." >&2; exit 1 ;;
esac
if [[ "${ALLOW_DIRTY_RELEASE:-0}" == '1' ]]; then
  echo "Stable deployment refuses ALLOW_DIRTY_RELEASE=1; commit the release first." >&2
  exit 1
fi
for command in curl rsync ssh; do
  command -v "$command" >/dev/null 2>&1 || { echo "Required command is missing: $command" >&2; exit 1; }
done

release_file="$(mktemp "${TMPDIR:-/tmp}/cafe-imperio-release.XXXXXX")"
cleanup() { rm -f -- "$release_file"; }
trap cleanup EXIT
RELEASE_DIR_FILE="$release_file" "$repo_root/scripts/build-release.sh"
release_dir="$(<"$release_file")"
release_id="$(basename "$release_dir")"
if [[ ! -d "$release_dir" || ! "$release_id" =~ ^[A-Za-z0-9._-]+$ ]]; then
  echo "Release build did not produce a valid artifact directory." >&2
  exit 1
fi

ssh_options=(-o BatchMode=yes)
remote_release="$DEPLOY_ROOT/releases/$release_id"
echo "Checking remote release root without touching the active release..."
previous_target="$(ssh "${ssh_options[@]}" "$DEPLOY_TARGET" bash -s -- "$DEPLOY_ROOT" "$release_id" <<'REMOTE'
set -euo pipefail
root="$1"
release_id="$2"
if [[ -e "$root/current" && ! -L "$root/current" ]]; then
  echo "Remote current is not a symlink; refusing deployment." >&2
  exit 1
fi
mkdir -p "$root/releases"
if [[ -e "$root/releases/$release_id" ]]; then
  echo "Remote release already exists; refusing overwrite: $root/releases/$release_id" >&2
  exit 1
fi
if [[ -L "$root/current" ]]; then readlink -f "$root/current"; fi
REMOTE
)"

echo "Transferring compiled artifacts to $DEPLOY_TARGET:$remote_release"
rsync -a --delete --exclude='*.map' -e "ssh ${ssh_options[*]}" "$release_dir/" "$DEPLOY_TARGET:$remote_release/"

echo "Validating the inactive remote release..."
ssh "${ssh_options[@]}" "$DEPLOY_TARGET" bash -s -- "$DEPLOY_ROOT" "$release_id" <<'REMOTE'
set -euo pipefail
root="$1"
release_id="$2"
release="$root/releases/$release_id"
test -f "$release/index.html"
test -f "$release/release.json"
forbidden_files="$(find "$release" -type f \( -name '*.map' -o -name '*.ts' -o -name '*.tsx' -o -name '.env' -o -name '.env.*' -o -name '*.pem' -o -name '*.key' \) -print)"
if [[ -n "$forbidden_files" ]]; then echo "$forbidden_files" >&2; exit 1; fi
if grep -R -n -E --include='*.js' --include='*.html' --include='*.json' 'BaristaLab|__cafeLabDebug|DEVELOPMENT TOOL|src/lab|/lab/barista|__APP_VERSION__|__BUILD_COMMIT__' "$release"; then
  echo "Development-only marker found in remote release." >&2
  exit 1
fi
REMOTE

activate_remote() {
  local id="$1"
  ssh "${ssh_options[@]}" "$DEPLOY_TARGET" bash -s -- "$DEPLOY_ROOT" "$id" <<'REMOTE'
set -euo pipefail
root="$1"
release_id="$2"
release="$root/releases/$release_id"
test -d "$release"
link="$root/.current.$release_id.$$"
if [[ -e "$link" || -L "$link" ]]; then echo "Temporary activation link already exists: $link" >&2; exit 1; fi
ln -s "releases/$release_id" "$link"
mv -Tf "$link" "$root/current"
REMOTE
}

echo "Atomically activating $release_id"
activate_remote "$release_id"

health_url="${DEPLOY_HEALTHCHECK_URL%/}/release.json"
echo "Verifying private HTTPS endpoint: $health_url"
if ! response="$(curl --fail --silent --show-error --max-time 15 "$health_url")" || [[ "$response" != *"\"releaseId\": \"$release_id\""* ]]; then
  echo "HTTP verification failed; the deployment is not considered successful." >&2
  if [[ -n "$previous_target" ]]; then
    previous_id="$(basename "$previous_target")"
    if [[ "$previous_id" =~ ^[A-Za-z0-9._-]+$ ]]; then
      echo "Restoring previous release $previous_id"
      activate_remote "$previous_id"
    fi
  else
    echo "No previous release was available for automatic rollback." >&2
  fi
  exit 1
fi

echo "Deployment verified: $release_id"
