# Café Imperio stable deployment

This document describes the private Ubuntu deployment for the v0.8.4 stable build. The repository does not contain a server address, SSH credential, private key, Tailscale hostname, or production data.

The deployment model is:

```text
local checks + Vite build
        │
        ▼
local .release/v<version>-<commit>/       (compiled artifacts only)
        │ rsync
        ▼
remote releases/v<version>-<commit>/     (inactive)
        │ validate files and markers
        ▼
remote current -> releases/v<version>-<commit>  (atomic symlink switch)
        │
        ▼
127.0.0.1:8787 -> Tailscale Serve -> private HTTPS
```

The active release directory is never edited in place. A failed transfer or validation leaves the existing `current` symlink untouched. A failed HTTPS health check automatically restores the previous release when one exists.

## Local prerequisites

- Node.js and npm compatible with the repository lockfile.
- Playwright browsers installed for the default release validation.
- `ssh`, `rsync`, `curl`, `git`, and `rg`.
- An SSH key already authorized on the Ubuntu server. Credentials and private keys stay outside this repository.

The release builder runs typecheck, Vitest, Playwright, and the production build by default:

```bash
npm ci
npm run release:build
```

The output is written to `.release/`, which is ignored by Git. `RUN_E2E=0` can be used for a local iteration when Playwright is unavailable, but a stable deployment should use the default full validation.

Stable release builds require a clean Git worktree so the recorded commit identifies the exact source. `ALLOW_DIRTY_RELEASE=1` is available only for local experiments; those artifacts receive a `dirty` release ID and `gitDirty: true` metadata and must not be deployed.

Each release contains `release.json` with the package version, release ID, Git commit, build timestamp, and artifact type. The production artifact validator rejects source maps, TypeScript, repository directories, credentials, Lab markers, development placeholders, and the `/lab/barista` route.

## Ubuntu server setup

Do this once, after inspecting the existing host. These commands are examples for the dedicated `/srv/cafe-imperio` root and port `8787`; adapt them only after confirming they do not conflict with existing services.

First inspect the host without changing it:

```bash
systemctl list-units --type=service --state=running
systemctl status cafe-imperio.service || true
sudo ss -ltnp
tailscale serve status
```

If the service name, port, or Tailscale Serve configuration already exists, stop and review it instead of replacing it. The setup must not overwrite an existing systemd unit or Tailscale configuration.

If the dedicated account and directories do not exist, create them according to the host’s access policy. The SSH deployment user must have write access to `releases/` without receiving access to private keys or unrelated directories.

Install the static service only when `/etc/systemd/system/cafe-imperio.service` does not already exist:

```bash
sudo install -d -o cafe-imperio -g cafe-imperio -m 0755 /srv/cafe-imperio/releases
sudo test ! -e /etc/systemd/system/cafe-imperio.service
sudo install -o root -g root -m 0644 deploy/cafe-imperio.service.example /etc/systemd/system/cafe-imperio.service
sudo systemctl daemon-reload
sudo systemctl enable --now cafe-imperio.service
```

The example service runs Python’s static server bound to `127.0.0.1:8787`. It does not expose the development server, repository files, or the public network.

If the SSH account cannot use `sudo`, use the user-service variant instead. Set `DEPLOY_ROOT` to `/home/julio/cafe-imperio`, create the directory and install `deploy/cafe-imperio.user.service.example` as `~/.config/systemd/user/cafe-imperio.service`, then run `systemctl --user daemon-reload` and `systemctl --user enable cafe-imperio.service`. A one-time administrator action is still required for reboot persistence: `sudo loginctl enable-linger julio`. Do not install both service variants on the same port.

Verify the local listener before configuring Tailscale:

```bash
curl --fail http://127.0.0.1:8787/
sudo ss -ltnp | grep ':8787'
```

Then inspect Tailscale Serve again and add a private HTTPS route only if the port and route are unused. Do not run a Serve reset command:

```bash
tailscale serve status
tailscale serve --https=443 http://127.0.0.1:8787
```

This uses Tailscale's private HTTPS reverse-proxy mode; consult the [official Serve CLI reference](https://tailscale.com/docs/reference/tailscale-cli/serve) if the installed client reports a syntax change.

