# Installation

Lage läuft als ein einzelner Container auf deinem Server. Du richtest es in etwa fünf Minuten ein, am einfachsten mit dem Skript.

- [Was du brauchst](#was-du-brauchst)
- [Mit dem Installationsskript](#mit-dem-installationsskript)
- [Mit Docker Compose](#mit-docker-compose)
- [Aus dem Quellcode](#aus-dem-quellcode)
- [Ohne Docker](#ohne-docker)
- [Unter Windows und macOS](#unter-windows-und-macos)
- [Nur ansehen](#nur-ansehen)
- [Der erste Start](#der-erste-start)
- [Wenn etwas nicht klappt](#wenn-etwas-nicht-klappt)

## Was du brauchst

| Was             | Wie viel                                                                                                                         |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Server          | Linux mit `amd64` oder `arm64`, auch ein Raspberry Pi mit 64-Bit-System. Er muss Seiten im Internet abrufen dürfen.              |
| Arbeitsspeicher | Etwa 200 MB                                                                                                                      |
| Speicherplatz   | Etwa 300 MB für das Image, dazu eine kleine Datenbank                                                                            |
| Docker          | Compose ab Version 2.24. Fehlt Docker, richtet das Skript es ein.                                                                |
| Schlüssel       | Nur für Spritpreise, [kostenlos bei Tankerkönig](quellen.md#spritpreise-freischalten). Alle anderen Quellen brauchen keinen.     |
| Domain          | Freiwillig. Ohne Domain erreichst du Lage im [Heimnetz](https.md#im-heimnetz) oder über einen [SSH-Tunnel](https.md#ssh-tunnel). |

## Mit dem Installationsskript

```sh
curl -fsSL https://raw.githubusercontent.com/MaximilianGT500/lage/main/install.sh | sudo bash
```

Das Skript geht so vor:

1. Es prüft Architektur, Arbeitsspeicher, Speicherplatz und Docker. Fehlt Docker, fragt es, ob es das offizielle Skript von get.docker.com ausführen soll.
2. Es fragt nach einer Domain. Sind die Ports 80 und 443 frei, startet es Caddy mit und holt das Zertifikat. Mehr dazu unter [Domain und HTTPS](https.md).
3. Es fragt nach dem Schlüssel für Spritpreise. Den kannst du auch später eintragen.
4. Es legt die Dateien in `/opt/lage` ab, lädt das Image, startet Lage und wartet, bis es antwortet.
5. Es zeigt dir die Adresse.

Was es tut, steht in `/var/log/lage-install.log`. Willst du das Skript vorher lesen, lade es herunter und starte es dann:

```sh
curl -fsSLO https://raw.githubusercontent.com/MaximilianGT500/lage/main/install.sh
less install.sh
sudo bash install.sh
```

### Optionen

Ohne Rückfragen geht es mit Optionen:

```sh
curl -fsSL https://raw.githubusercontent.com/MaximilianGT500/lage/main/install.sh | sudo bash -s -- --domain lage.example.com --yes
```

| Option            | Bedeutung                                                                                     |
| ----------------- | --------------------------------------------------------------------------------------------- |
| `--lang KÜRZEL`   | Sprache des Skripts: `de` oder `en`. Ohne Angabe richtet es sich nach deinem System.          |
| `--domain NAME`   | Domain für HTTPS                                                                              |
| `--proxy ART`     | Wer HTTPS übernimmt: `caddy` oder `own` für deinen eigenen Webserver. Sonst wählt das Skript. |
| `--key SCHLÜSSEL` | [Schlüssel für Spritpreise](quellen.md#spritpreise-freischalten)                              |
| `--port ZAHL`     | Port auf dem Server, Standard `8097`                                                          |
| `--bind ADRESSE`  | Adresse, an der der Port lauscht, Standard `127.0.0.1`                                        |
| `--dir ORDNER`    | Installationsordner, Standard `/opt/lage`                                                     |
| `--update`        | Eine bestehende Installation aktualisieren                                                    |
| `--check`         | Nur prüfen, ob der Server passt, ohne etwas zu verändern                                      |
| `--yes`           | Keine Rückfragen                                                                              |

Ein zweiter Aufruf aktualisiert Lage. Mit Optionen ändert er dabei die Einstellungen, zum Beispiel wenn du später eine Domain dazunimmst:

```sh
sudo bash /opt/lage/install.sh --domain lage.example.com
```

### Der Befehl `lage`

Das Skript richtet außerdem den Befehl `lage` ein. Damit siehst du den Zustand und die Quellen, änderst die `.env`, spielst Updates ein und sicherst deine Daten. Alle Befehle stehen unter [Betrieb](betrieb.md#der-befehl-lage).

## Mit Docker Compose

Das Image liegt in der GitHub Container Registry unter `ghcr.io/maximiliangt500/lage`.

```sh
mkdir lage && cd lage
curl -fsSLO https://raw.githubusercontent.com/MaximilianGT500/lage/main/compose.yaml
curl -fsSL -o .env https://raw.githubusercontent.com/MaximilianGT500/lage/main/.env.example
docker compose up -d
```

Lage lauscht zuerst nur auf `127.0.0.1:8097`. Wie du es unter einer Domain erreichbar machst, steht unter [Domain und HTTPS](https.md), alle Einstellungen unter [Die .env erklärt](env.md).

| Tag      | Was du bekommst                             |
| -------- | ------------------------------------------- |
| `latest` | Den neuesten Stand                          |
| `2.2`    | Version 2.2 mit allen Fehlerbehebungen dazu |
| `2.2.0`  | Genau diese Version                         |
| `sha-…`  | Das Image zu einem bestimmten Commit        |

Das Image läuft auf `amd64` und `arm64`. Lage arbeitet ohne Root-Rechte, und das Dateisystem des Containers ist schreibgeschützt. Schreiben kann Lage nur in den Ordner `storage` neben der `compose.yaml`, dort liegt die Datenbank. Er gehört dem Benutzer 1000, andere Benutzer des Servers können ihn nicht lesen. Die Rechte setzt der Container beim Start selbst. Nimmst du Caddy dazu, legt es seine Zertifikate in den Ordner `caddy`. Docker-Volumes gibt es nicht.

Eigene Anpassungen schreibst du in eine `compose.override.yaml` daneben. Docker nimmt sie von selbst dazu, und ein Update lässt sie in Ruhe.

## Aus dem Quellcode

Hast du das Repository geklont oder als ZIP geladen, baut das Skript das Image an Ort und Stelle:

```sh
git clone https://github.com/MaximilianGT500/lage.git
cd lage
sudo bash install.sh
```

Von Hand geht dasselbe so:

```sh
cp .env.example .env
docker compose up -d --build
```

## Ohne Docker

Du brauchst Node.js 22.18 oder neuer.

```sh
git clone https://github.com/MaximilianGT500/lage.git
cd lage
npm ci
npm run build
cp .env.example .env
npm start
```

Die Datenbank liegt dann im Ordner `storage`. Die Variablen `LAGE_PORT` und `LAGE_BIND` gelten nur für Docker, hier nimmst du [`PORT` und `HOST`](env.md#ohne-docker).

Damit Lage nach einem Neustart des Servers wieder läuft, legst du einen Dienst an, zum Beispiel `/etc/systemd/system/lage.service`. Der Ordner muss dem Benutzer gehören, der dort steht:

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

## Unter Windows und macOS

Mit Docker Desktop läuft Lage auch auf deinem Rechner. Das Installationsskript ist nur für Linux, nimm stattdessen [Docker Compose](#mit-docker-compose) oder den Quellcode. In der PowerShell heißt der Befehl zum Herunterladen `curl.exe` statt `curl`.

Verläufe wie die Spritpreise wachsen nur, solange dein Rechner läuft. Für den Alltag gehört Lage auf einen Server.

## Nur ansehen

Die Demo läuft mit erfundenen Daten und ohne Verbindung nach außen:

```sh
docker run --rm -p 8097:8097 ghcr.io/maximiliangt500/lage node server/index.ts --demo
```

Danach öffnest du `http://localhost:8097`. Mit Strg+C ist alles wieder weg.

## Der erste Start

1. Öffne die Adresse, die dir das Skript zeigt. Eine Anmeldung gibt es nicht, wer die Adresse erreicht, sieht die Seite.
2. Lage fragt alle Quellen nacheinander ab, nach etwa einer Minute ist die Übersicht vollständig.
3. Unter **Tanken** und **Wetter** wählst du deinen Ort. Er bleibt nur in deinem Browser gespeichert.
4. Schau auf die Seite **Quellen**. Dort steht, welche geantwortet haben und welche nicht.

Einige Verläufe liefert keine Quelle fertig, Lage sammelt sie selbst: Spritpreise, Gasspeicher und die Erreichbarkeit wichtiger Dienste. Sie beginnen leer und wachsen ab dem ersten Tag.

Ist die Seite öffentlich, trag unter [`CONTACT` und `IMPRINT_URL`](env.md#angaben-zu-dir) ein, wer sie betreibt.

## Wenn etwas nicht klappt

| Was passiert                                                     | Was hilft                                                                                                                                                                     |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Der Browser zeigt „Verbindung abgelehnt“                         | Lage ist nur auf dem Server selbst offen. Öffne es im [Heimnetz](https.md#im-heimnetz), nimm einen [SSH-Tunnel](https.md#ssh-tunnel) oder richte eine [Domain](https.md) ein. |
| Bei den Spritpreisen steht, dass kein Schlüssel eingerichtet ist | Trag `TANKERKOENIG_KEY` ein. Wo du ihn bekommst, steht unter [Quellen](quellen.md#spritpreise-freischalten).                                                                  |
| Einzelne Quellen antworten nicht                                 | `sudo lage sources` zeigt den Grund. Oft ist die Quelle selbst gestört, Lage versucht es weiter. Fehlen fast alle, darf der Container nicht ins Internet.                     |
| Port 8097 ist belegt                                             | Setz `LAGE_PORT` in der [`.env`](env.md) auf einen anderen Port.                                                                                                              |
| Änderungen in der `.env` wirken nicht                            | `restart` liest die Datei nicht neu. Nimm `sudo lage env` oder `docker compose up -d`.                                                                                        |
| Lage startet nicht                                               | Den Grund zeigt `sudo lage logs` oder `docker compose logs lage`.                                                                                                             |
| Du kommst nicht weiter                                           | Eröffne ein [Issue](https://github.com/MaximilianGT500/lage/issues) mit den passenden Zeilen aus dem Protokoll, ohne deinen Schlüssel.                                        |
