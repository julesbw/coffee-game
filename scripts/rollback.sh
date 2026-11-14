#!/usr/bin/env bash
set -euo pipefail

: "${DEPLOY_TARGET:?Set DEPLOY_TARGET to user@tailscale-host before rolling back.}"
: "${DEPLOY_ROOT:?Set DEPLOY_ROOT to the absolute remote release root before rolling back.}"
: "${DEPLOY_HEALTHCHECK_URL:?Set DEPLOY_HEALTHCHECK_URL to the private HTTPS URL before rolling back.}"
release_id="${1:-${RELEASE_ID:-}}"
if [[ -z "$release_id" || ! "$release_id" =~ ^[A-Za-z0-9._-]+$ ]]; then
  echo "Usage: RELEASE_ID=v0.8.4-<commit> npm run rollback:stable" >&2
  exit 1
fi
if [[ "$DEPLOY_TARGET" == -* || "$DEPLOY_ROOT" != /* || "$DEPLOY_ROOT" == '/' || "$DEPLOY_ROOT" == *' '* || "$DEPLOY_ROOT" == *'..'* ]]; then
  echo "DEPLOY_TARGET or DEPLOY_ROOT is unsafe or malformed." >&2
  exit 1
fi
case "$DEPLOY_HEALTHCHECK_URL" in
  https://*) ;;
  *) echo "DEPLOY_HEALTHCHECK_URL must use private HTTPS (Tailscale Serve)." >&2; exit 1 ;;
esac
for command in curl ssh; do
  command -v "$command" >/dev/null 2>&1 || { echo "Required command is missing: $command" >&2; exit 1; }
done

ssh_options=(-o BatchMode=yes)
previous_target="$(ssh "${ssh_options[@]}" "$DEPLOY_TARGET" bash -s -- "$DEPLOY_ROOT" "$release_id" <<'REMOTE'
set -euo pipefail
root="$1"
release_id="$2"
if [[ -e "$root/current" && ! -L "$root/current" ]]; then echo "Remote current is not a symlink." >&2; exit 1; fi
release="$root/releases/$release_id"
test -d "$release"
test -f "$release/release.json"
if [[ -L "$root/current" ]]; then readlink -f "$root/current"; fi
REMOTE
)"
previous_id="$(basename "$previous_target")"
if [[ "$previous_id" == "$release_id" ]]; then
  echo "$release_id is already active."
  exit 0
fi

activate_remote() {
  local id="$1"
  ssh "${ssh_options[@]}" "$DEPLOY_TARGET" bash -s -- "$DEPLOY_ROOT" "$id" <<'REMOTE'
set -euo pipefail
root="$1"
release_id="$2"
test -d "$root/releases/$release_id"
link="$root/.current.$release_id.$$"
if [[ -e "$link" || -L "$link" ]]; then echo "Temporary activation link already exists: $link" >&2; exit 1; fi
ln -s "releases/$release_id" "$link"
mv -Tf "$link" "$root/current"
REMOTE
}

echo "Activating rollback target $release_id"
activate_remote "$release_id"
health_url="${DEPLOY_HEALTHCHECK_URL%/}/release.json"
if ! response="$(curl --fail --silent --show-error --max-time 15 "$health_url")" || [[ "$response" != *"\"releaseId\": \"$release_id\""* ]]; then
  echo "Rollback HTTP verification failed; restoring $previous_id." >&2
  if [[ "$previous_id" =~ ^[A-Za-z0-9._-]+$ && -n "$previous_id" ]]; then activate_remote "$previous_id"; fi
  exit 1
fi
echo "Rollback verified: $release_id"
