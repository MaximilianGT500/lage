# Domain und HTTPS

Lage zeigt nur öffentliche Daten und hat keine Anmeldung. HTTPS brauchst du trotzdem, sobald du es über das Internet öffnest: Nur dann darf der Browser deinen Standort verwenden, und niemand unterwegs liest mit, nach welchem Ort du suchst. Welcher Weg zu dir passt, hängt davon ab, was auf deinem Server schon läuft.

| Deine Lage                               | Der passende Weg                              |
| ---------------------------------------- | --------------------------------------------- |
| Auf dem Server läuft noch kein Webserver | [Mitgeliefertes Caddy](#mitgeliefertes-caddy) |
| Du hast schon einen Webserver            | [Eigener Webserver](#eigener-webserver)       |
| Es soll nur zu Hause laufen              | [Im Heimnetz](#im-heimnetz)                   |
| Du willst nichts nach außen öffnen       | [SSH-Tunnel](#ssh-tunnel)                     |

Für die ersten beiden Wege brauchst du eine Domain wie `lage.example.com` mit einem A- oder AAAA-Eintrag auf deinen Server. Das [Installationsskript](installation.md#mit-dem-installationsskript) erkennt, welcher Weg passt, und richtet ihn ein.

## Mitgeliefertes Caddy

Caddy läuft als zweiter Container mit, holt das Zertifikat und erneuert es. Die Ports 80 und 443 müssen frei sein.

```sh
sudo bash /opt/lage/install.sh --domain lage.example.com
```

Von Hand trägst du das in die [`.env`](env.md) ein und startest mit `docker compose up -d`:

```ini
DOMAIN=lage.example.com
COMPOSE_PROFILES=caddy
PUBLIC_URL=https://lage.example.com
TRUSTED_PROXIES=1
```

## Eigener Webserver

Leite deine Domain auf `http://127.0.0.1:8097` weiter und trag das in die [`.env`](env.md) ein:

```ini
PUBLIC_URL=https://lage.example.com
TRUSTED_PROXIES=1
```

Dein Webserver muss den Hostnamen und die Adresse des Besuchers weitergeben. Neue Werte schickt Lage über eine Verbindung, die offen bleibt, die darf er nicht zwischenspeichern. In diesen Beispielen ist das schon berücksichtigt.

### Caddy

```
lage.example.com {
	reverse_proxy 127.0.0.1:8097
}
```

Laufen auf dem Server mehrere Programme, bekommt jedes einen eigenen Block mit seiner Domain und seinem Port.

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

Du brauchst die Module `ssl`, `proxy` und `proxy_http`.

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

### Traefik, Nginx Proxy Manager und andere in Docker

Läuft dein Webserver selbst in einem Container, erreicht er `127.0.0.1` des Servers nicht. Bring beide in ein gemeinsames Netz. Heißt das Netz deines Webservers `proxy`, legst du neben die `compose.yaml` eine `compose.override.yaml`:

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

Nach `docker compose up -d` leitest du die Domain auf `http://lage:8097` weiter.

## Im Heimnetz

Trag `LAGE_BIND=0.0.0.0` in die [`.env`](env.md) ein. Dann öffnet jedes Gerät in deinem Netz Lage unter der Adresse des Servers, zum Beispiel `http://192.168.178.20:8097`.

Ohne HTTPS gibt der Browser den Standort nicht heraus. Den Ort suchst du dann über die Postleitzahl oder den Namen.

## SSH-Tunnel

Ohne Domain ist Lage nur auf dem Server selbst offen. Von deinem Rechner aus holst du es dir über SSH:

```sh
ssh -L 8097:127.0.0.1:8097 emi@dein-server
```

Solange das Fenster offen ist, erreichst du Lage unter `http://127.0.0.1:8097`. Das geht auch mit dem Terminal von Windows.

## Prüfen, ob es klappt

```sh
curl https://lage.example.com/healthz
```

Kommt `{"ok":true,"ready":true}` zurück, ist die Verbindung in Ordnung. `ready` wird `true`, sobald Lage jede Quelle einmal gefragt hat.

| Was passiert                                                    | Woran es liegt                                                                                                                                                                     |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fehler 502                                                      | Lage läuft nicht oder dein Webserver erreicht es nicht. `sudo lage status` zeigt den Zustand.                                                                                      |
| Der Browser warnt vor dem Zertifikat                            | Die Domain zeigt noch nicht auf den Server, oder Port 80 ist von außen zu.                                                                                                         |
| In der Seitenleiste steht dauerhaft „Verbindet“ oder „Getrennt“ | Der Webserver hält die Live-Verbindung `/data/stream` zurück. Schalte dort das Zwischenspeichern ab, bei Apache mit `flushpackets=on`. Bis dahin fragt die Seite jede Minute nach. |
| „Diese Daten sind nur für die Website da“                       | Der Webserver gibt den Hostnamen nicht weiter. Bei Nginx fehlt `proxy_set_header Host $http_host`. Hilfsweise trägst du `PUBLIC_URL` ein.                                          |
| „Zu viele Anfragen“, obwohl kaum jemand auf der Seite ist       | `TRUSTED_PROXIES` steht auf `0`. Lage hält dann alle Besucher für denselben.                                                                                                       |
