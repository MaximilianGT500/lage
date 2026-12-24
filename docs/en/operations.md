# Operations

- [The command `lage`](#the-command-lage)
- [Updating](#updating)
- [Backup and restore](#backup-and-restore)
- [Moving to another server](#moving-to-another-server)
- [What Lage stores and for how long](#what-lage-stores-and-for-how-long)
- [Monitoring](#monitoring)
- [Log](#log)
- [Removing it](#removing-it)

## The command `lage`

The [installation script](installation.md#with-the-installation-script) sets it up. All commands need `sudo`. They speak English if your system does.

| Command                | What it does                                                     |
| ---------------------- | ---------------------------------------------------------------- |
| `lage status`          | Show state, version and address, also whether there is an update |
| `lage sources`         | Show which sources deliver right now and why others do not       |
| `lage logs`            | Follow the log, stop with Ctrl+C                                 |
| `lage start`           | Start Lage                                                       |
| `lage stop`            | Stop Lage                                                        |
| `lage restart`         | Restart Lage                                                     |
| `lage env`             | Open, check and apply the [`.env`](env.md)                       |
| `lage update`          | Back up the data and update to the newest version                |
| `lage backup [folder]` | Back up the data while Lage keeps running                        |
| `lage restore <file>`  | Restore a backup                                                 |
| `lage uninstall`       | Remove Lage, the data stays                                      |

## Updating

```sh
sudo lage update
```

The command first backs up your data to `/opt/lage/backups` and keeps the last three backups. Then it downloads the new image and restarts Lage. Your `.env` stays as it is.

With Docker Compose alone it takes two commands:

```sh
docker compose pull
docker compose up -d
```

If you build the image from source code, get the new files and run `docker compose up -d --build`.

Update from time to time. If a source changes its format, the adjustment comes with the next version. What has changed is in the [changelog](../../CHANGELOG.md), in German.

## Backup and restore

```sh
sudo lage backup
sudo lage restore /opt/lage/backups/lage-2026-12-24-120000.tar.gz
```

The backup contains the database and your `.env`. You only need it for the histories, Lage fetches everything else again.

It also works without the command `lage`:

```sh
docker compose exec -T lage lage backup > lage.tar.gz
```

```sh
docker compose stop lage
docker compose run --rm --no-deps -T lage lage restore < lage.tar.gz
docker compose start lage
```

In that case you copy your `.env` yourself.

To back up every night, for example with `sudo crontab -e`:

```
15 4 * * * /usr/local/bin/lage backup /srv/backups/lage
```

Lage does not delete old backups by itself.

## Moving to another server

1. Back up the data on the old server with `sudo lage backup` and copy the file to the new one.
2. Set up Lage there with the [installation script](installation.md#with-the-installation-script).
3. Restore the backup with `sudo lage restore <file>`.

With the free key from Tankerkönig only one server should ask at a time. So stop the old one.

## What Lage stores and for how long

Everything is in one SQLite file on your server, usually less than 50 MB. Lage sends no usage data to us or anybody else.

| What                                                 | For how long |
| ---------------------------------------------------- | ------------ |
| Average fuel prices                                  | 400 days     |
| Level of the gas storage                             | 800 days     |
| Water levels, for the comparison with the day before | 2 days       |
| Whether important services are reachable             | 2 days       |

Lage keeps all other values in memory only and fetches them again after a restart.

Lage stores nothing about visitors. It remembers the IP address in memory for three minutes at most, to keep the request limit. The place somebody chooses is only kept by their browser.

## Monitoring

Lage answers at `/healthz` without a login, also for tools like Uptime Kuma:

```json
{ "ok": true, "ready": true }
```

`ready` becomes `true` as soon as every source was asked once. Whether they answered is shown by `sudo lage sources`.

There is no public interface for the data. The server only answers `/data` for its own site, other websites and calls with `curl` get error 403. That keeps freeloaders away, but does not stop anybody who imitates the headers of a browser.

## Log

```sh
sudo lage logs
docker compose logs -f lage
```

It says when a source fails and when it is back. Docker keeps 30 MB at most.

## Removing it

```sh
sudo lage uninstall
```

This removes the container and the command. Your data and settings stay until you delete them yourself. The commands for that are shown at the end.
