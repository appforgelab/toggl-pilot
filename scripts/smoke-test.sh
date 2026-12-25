#!/usr/bin/env bash
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
# Keep paths absolute across directory changes, even with a checkout-relative TMPDIR.
tmp=$(mktemp -d "${RUNNER_TEMP:-/tmp}/tgp-smoke.XXXXXXXX")
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/build" "$tmp/install" "$tmp/home"

# Build the tracked working files without cleaning the developer's dist directory.
git ls-files -z | tar -cf - --null -T - | tar -xf - -C "$tmp/build"
ln -s "$PWD/node_modules" "$tmp/build/node_modules"

export TMPDIR="$tmp" HOME="$tmp/home" npm_config_cache="$tmp/cache"
export npm_config_offline=true npm_config_update_notifier=false
unset TOGGL_API_TOKEN TOGGL_WORKSPACE_ID npm_package_version NODE_PATH
version=$(node -p "require('./package.json').version")

cd "$tmp/build"
npm run build
npm pack --ignore-scripts --pack-destination "$tmp"

# Run the installed executable outside both the checkout and the build tree.
cd "$tmp/install"
npm install --prefix "$PWD" --ignore-scripts --no-audit --no-fund --no-save "$tmp/"*.tgz
tgp=./node_modules/.bin/tgp
"$tgp" --help | grep -Fx 'Usage: tgp <command> [options]'
"$tgp" track --help | grep -F 'Usage: tgp track '

actual=$("$tgp" version)
if [[ "$actual" != "tgp v$version" ]]; then
  echo "Expected tgp v$version, got: $actual" >&2
  exit 1
fi

if "$tgp" invalid-command 2>"$tmp/error"; then
  echo 'Expected an invalid command to fail' >&2
  exit 1
fi
grep -Fx 'Unknown command: invalid-command' "$tmp/error"
echo "Smoke test passed for $actual"
