# Domain and HTTPS

Lage only shows public data and has no login. You still need HTTPS as soon as you open it over the internet: only then may the browser use your location, and nobody along the way sees which place you search for. Which way suits you depends on what already runs on your server.

| Your situation                           | The matching way                            |
| ---------------------------------------- | ------------------------------------------- |
| There is no web server on the server yet | [Bundled Caddy](#bundled-caddy)             |
| You already have a web server            | [Your own web server](#your-own-web-server) |
| It should only run at home               | [In a home network](#in-a-home-network)     |
| You do not want to open anything         | [SSH tunnel](#ssh-tunnel)                   |

For the first two ways you need a domain like `lage.example.com` with an A or AAAA record pointing to your server. The [installation script](installation.md#with-the-installation-script) recognises which way fits and sets it up.

## Bundled Caddy

Caddy runs alongside as a second container, fetches the certificate and renews it. Ports 80 and 443 have to be free.

```sh
sudo bash /opt/lage/install.sh --domain lage.example.com
```

By hand, enter this into the [`.env`](env.md) and start with `docker compose up -d`:

```ini
DOMAIN=lage.example.com
COMPOSE_PROFILES=caddy
PUBLIC_URL=https://lage.example.com
TRUSTED_PROXIES=1
```

## Your own web server

Point your domain to `http://127.0.0.1:8097` and enter this into the [`.env`](env.md):

```ini
PUBLIC_URL=https://lage.example.com
TRUSTED_PROXIES=1
```

Your web server has to pass on the host name and the address of the visitor. Lage sends new values over a connection that stays open, and the web server must not buffer it. These examples already take care of that.

### Caddy

```
lage.example.com {
	reverse_proxy 127.0.0.1:8097
}
```

If several programs run on the server, each one gets its own block with its domain and its port.

### Nginx

```nginx
server {
  listen 443 ssl;
  listen [::]:443 ssl;
  server_name lage.example.com;

  ssl_certificate /etc/letsencrypt/live/lage.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/lage.example.com/privkey.pem;

  location / {
    proxy_pass http://127.0.0.1:8097;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

### Apache

You need the modules `ssl`, `proxy` and `proxy_http`.

```apache
<VirtualHost *:443>
  ServerName lage.example.com

  SSLEngine on
  SSLCertificateFile /etc/letsencrypt/live/lage.example.com/fullchain.pem
  SSLCertificateKeyFile /etc/letsencrypt/live/lage.example.com/privkey.pem

  ProxyPreserveHost On
  ProxyPass / http://127.0.0.1:8097/ flushpackets=on
  ProxyPassReverse / http://127.0.0.1:8097/
</VirtualHost>
```

### Traefik, Nginx Proxy Manager and others in Docker

If your web server runs in a container itself, it cannot reach `127.0.0.1` of the server. Put both into a shared network. If the network of your web server is called `proxy`, create a `compose.override.yaml` next to `compose.yaml`:

```yaml
services:
  lage:
    networks:
      - default
      - proxy

networks:
  proxy:
    external: true
```

After `docker compose up -d` you point the domain to `http://lage:8097`.

## In a home network

Enter `LAGE_BIND=0.0.0.0` into the [`.env`](env.md). Every device in your network then opens Lage at the address of the server, for example `http://192.168.178.20:8097`.

Without HTTPS the browser does not hand out your location. You then look up the place by its postcode or name.

## SSH tunnel

Without a domain, Lage is only open on the server itself. From your computer you get to it through SSH:

```sh
ssh -L 8097:127.0.0.1:8097 emi@your-server
```

As long as the window is open, you reach Lage at `http://127.0.0.1:8097`. This also works with the Windows terminal.

## Checking whether it works

```sh
curl https://lage.example.com/healthz
```

If `{"ok":true,"ready":true}` comes back, the connection is fine. `ready` becomes `true` as soon as Lage has asked every source once.

| What happens                                               | What causes it                                                                                                                                                                |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Error 502                                                  | Lage is not running or your web server cannot reach it. `sudo lage status` shows the state.                                                                                   |
| The browser warns about the certificate                    | The domain does not point to the server yet, or port 80 is closed from the outside.                                                                                           |
| The sidebar keeps saying “Verbindet” or “Getrennt”         | The web server holds back the live connection `/data/stream`. Switch off buffering there, with Apache through `flushpackets=on`. Until then the page asks again every minute. |
| “Diese Daten sind nur für die Website da”                  | The web server does not pass on the host name. With Nginx `proxy_set_header Host $http_host` is missing. Alternatively enter `PUBLIC_URL`.                                    |
| “Zu viele Anfragen” although hardly anybody is on the site | `TRUSTED_PROXIES` is `0`. Lage then takes all visitors for the same one.                                                                                                      |
