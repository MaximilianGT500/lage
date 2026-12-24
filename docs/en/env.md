# The `.env` explained

The `.env` is a small text file next to `compose.yaml`. It holds what Lage has to know at startup, above all the address you reach it at. There are no further settings, what you choose in the browser is only remembered by your browser.

- [Do I need it at all?](#do-i-need-it-at-all)
- [How to change it](#how-to-change-it)
- [Ready-made examples](#ready-made-examples)
- [All variables](#all-variables)
- [Typical mistakes](#typical-mistakes)
- [The key in the `.env`](#the-key-in-the-env)
- [Without Docker](#without-docker)

## Do I need it at all?

- **You used the installation script:** Then it already exists, filled in at `/opt/lage/.env`. You do not have to do anything.
- **You only open Lage through an SSH tunnel and do not need fuel prices:** Then it also runs without this file.
- **You want fuel prices, your own domain or another port:** Then you need a few lines. Pick the matching [example](#ready-made-examples) below.

## How to change it

With the installation script it is one command. It opens the file, checks it after saving and starts Lage with the new values:

```sh
sudo lage env
```

By hand it takes three steps:

```sh
cp .env.en.example .env
nano .env
docker compose up -d
```

`docker compose restart` is not enough. That command restarts Lage but does not read the `.env` again.

The template [`.env.en.example`](../../.env.en.example) explains every line on the spot, in German it is called [`.env.example`](../../.env.example). Lines starting with `#` are explanations or settings that are switched off.

## Ready-made examples

Copy the matching example into your `.env` and replace the domain. Whatever you leave out stays at its default.

### Your own domain, Lage fetches the certificate

For a server without a web server so far. Ports 80 and 443 have to be free and the domain has to point to the server.

```ini
DOMAIN=lage.example.com
COMPOSE_PROFILES=caddy
PUBLIC_URL=https://lage.example.com
TRUSTED_PROXIES=1
```

For this, [`docker/Caddyfile`](../../docker/Caddyfile) has to be next to `compose.yaml` as well.

### Behind your own web server

You already have Nginx, Caddy, Apache or Traefik and point the domain to `127.0.0.1:8097` there.

```ini
PUBLIC_URL=https://lage.example.com
TRUSTED_PROXIES=1
```

### A public site

These lines are added to one of the two examples above. The sidebar then links to your imprint and the privacy policy says who to contact.

```ini
CONTACT=emi@example.com
IMPRINT_URL=https://example.com/imprint
TANKERKOENIG_KEY=your-key
```

### In a home network, without HTTPS

```ini
LAGE_BIND=0.0.0.0
```

Lage is then reachable for every device that can reach your server. There is no login. This is not for a server on the internet.

## All variables

All of them are optional.

### Address and port

| Variable          | What it does                                                                                                                                        | Default     |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `LAGE_PORT`       | The port on your server. Change it if 8097 is already in use.                                                                                       | `8097`      |
| `LAGE_BIND`       | Who can reach the port. `127.0.0.1` means only the server itself, `0.0.0.0` means everybody.                                                        | `127.0.0.1` |
| `PUBLIC_URL`      | The address you enter in the browser, with `https://`. Lage tells it to the sources so they know who is asking.                                     | empty       |
| `TRUSTED_PROXIES` | How many web servers of your own sit in front of Lage. Only then does Lage see the real address of your visitors and can keep a limit for each one. | `0`         |

`TRUSTED_PROXIES` deserves a closer look. If it says `0` behind a web server, all visitors share one limit, and with many of them at once “Zu viele Anfragen” appears. If it says `1` without a web server in front, anybody can fake an address and bypass the limit. If the site runs through Cloudflare and then through your Nginx, it is `2`.

### HTTPS

| Variable           | What it does                                                                         | Default |
| ------------------ | ------------------------------------------------------------------------------------ | ------- |
| `DOMAIN`           | The domain for the bundled Caddy, without `https://`                                 | empty   |
| `COMPOSE_PROFILES` | `caddy` starts the bundled Caddy alongside. With your own web server it stays empty. | empty   |

### Fuel prices

| Variable              | What it does                                                                                                                                         | Default |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| `TANKERKOENIG_KEY`    | The [key from Tankerkönig](sources.md#unlocking-fuel-prices). Without it only the fuel prices are missing.                                           | empty   |
| `STATION_GAP_SECONDS` | At least this many seconds pass between two requests to Tankerkönig. The free access allows one per minute, only lower the value with a larger plan. | `60`    |

### About you

| Variable      | What it does                                                                                                   | Default |
| ------------- | -------------------------------------------------------------------------------------------------------------- | ------- |
| `CONTACT`     | An e-mail address for questions. It is shown in the privacy policy and sent with every request to the sources. | empty   |
| `IMPRINT_URL` | The address of your imprint. The sidebar and the privacy policy link to it, otherwise the link is left out.    | empty   |

### Operation

| Variable              | What it does                                                                     | Default  |
| --------------------- | -------------------------------------------------------------------------------- | -------- |
| `REQUESTS_PER_MINUTE` | How many requests one visitor may make per minute. An open page needs about ten. | `120`    |
| `LAGE_TAG`            | Which image runs: `latest`, a series like `2.1` or an exact version like `2.1.0` | `latest` |

## Typical mistakes

| What happens                          | What causes it                                                                                                                                        |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nothing changes after saving          | Apply the file with `sudo lage env` or `docker compose up -d`. A `restart` is not enough.                                                             |
| The imprint does not appear           | `IMPRINT_URL` needs the whole address with `https://`.                                                                                                |
| Docker reports `invalid hostPort`     | `LAGE_PORT` holds something other than a number, often there is a space next to the `=`.                                                              |
| The file is not found                 | It is called exactly `.env`, with a dot in front and no ending. The Windows editor likes to add `.txt`. It sits in the same folder as `compose.yaml`. |
| You do not see the file in the folder | Names with a dot in front are hidden. `ls -a` shows them.                                                                                             |

## The key in the `.env`

The key from Tankerkönig is readable in the file. The installation script therefore only lets root in. If you created the file yourself, catch up on that:

```sh
chmod 600 .env
```

Never upload the file to GitHub, in this project the `.gitignore` excludes it. Lage does not send the key to the browser.

## Without Docker

If you start Lage directly with Node.js, `npm start` reads the same file. Instead of `LAGE_PORT`, `LAGE_BIND` and the variables for HTTPS, these apply:

| Variable   | What it does                                                          | Default             |
| ---------- | --------------------------------------------------------------------- | ------------------- |
| `PORT`     | The port of the interface                                             | `8097`              |
| `HOST`     | The address Lage listens on. Behind a web server you use `127.0.0.1`. | `0.0.0.0`           |
| `DATABASE` | The path of the database                                              | `./storage/lage.db` |
| `DEMO`     | `true` shows invented data, like `npm run demo`                       | `false`             |
