# Operations

One container behind nginx. All data is in one volume: the database, the pictures, a key file and the nightly backups.

**Only ever run one instance.** Every world is processed in the memory of that instance.

## Installation

Needs git, nginx, a certificate for the domain, and podman with podman-compose. On Debian:

```bash
sudo apt install git podman podman-compose uidmap slirp4netns
```

Run the game as a normal user without administrator rights, best one made only for it. All `podman` commands below belong to
that user.

1. Get the source code onto the server and fill in the settings:

   ```bash
   cp deploy/.env.example deploy/.env
   ```

   `ORIGIN` must be exactly the public address. With a wrong value, every action in the game is refused.
   `OPERATOR_NAME`, `OPERATOR_ADDRESS` (lines separated by `|`) and `OPERATOR_EMAIL` appear in the imprint and the
   privacy notice. Read both pages and adapt them to your situation before opening the site.

   In Germany the name must be the full real name. The address may be a c/o address, for example
   `c/o Example Office|Example Street 1|12345 Example Town`, but only if someone there is authorised in writing to accept
   legal documents for you (*Zustellungsbevollmächtigung*). A P.O. box is not enough. Use an email address made for the
   game, and read it. The imprint refers to § 18 (1) MStV, which fits a free hobby site. With advertising, donations or
   sales, § 5 DDG applies: change `imprint_law` in `messages/` and add a second way to contact you besides email.
   This is not legal advice.

2. Build and start:

   ```bash
   podman-compose -p crucible -f deploy/compose.yaml up -d --build --force-recreate
   ```

   `--force-recreate` is needed every time, also after a change in `deploy/.env`: without it, older versions of podman-compose
   keep the old container and report no error.

3. Get a certificate, for example with certbot:

   ```bash
   sudo certbot certonly --nginx -d worlds.m4rcls.de --deploy-hook "systemctl reload nginx"
   ```

   Copy `deploy/nginx.conf` to your nginx sites, remove the `#` before the certificate lines, then:

   ```bash
   sudo nginx -t && sudo systemctl reload nginx
   ```

4. Check. The answer is `{"ok":true}`:

   ```bash
   curl https://worlds.m4rcls.de/health
   ```

### Start after a reboot

Containers of a normal user only start by themselves if the user's services run without a login:

```bash
sudo loginctl enable-linger "$USER"
```

```bash
systemctl --user enable podman-restart.service
```

`podman-restart` only covers containers with the restart policy `always`. That is what `deploy/compose.yaml` sets.

## Update

```bash
git pull
```

```bash
deploy/update.sh
```

The script makes a backup named after the new version, builds, restarts and waits until the game answers. Then it removes the
images that the build left behind, up to 1 GB. It only touches images of this game, and keeps the version before under the name
`previous`. If the game does not answer, it stops and cleans up nothing.

Changes to the database run by themselves at the start. Open browsers reconnect after a few seconds, nobody loses anything.

### Going back

