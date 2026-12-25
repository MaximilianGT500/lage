# Installation

Lage runs as a single container on your server. You set it up in about five minutes, most easily with the script. The interface is in German, as are the official warnings it shows.

- [What you need](#what-you-need)
- [With the installation script](#with-the-installation-script)
- [With Docker Compose](#with-docker-compose)
- [From source code](#from-source-code)
- [Without Docker](#without-docker)
- [On Windows and macOS](#on-windows-and-macos)
- [Just looking](#just-looking)
- [The first start](#the-first-start)
- [If something does not work](#if-something-does-not-work)

## What you need

| What       | How much                                                                                                                                      |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Server     | Linux with `amd64` or `arm64`, also a Raspberry Pi with a 64-bit system. It has to be allowed to fetch pages on the internet.                 |
| Memory     | About 200 MB                                                                                                                                  |
| Disk space | About 300 MB for the image, plus a small database                                                                                             |
| Docker     | Compose from version 2.24. If Docker is missing, the script sets it up.                                                                       |
| Key        | Only for fuel prices, [free from Tankerkönig](sources.md#unlocking-fuel-prices). No other source needs one.                                   |
| Domain     | Optional. Without a domain you reach Lage in your [home network](https.md#in-a-home-network) or through an [SSH tunnel](https.md#ssh-tunnel). |

## With the installation script

```sh
curl -fsSL https://raw.githubusercontent.com/MaximilianGT500/lage/main/install.sh | sudo bash
```

This is what the script does:

1. It checks architecture, memory, disk space and Docker. If Docker is missing, it asks whether it should run the official script from get.docker.com.
2. It asks for a domain. If ports 80 and 443 are free, it starts Caddy alongside and fetches the certificate. More about this in [Domain and HTTPS](https.md).
3. It asks for the key for fuel prices. You can also add it later.
4. It puts the files into `/opt/lage`, downloads the image, starts Lage and waits until it answers.
5. It shows you the address.

What it does is recorded in `/var/log/lage-install.log`. If you want to read the script first, download it and then start it:

```sh
curl -fsSLO https://raw.githubusercontent.com/MaximilianGT500/lage/main/install.sh
less install.sh
sudo bash install.sh
```

### Options

With options it runs without questions:

```sh
curl -fsSL https://raw.githubusercontent.com/MaximilianGT500/lage/main/install.sh | sudo bash -s -- --lang en --domain lage.example.com --yes
```

| Option           | Meaning                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------- |
| `--lang CODE`    | Language of the script: `de` or `en`. Without it the script follows your system.                  |
| `--domain NAME`  | Domain for HTTPS                                                                                  |
| `--proxy KIND`   | Who takes care of HTTPS: `caddy`, or `own` for your own web server. Otherwise the script decides. |
| `--key KEY`      | [Key for fuel prices](sources.md#unlocking-fuel-prices)                                           |
| `--port NUMBER`  | Port on the server, default `8097`                                                                |
| `--bind ADDRESS` | Address the port listens on, default `127.0.0.1`                                                  |
| `--dir FOLDER`   | Installation folder, default `/opt/lage`                                                          |
| `--update`       | Update an existing installation                                                                   |
| `--check`        | Only check whether the server is suitable, without changing anything                              |
| `--yes`          | Ask nothing                                                                                       |

Running it a second time updates Lage. With options it changes the settings along the way, for example if you add a domain later:

```sh
sudo bash /opt/lage/install.sh --domain lage.example.com
```

### The command `lage`

The script also sets up the command `lage`. With it you see the state and the sources, change the `.env`, install updates and back up your data. All commands are listed under [Operations](operations.md#the-command-lage).

## With Docker Compose

The image is in the GitHub Container Registry at `ghcr.io/maximiliangt500/lage`.

```sh
mkdir lage && cd lage
curl -fsSLO https://raw.githubusercontent.com/MaximilianGT500/lage/main/compose.yaml
curl -fsSL -o .env https://raw.githubusercontent.com/MaximilianGT500/lage/main/.env.en.example
docker compose up -d
```

At first Lage only listens on `127.0.0.1:8097`. How to make it reachable under a domain is described in [Domain and HTTPS](https.md), all settings in [The .env explained](env.md).

| Tag      | What you get                       |
| -------- | ---------------------------------- |
| `latest` | The newest state                   |
| `2.2`    | Version 2.2 with all its bug fixes |
| `2.2.0`  | Exactly this version               |
| `sha-…`  | The image of a specific commit     |

The image runs on `amd64` and `arm64`. Lage works without root privileges, and the file system of the container is read-only. Lage can only write to the folder `storage` next to the `compose.yaml`, which holds the database. It belongs to user 1000, other users of the server cannot read it. The container sets the permissions itself when it starts. If you add Caddy, it puts its certificates into the folder `caddy`. There are no Docker volumes.

Your own changes go into a `compose.override.yaml` next to it. Docker picks it up by itself, and an update leaves it alone.

## From source code

If you cloned the repository or downloaded it as a ZIP, the script builds the image right there:

```sh
git clone https://github.com/MaximilianGT500/lage.git
cd lage
sudo bash install.sh
```

By hand the same works like this:

```sh
cp .env.en.example .env
docker compose up -d --build
```

## Without Docker

You need Node.js 22.18 or newer.

```sh
git clone https://github.com/MaximilianGT500/lage.git
cd lage
npm ci
npm run build
cp .env.en.example .env
npm start
```

The database is then in the folder `storage`. The variables `LAGE_PORT` and `LAGE_BIND` only apply to Docker, here you use [`PORT` and `HOST`](env.md#without-docker).

To have Lage running again after a restart of the server, create a service, for example `/etc/systemd/system/lage.service`. The folder has to belong to the user named there:

```ini
[Unit]
Description=Lage
After=network-online.target
Wants=network-online.target

[Service]
User=lage
WorkingDirectory=/opt/lage
ExecStart=/usr/bin/node --env-file-if-exists=.env server/index.ts
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

```sh
sudo systemctl enable --now lage
```

## On Windows and macOS

With Docker Desktop, Lage also runs on your computer. The installation script is for Linux only, use [Docker Compose](#with-docker-compose) or the source code instead. In PowerShell the download command is `curl.exe` instead of `curl`.

Histories such as fuel prices only grow while your computer is running. For everyday use, Lage belongs on a server.

## Just looking

The demo runs with invented data and without a connection to the outside:

```sh
docker run --rm -p 8097:8097 ghcr.io/maximiliangt500/lage node server/index.ts --demo
```

Then open `http://localhost:8097`. Ctrl+C removes everything again.

## The first start

1. Open the address the script shows you. There is no login, whoever reaches the address sees the site.
2. Lage asks all sources one after another, after about a minute the overview is complete.
3. Under **Tanken** and **Wetter** you choose your place. It is only stored in your browser.
4. Have a look at the page **Quellen**. It shows which sources answered and which did not.

No source delivers some of the histories ready-made, Lage collects them itself: fuel prices, gas storage and whether important services are reachable. They start empty and grow from the first day.

If the site is public, enter who runs it under [`CONTACT` and `IMPRINT_URL`](env.md#about-you).

## If something does not work

| What happens                          | What helps                                                                                                                                                                      |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The browser says “connection refused” | Lage is only open on the server itself. Open it in your [home network](https.md#in-a-home-network), use an [SSH tunnel](https.md#ssh-tunnel) or set up a [domain](https.md).    |
| Fuel prices say that no key is set up | Enter `TANKERKOENIG_KEY`. Where to get it is described under [Sources](sources.md#unlocking-fuel-prices).                                                                       |
| Some sources do not answer            | `sudo lage sources` shows the reason. Often the source itself has a problem, Lage keeps trying. If almost all are missing, the container is not allowed to access the internet. |
| Port 8097 is in use                   | Set `LAGE_PORT` in the [`.env`](env.md) to another port.                                                                                                                        |
| Changes in the `.env` have no effect  | `restart` does not read the file again. Use `sudo lage env` or `docker compose up -d`.                                                                                          |
| Lage does not start                   | `sudo lage logs` or `docker compose logs lage` shows the reason.                                                                                                                |
| You get stuck                         | Open an [issue](https://github.com/MaximilianGT500/lage/issues) with the matching lines from the log, without your key.                                                         |
