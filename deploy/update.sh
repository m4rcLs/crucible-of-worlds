#!/bin/sh
# Builds the version in this folder and puts it online: backup, build, restart, check, clean up.
# Run it after "git pull", as the user the game belongs to.
set -eu
cd "$(dirname "$0")/.."
IMAGE=localhost/crucible-of-worlds
NAME="manual-before-$(git rev-parse --short HEAD 2>/dev/null || date +%Y%m%d%H%M)"

echo "1/4 Backup $NAME"
podman exec crucible node -e "
const D = require('better-sqlite3'), dir = '/data/backups', file = dir + '/' + process.argv[1] + '.sqlite';
require('fs').mkdirSync(dir, { recursive: true });
new D('/data/worlds.sqlite').backup(file).then(() => {
	const copy = new D(file);
	copy.pragma('journal_mode = DELETE');
	if (copy.pragma('quick_check', { simple: true }) !== 'ok') throw new Error('The backup is damaged');
	copy.close();
}).catch((e) => { console.error(e.message); process.exit(1); });
" "$NAME"

echo "2/4 Build and restart"
# The version that runs now stays, so that going back needs no build.
podman tag "$IMAGE:latest" "$IMAGE:previous"
podman-compose -p crucible -f deploy/compose.yaml up -d --build --force-recreate

echo "3/4 Check"
n=0
until podman exec crucible node -e "fetch('http://127.0.0.1:3000/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))" 2>/dev/null; do
	n=$((n + 1))
	if [ "$n" -ge 30 ]; then
		echo "The new version does not answer. See: podman logs crucible" >&2
		echo "Going back is described in docs/operations.md. Nothing was cleaned up." >&2
		exit 1
	fi
	sleep 2
done

echo "4/4 Clean up"
# Only images of this game that have no name any more. Other programs on this server are left alone.
podman image prune -f --filter label=app=crucible-of-worlds >/dev/null
echo "Done: $(git log -1 --format='%h %s' 2>/dev/null || echo updated)"
