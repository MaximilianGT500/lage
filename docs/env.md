# Die `.env` erklärt

Die `.env` ist eine kleine Textdatei, die neben der `compose.yaml` liegt. Darin steht, was Lage beim Start wissen muss, vor allem unter welcher Adresse du es erreichst. Weitere Einstellungen gibt es nicht, was du im Browser auswählst, merkt sich nur dein Browser.

- [Brauche ich die überhaupt?](#brauche-ich-die-überhaupt)
- [So änderst du sie](#so-änderst-du-sie)
- [Fertige Beispiele](#fertige-beispiele)
- [Alle Variablen](#alle-variablen)
- [Typische Fehler](#typische-fehler)
- [Der Schlüssel in der `.env`](#der-schlüssel-in-der-env)
- [Ohne Docker](#ohne-docker)

## Brauche ich die überhaupt?

- **Du hast das Installationsskript benutzt:** Dann gibt es sie schon, fertig ausgefüllt unter `/opt/lage/.env`. Du musst nichts tun.
- **Du öffnest Lage nur über einen SSH-Tunnel und brauchst keine Spritpreise:** Dann läuft es auch ohne diese Datei.
- **Du willst Spritpreise, eine eigene Domain oder einen anderen Port:** Dann brauchst du ein paar Zeilen. Such dir unten das passende [Beispiel](#fertige-beispiele) aus.

## So änderst du sie

Mit dem Installationsskript ist es ein Befehl. Er öffnet die Datei, prüft sie nach dem Speichern und startet Lage mit den neuen Werten:

```sh
sudo lage env
```

Von Hand sind es drei Schritte:

```sh
cp .env.example .env
nano .env
docker compose up -d
```

`docker compose restart` reicht nicht. Der Befehl startet Lage neu, liest die `.env` aber nicht noch einmal ein.

Die Vorlage [`.env.example`](../.env.example) erklärt jede Zeile direkt an Ort und Stelle, auf Englisch gibt es sie als [`.env.en.example`](../.env.en.example). Zeilen mit `#` am Anfang sind Erklärungen oder ausgeschaltete Einstellungen.

## Fertige Beispiele

Kopier das passende Beispiel in deine `.env` und tausch die Domain aus. Was du nicht angibst, bleibt auf dem Standard.

### Eigene Domain, Lage holt das Zertifikat

Für einen Server, auf dem noch kein Webserver läuft. Die Ports 80 und 443 müssen frei und die Domain auf den Server gerichtet sein.

```ini
DOMAIN=lage.example.com
COMPOSE_PROFILES=caddy
PUBLIC_URL=https://lage.example.com
TRUSTED_PROXIES=1
```

Neben der `compose.yaml` muss dafür auch [`docker/Caddyfile`](../docker/Caddyfile) liegen.

### Hinter deinem eigenen Webserver

Du hast schon Nginx, Caddy, Apache oder Traefik und leitest die Domain dort auf `127.0.0.1:8097` weiter.

```ini
PUBLIC_URL=https://lage.example.com
TRUSTED_PROXIES=1
```

### Eine öffentliche Seite

Zu einem der beiden Beispiele oben kommen diese Zeilen dazu. Dann steht in der Seitenleiste ein Link zu deinem Impressum und in der Datenschutzerklärung, an wen man sich wendet.

```ini
CONTACT=emi@example.com
IMPRINT_URL=https://example.com/impressum
TANKERKOENIG_KEY=dein-schluessel
```

### Im Heimnetz, ohne HTTPS

```ini
LAGE_BIND=0.0.0.0
```

Lage ist dann für jedes Gerät erreichbar, das deinen Server erreicht. Eine Anmeldung gibt es nicht. Für einen Server im Internet ist das nichts.

## Alle Variablen

Alle sind freiwillig.

### Adresse und Port

| Variable          | Was sie bewirkt                                                                                                                                        | Standard    |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| `LAGE_PORT`       | Der Port auf deinem Server. Ändere ihn, wenn 8097 schon belegt ist.                                                                                    | `8097`      |
| `LAGE_BIND`       | Wer den Port erreicht. `127.0.0.1` heißt nur der Server selbst, `0.0.0.0` heißt alle.                                                                  | `127.0.0.1` |
| `PUBLIC_URL`      | Die Adresse, die du im Browser eingibst, mit `https://`. Lage nennt sie den Quellen, damit sie wissen, wer fragt.                                      | leer        |
| `TRUSTED_PROXIES` | Wie viele eigene Webserver vor Lage stehen. Nur dann sieht Lage die echte Adresse deiner Besucher und kann das Zugriffslimit für jeden einzeln führen. | `0`         |

Bei `TRUSTED_PROXIES` lohnt sich ein genauer Blick. Steht hinter einem Webserver `0`, teilen sich alle Besucher ein Limit, und bei vielen auf einmal erscheint „Zu viele Anfragen“. Steht ohne Webserver davor `1`, kann jeder eine beliebige Adresse vortäuschen und das Limit umgehen. Läuft die Seite über Cloudflare und dahinter über dein Nginx, sind es `2`.

### HTTPS

| Variable           | Was sie bewirkt                                                                          | Standard |
| ------------------ | ---------------------------------------------------------------------------------------- | -------- |
| `DOMAIN`           | Die Domain für das mitgelieferte Caddy, ohne `https://`                                  | leer     |
| `COMPOSE_PROFILES` | `caddy` startet das mitgelieferte Caddy mit. Bei einem eigenen Webserver bleibt es leer. | leer     |

### Spritpreise

| Variable              | Was sie bewirkt                                                                                                                                                   | Standard |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `TANKERKOENIG_KEY`    | Der [Schlüssel von Tankerkönig](quellen.md#spritpreise-freischalten). Ohne ihn fehlen nur die Spritpreise.                                                        | leer     |
| `STATION_GAP_SECONDS` | So viele Sekunden liegen mindestens zwischen zwei Abfragen bei Tankerkönig. Der freie Zugang erlaubt eine pro Minute, senk den Wert nur mit einem größeren Tarif. | `60`     |

### Angaben zu dir

| Variable      | Was sie bewirkt                                                                                                  | Standard |
| ------------- | ---------------------------------------------------------------------------------------------------------------- | -------- |
| `CONTACT`     | Eine E-Mail-Adresse für Rückfragen. Sie steht in der Datenschutzerklärung und in jeder Anfrage an die Quellen.   | leer     |
| `IMPRINT_URL` | Die Adresse deines Impressums. Die Seitenleiste und die Datenschutzerklärung verlinken es, sonst fehlt der Link. | leer     |

### Betrieb

| Variable              | Was sie bewirkt                                                                               | Standard |
| --------------------- | --------------------------------------------------------------------------------------------- | -------- |
| `REQUESTS_PER_MINUTE` | Wie viele Anfragen ein Besucher pro Minute stellen darf. Eine offene Seite braucht etwa zehn. | `120`    |
| `LAGE_TAG`            | Welches Image läuft: `latest`, eine Reihe wie `2.1` oder eine genaue Version wie `2.1.0`      | `latest` |

## Typische Fehler

| Was passiert                          | Woran es liegt                                                                                                                                               |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Nach dem Speichern ändert sich nichts | Übernimm die Datei mit `sudo lage env` oder `docker compose up -d`. Ein `restart` reicht nicht.                                                              |
| Das Impressum erscheint nicht         | `IMPRINT_URL` braucht die ganze Adresse mit `https://`.                                                                                                      |
| Docker meldet `invalid hostPort`      | Bei `LAGE_PORT` steht etwas anderes als eine Zahl, oft ein Leerzeichen neben dem `=`.                                                                        |
| Die Datei wird nicht gefunden         | Sie heißt genau `.env`, mit Punkt am Anfang und ohne Endung. Der Editor von Windows hängt gern `.txt` an. Sie liegt im selben Ordner wie die `compose.yaml`. |
| Du findest die Datei nicht im Ordner  | Namen mit Punkt am Anfang sind versteckt. `ls -a` zeigt sie.                                                                                                 |

## Der Schlüssel in der `.env`

Der Schlüssel von Tankerkönig steht lesbar in der Datei. Das Installationsskript lässt deshalb nur root hinein. Hast du sie selbst angelegt, hol das nach:

```sh
chmod 600 .env
```

Lad die Datei nie auf GitHub hoch, in diesem Projekt schließt die `.gitignore` sie aus. An den Browser schickt Lage den Schlüssel nicht.

## Ohne Docker

Startest du Lage direkt mit Node.js, liest `npm start` dieselbe Datei. Statt `LAGE_PORT`, `LAGE_BIND` und der Variablen für HTTPS gelten dann diese:

| Variable   | Was sie bewirkt                                                                  | Standard            |
| ---------- | -------------------------------------------------------------------------------- | ------------------- |
| `PORT`     | Der Port der Oberfläche                                                          | `8097`              |
| `HOST`     | Die Adresse, auf der Lage lauscht. Hinter einem Webserver nimmst du `127.0.0.1`. | `0.0.0.0`           |
| `DATABASE` | Der Pfad der Datenbank                                                           | `./storage/lage.db` |
| `DEMO`     | `true` zeigt erfundene Daten, wie `npm run demo`                                 | `false`             |