Run `tailscale serve status` again after the change and confirm that only the intended private route was added. Use the resulting private HTTPS hostname as `DEPLOY_HEALTHCHECK_URL`:

```bash
curl --fail https://YOUR_TAILNET_HOSTNAME/release.json
```

## First deployment

Set deployment values only in the shell or an untracked local environment file. Do not commit them:

```bash
export DEPLOY_TARGET='ubuntu-user@your-server-tailnet-name'
export DEPLOY_ROOT='/srv/cafe-imperio'
export DEPLOY_HEALTHCHECK_URL='https://your-server-tailnet-name.your-tailnet.ts.net'
npm run deploy:stable
```

The command performs local validation before opening SSH. It then:

1. Refuses unsafe paths and requires HTTPS health verification.
2. Checks that `current` is either absent or a symlink.
3. Refuses to overwrite an existing release ID.
4. Transfers the compiled artifact to a new versioned directory.
5. Validates the inactive remote directory.
6. Atomically moves a temporary symlink into `current`.
7. Requests `release.json` over the private HTTPS URL.
8. Restores the previous symlink automatically if HTTPS verification fails.

The command prints `Deployment verified` only after the SSH operations and HTTPS response match the expected release ID. A successful local build alone is never treated as a deployment.

## Rollback

List the release directories on the server, choose a known-good ID, and run:

```bash
export DEPLOY_TARGET='ubuntu-user@your-server-tailnet-name'
export DEPLOY_ROOT='/srv/cafe-imperio'
export DEPLOY_HEALTHCHECK_URL='https://your-server-tailnet-name.your-tailnet.ts.net'
RELEASE_ID='v0.8.4-<known-good-commit>' npm run rollback:stable
```

Rollback only changes the `current` symlink. It does not delete releases. The command verifies the selected release over HTTPS and restores the previously active symlink if verification fails.

If a deployment fails before activation, the previous release remains active. An incomplete inactive directory may be left for inspection; remove it manually only after confirming its exact path.

## Versioning and saves

`package.json` is the canonical application version. Vite injects that version and `VITE_COMMIT_SHA` into the visible interface and release metadata. The application version is independent from the save `schemaVersion`, which remains `1`.

The JSON importer continues to accept existing schema-1 saves, including v0.8.2 and v0.8.3 envelopes. Moving from a development URL such as `http://localhost:5173` to the Tailscale HTTPS hostname changes the browser localStorage origin. Slots do not automatically appear at the new origin; export each slot as JSON before moving and import it at the stable URL.

## Troubleshooting

### SSH or rsync fails

Confirm the Tailnet connection, SSH username, authorized key, remote `rsync`, and write permission to `DEPLOY_ROOT/releases`. The deploy script uses `BatchMode=yes` and intentionally does not prompt for credentials.

### The active symlink is rejected

`current` must be a symlink managed by this workflow. Inspect it with `readlink -f /srv/cafe-imperio/current`; do not replace an existing directory or service manually.

### Tailscale Serve conflicts

Run `tailscale serve status` and inspect the existing routes. Do not reset or overwrite an existing Serve configuration. Choose an unused local port or obtain explicit approval for a different route before continuing.

### The browser shows an old release

Check `release.json`, `readlink -f /srv/cafe-imperio/current`, `systemctl status cafe-imperio.service`, and the browser cache. The static server follows the `current` symlink; no Vite development process should be running on the server.

## Validation checklist

- [ ] `npm run typecheck` passes.
- [ ] `npm test` passes.
- [ ] `npm run test:e2e` passes.
- [ ] `npm run build` produces no source maps or Lab markers.
- [ ] `release.json` contains the expected version and commit.
- [ ] Ubuntu service binds only to `127.0.0.1`.
- [ ] Existing systemd and Tailscale configurations were inspected before setup.
- [ ] `current` points to a versioned release directory.
- [ ] Private HTTPS returns the matching `release.json`.
- [ ] JSON save export/import works at the new origin.
- [ ] Rollback to the previous release has been tested before publishing the URL.
