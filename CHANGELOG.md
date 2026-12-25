# Changelog

Alle wichtigen Änderungen an Lage stehen in dieser Datei. Die Versionsnummern folgen [Semantic Versioning](https://semver.org/lang/de/).

## 2.2.0 (2026-12-25)

Deine Daten liegen jetzt in normalen Ordnern neben der `compose.yaml` statt in Docker-Volumes.

### Geändert

- **Ordner statt Volumes**: Die Datenbank in `storage`, die Zertifikate von Caddy in `caddy`. Mit dem Installationsskript findest du alles unter `/opt/lage`. Der Container setzt beim Start die Rechte: Lesen kann den Ordner `storage` nur root und der Benutzer 1000

### Update

Mit dem Installationsskript genügt `sudo lage update`, deine Daten ziehen dabei um. Die alten Volumes bleiben liegen, bis du sie löschst.

Mit Docker Compose allein nimmst du sie über eine Sicherung mit:

```sh
docker compose exec -T lage lage backup >lage.tar.gz
docker compose down
curl -fsSLO https://raw.githubusercontent.com/MaximilianGT500/lage/main/compose.yaml
docker compose pull
docker compose run --rm --no-deps -T lage lage restore <lage.tar.gz
docker compose up -d
```

## 2.1.0 (2026-12-24)

Lage lässt sich jetzt mit einem Befehl installieren und kommt als fertiges Image aus der GitHub Container Registry. Dazu gibt es Anleitungen auf Deutsch und Englisch und eine Demo, die ganz im Browser läuft.

### Neu

- **Installationsskript**: Es prüft den Server, richtet Docker ein, falls es fehlt, startet Lage und zeigt dir die Adresse. Mit einer Domain kümmert es sich auch um HTTPS. [So geht es](docs/installation.md#mit-dem-installationsskript)
- **Befehl `lage`** auf dem Server: Zustand und Quellen ansehen, `.env` ändern, aktualisieren, sichern und wiederherstellen. [Alle Befehle](docs/betrieb.md#der-befehl-lage)
- **Fertiges Docker-Image** unter `ghcr.io/maximiliangt500/lage` für `amd64` und `arm64`
- **Demo im Browser**: Alle Seiten mit erfundenen Daten ausprobieren, ohne etwas zu installieren
- **Angaben zu dir**: Mit `IMPRINT_URL` und `CONTACT` steht auf deiner Seite dein Impressum und deine Adresse
- **Anleitungen** zu Installation, `.env`, HTTPS, Quellen und Betrieb, dazu zwei Vorlagen für die `.env`, die jede Zeile erklären

### Verbessert

- Der Container läuft ohne Root-Rechte und mit schreibgeschütztem Dateisystem
- Ohne `PUBLIC_URL` und `CONTACT` nennt sich Lage bei den Quellen mit der Adresse des Projekts statt mit der des Studios
- Die erfundenen Spritpreise der Demo ändern sich mehrmals am Tag, so wie es ab Januar 2027 wieder erlaubt ist

### Geändert

- **Port**: Lage nimmt jetzt 8097 statt 3000, damit es neben Solva und Relais läuft
- **Datenbank**: Im Container liegt sie unter `/storage` statt unter `/app/storage`
- **Demo auf dem eigenen Rechner**: `npm run demo` startet den gebauten Server. Mit Neuladen bei jeder Änderung geht es über `npm run dev -- --demo`

### Update

Läuft 2.0.0 schon mit Docker, nimmst du die Verläufe so mit. Im alten Ordner:

```sh
docker compose stop
docker compose cp lage:/app/storage/lage.db lage.db
tar -czf lage.tar.gz lage.db
docker compose down
```

Danach richtest du 2.1.0 ein und spielst die Datei ein:

```sh
sudo lage restore lage.tar.gz
```

In deinem Webserver änderst du den Port auf 8097.

## 2.0.0 (2026-12-24)

Lage ist jetzt eine reine Website. Dafür zeigt sie deutlich mehr als vorher.

### Neu

- **Online-Dienste**: Die Statusseiten von neun Anbietern, zum Beispiel Cloudflare, GitHub und Discord
- **Baustellen** auf Autobahnen mit Länge, Tempolimit und Durchfahrtsbreite
- **Prognose** für Verbrauch und erneuerbare Energie, dazu Regelzonen und Börsenpreise der Nachbarländer
- **Gasspeicher** auf einer eigenen Seite mit Verlauf und Importen
- **Wetter für deinen Ort** mit Vorhersage, dazu UV-Index und Lawinen
- **Pollenflug** für acht Pflanzen in 27 Gebieten
- **Gesundheit**: Intensivbetten, Atemwegsinfekte und Abwasser
- **Wirtschaft**: Inflation, Arbeitslosigkeit, Wachstum, Zinsen und Wechselkurse
- **Rückrufe**, **Schulferien und Feiertage**, **Sonnenstürme** und Sicherheitslücken, die gerade ausgenutzt werden

### Verbessert

- Fehlen Daten zu einem Bereich, sagt die Übersicht das, statt ihn als störungsfrei zu zählen
- Die Karte zeigt für jede Ebene, ob Daten da sind

### Entfernt

- **Öffentliche API**: Der Server beantwortet `/data` nur noch für die eigene Seite

## 1.0.0 (2026-12-24)

Die erste Version.

### Neu

- **Übersicht** mit dem Zustand der kritischen Infrastruktur und den wichtigsten Zahlen
- **Warnungen** von Katastrophenschutz, Wetterdienst, Hochwasserzentralen und Polizei, auf der Karte und als Liste
- **Ausfälle** aus amtlichen Meldungen und aus einer eigenen Messung wichtiger Dienste
- **Tanken** mit Tankstellen in der Nähe und dem Preisverlauf für ganz Deutschland
- **Strom** mit Verbrauch, Erzeugung, Netzfrequenz und Börsenpreis
- **Autobahnen, Wetter, Luft, Pegel, Strahlung, Erdbeben und Sicherheitslücken**
- **Live-Verbindung**: Neue Werte erscheinen, ohne dass du neu lädst