An older version cannot read a newer database. If the update changed the database (a new file in `drizzle/`), first
[restore](#restore) the backup the script made, up to step 2. Then:

```bash
podman tag localhost/crucible-of-worlds:previous localhost/crucible-of-worlds:latest
```

```bash
podman-compose -p crucible -f deploy/compose.yaml up -d --force-recreate
```

## Backup

Every night after 3:00 (UTC) the app writes a consistent, compressed copy to `/data/backups` and keeps the last 14.
Backups made by hand, whose names start with `manual`, are compressed the next night and deleted after 14 days as well, as the
privacy notice says. Do the same with copies on other machines.

Backups do not contain the pictures. These are in `/data/pictures`, each only once. A picture that no world uses any more stays
there for 14 days, so that every backup still finds its pictures.

**Copy `/data/backups`, `/data/pictures` and `/data/secret.key` to another machine.** Everything above is on one disk and is lost
with it. Without the key, the Discord addresses in the database are unreadable; everything else works.

Backup right now:

```bash
podman exec crucible node -e "require('fs').mkdirSync('/data/backups',{recursive:true});new (require('better-sqlite3'))('/data/worlds.sqlite').backup('/data/backups/manual.sqlite').then(()=>console.log('done'))"
```

Copy to the current folder:

```bash
podman cp crucible:/data/backups ./worlds-backups
```

```bash
podman cp crucible:/data/pictures ./worlds-pictures
```

## Restore

1. Stop the app:

   ```bash
   podman-compose -p crucible -f deploy/compose.yaml stop
   ```

2. Put the backup in place. The two extra files of the old database must go, otherwise it would mix with the backup:

   ```bash
   podman run --rm -v crucible_worlds:/data localhost/crucible-of-worlds:latest sh -c "cd /data && mkdir -p old && mv worlds.sqlite* old/ && gunzip -c backups/worlds-2027-01-31.sqlite.gz > worlds.sqlite"
   ```

   A backup made by hand on the same day is not compressed yet. For that one, use `cp` instead of `gunzip -c` and `>`.
   If the pictures are lost as well, copy them back to `/data/pictures`.

3. Start again and look at a world. Then delete `/data/old`.

   ```bash
   podman-compose -p crucible -f deploy/compose.yaml start
   ```

## Looking after it

- **Log:** `podman logs crucible`. It contains errors, reports and backups, but no names, texts or links to seats.
  If the command fails for a user without a login, write the log to files: put `log_driver = "k8s-file"` and
  `log_size_max = 10485760` under `[containers]` in `~/.config/containers/containers.conf` and create the container again.
- **Reports:** players can report a world. The log shows a line with `"msg":"report"`. Read them:

  ```bash
  podman exec crucible node -e "console.table(new (require('better-sqlite3'))('/data/worlds.sqlite',{readonly:true}).prepare('select id,lobby,reason,datetime(at/1000,\'unixepoch\') at from report order by id desc limit 20').all())"
  ```

  The world is at `/l/<lobby>`. To delete it, stop the app, then:

  ```bash
  podman run --rm -v crucible_worlds:/data localhost/crucible-of-worlds:latest node -e "const d=new (require('better-sqlite3'))('/data/worlds.sqlite');d.pragma('foreign_keys=ON');console.log(d.prepare('delete from lobby where id=?').run('LOBBY'))"
  ```

  Deleted like this, a world does not leave its sums to the [public statistics](planning/06-architecture.md#public-statistics).

- **Pictures:** a report about a picture starts with `[picture avatar:v3]`. To look at it, write it to a file (put in the world from the
  report and the key of the picture):

  ```bash
  podman exec crucible node -e "const [w,k]=process.argv.slice(1);const p=new (require('better-sqlite3'))('/data/worlds.sqlite',{readonly:true}).prepare('select hash from picture where lobby=? and key=?').get(w,k);require('fs').copyFileSync('/data/pictures/'+p.hash,'/tmp/reported')" WORLD avatar:v3
  ```

  ```bash
  podman cp crucible:/tmp/reported ./reported
  ```

  To remove it for good, also for every backup:

  ```bash
  podman exec crucible node -e "const [w,k]=process.argv.slice(1);const d=new (require('better-sqlite3'))('/data/worlds.sqlite');const p=d.prepare('select hash from picture where lobby=? and key=?').get(w,k);require('fs').rmSync('/data/pictures/'+p.hash,{force:true});console.log(d.prepare('delete from picture where hash=?').run(p.hash).changes,'removed')" WORLD avatar:v3
  ```

  This also removes it from other worlds that use the same file. Open pages may show it until they are loaded again. `PICTURES=off` in `deploy/.env` hides all
  pictures of the whole site and refuses new ones.
- **Disk:** a line with `"msg":"disk nearly full"` in the log means that less than `MIN_FREE_MB` is free. New pictures are then refused, and
  everything else goes on. How much a world needs: [Storage](planning/06-architecture.md#storage).
- **Deletion:** worlds that never started go after 30 days, others after 12 months without activity, with 30 days' notice.
- **Web server log:** nginx normally records IP addresses. Keep that log short (a week is common) and make sure the privacy
  notice matches.

## Settings

| Variable | Meaning |
|---|---|
| `ORIGIN` | Public address, for example `https://worlds.m4rcls.de` |
| `ADDRESS_HEADER`, `XFF_DEPTH` | Where the visitor's address comes from. Without them, all visitors share one limit |
| `OPERATOR_NAME`, `OPERATOR_ADDRESS`, `OPERATOR_EMAIL` | Imprint and privacy notice |
| `HOSTING_PROVIDER` | The company the server is rented from, named in the privacy notice |
| `PICTURES` | `off` hides all uploaded pictures and refuses new ones |
| `MIN_FREE_MB` | Megabytes that must stay free on the disk before new pictures are refused, 2000 if not set |
| `SOURCE_URL` | Link to the source code on the credits page |
| `DATA_DIR` | Data folder, `/data` in the container |
| `NPC_PACE` | Milliseconds between two deeds of an NPC god while somebody watches, 2600 if not set |
