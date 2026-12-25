# Entwicklung

- [Loslegen](#loslegen)
- [Befehle](#befehle)
- [Aufbau](#aufbau)
- [Eine Quelle ergänzen](#eine-quelle-ergänzen)
- [Eine Seite ergänzen](#eine-seite-ergänzen)
- [Tests](#tests)
- [Demo für den Browser](#demo-für-den-browser)
- [Neue Version veröffentlichen](#neue-version-veröffentlichen)
- [Das Repository einrichten](#das-repository-einrichten)

## Loslegen

Du brauchst Node.js 22.18 oder neuer.

```sh
git clone https://github.com/MaximilianGT500/lage.git
cd lage
npm ci
npm run dev -- --demo
```

Danach läuft die Oberfläche unter `http://localhost:5173` mit erfundenen Daten und lädt bei jeder Änderung neu. Ohne `--demo` fragt der Server die echten Quellen.

## Befehle

| Befehl                  | Wirkung                                                              |
| ----------------------- | -------------------------------------------------------------------- |
| `npm run dev`           | Server und Oberfläche mit Neuladen, Oberfläche auf Port 5173         |
| `npm run dev -- --demo` | Dasselbe mit Demo-Daten                                              |
| `npm run build`         | Oberfläche nach `dist` bauen                                         |
| `npm start`             | Server starten, liefert die gebaute Oberfläche aus                   |
| `npm run demo`          | Server mit Demo-Daten starten                                        |
| `npm run demo:build`    | [Demo für den Browser](#demo-für-den-browser) bauen                  |
| `npm run sources`       | Jede Quelle einmal abfragen und zeigen, welche antwortet             |
| `npm run cli -- help`   | Kommandozeile für Quellen und Sicherungen                            |
| `npm test`              | Tests                                                                |
| `npm run check`         | Typen prüfen                                                         |
| `npm run pages`         | [Jede Seite im Browser prüfen](#tests), auf Handy, Tablet und Laptop |
| `npm run format`        | Code formatieren                                                     |

## Aufbau

```
server/    Node-Server: Quellen abfragen, zusammenfassen, ausliefern
  sources/   Eine Datei je Themengebiet
  demo/      Erfundene Antworten in den echten Formaten
  hub.ts     Takt, Wiederholung bei Fehlern, Meldung an offene Seiten
  status.ts  Macht aus allen Quellen die Gesamtlage
shared/    Typen und Ländernamen für Server und Oberfläche
src/       Oberfläche mit React und Tailwind CSS
  app/       Seiten
  ui/        Bausteine
data/      Orte mit Koordinaten und Umrisse der Bundesländer
demo/      Demo, die ganz im Browser läuft
docker/    Caddy und der Befehl „lage“
docs/      Anleitungen
scripts/   Entwicklungsserver und die Prüfung aller Seiten
tests/     Tests
```

Der Server läuft direkt aus den TypeScript-Dateien, Node.js entfernt die Typen beim Laden. Einen Build braucht nur die Oberfläche. Die Verläufe liegen in SQLite über das eingebaute `node:sqlite`, es gibt keine nativen Abhängigkeiten.

## Eine Quelle ergänzen

Eine Quelle ist ein Objekt mit Name, Adresse, Lizenz, Takt und einer Funktion, die sie abfragt:

```ts
export const water: Source<Gauge[]> = {
  id: 'water',
  name: 'Pegelonline, WSV',
  what: 'Wasserstände an Bundeswasserstraßen',
  url: 'https://www.pegelonline.wsv.de',
  license: 'Datenlizenz Deutschland Zero 2.0',
  every: 10 * MINUTE,
  load: async () => readGauges(await loadJson(address)),
}
```

1. Leg sie unter `server/sources` an, mit der Kennung in `SourceId` in `shared/types.ts`.
2. Melde sie in `server/system.ts` an und gib sie in `server/app.ts` aus.
3. Schreib in `server/demo` eine erfundene Antwort im echten Format. Ohne sie schlägt der Test fehl, der jede Quelle liest.
4. Ergänze [`docs/quellen.md`](quellen.md) und [`docs/en/sources.md`](en/sources.md).

Trenn das Abfragen vom Lesen, dann lässt sich das Lesen ohne Netz testen. Frag nur so oft, wie sich die Werte ändern, und halt dich an die Bedingungen der Quelle.

## Eine Seite ergänzen

Eine neue Seite braucht eine Zeile in `src/app/app.tsx`, eine in `src/app/sidebar.tsx` und eine in `check.config.mjs`.

## Tests

`npm test` läuft ohne Netz und ohne Docker. Der Server fragt dabei die erfundenen Antworten aus `server/demo`. Ein eigener Test achtet darauf, dass Anleitungen, `.env.example` und Code zusammenpassen, dass Verweise stimmen und die Version überall dieselbe ist.

`npm run pages` baut die Oberfläche, startet sie mit Demo-Daten und öffnet jede Seite in drei Breiten in Chrome. Es meldet Fehler in der Konsole, zu wenig Kontrast, seitliches Scrollen, zu kleine Flächen zum Tippen und Farben oder Größen, die nicht aus `src/styles.css` stammen. Fehlt Chrome, hilft einmal `npx playwright install chromium`. Mit einem Namen dahinter prüfst du nur einen Teil, zum Beispiel `npm run pages -- tanken`.

Ob alle Quellen noch so antworten, wie der Code es erwartet, zeigt nur `npm run sources`.

Änderst du `install.sh` oder etwas in `docker/`, prüf es mit `shellcheck install.sh docker/lage docker/lage-host docker/entrypoint.sh`.

## Demo für den Browser

```sh
npm run demo:build
```

Der Befehl baut eine Seite ohne Server. Darin läuft der echte Server-Code von Lage im Browser und fragt die erfundenen Antworten aus `server/demo`. Was Node.js mitbringt, ersetzen kleine Dateien in `demo/src/shims`.

Das Ergebnis liegt in `demo/dist`. Es besteht nur aus Dateien und läuft auf jedem Webserver. Die Seiten stehen hinter der Raute, zum Beispiel `#tanken`.

Im Repository der Website gehört der Inhalt von `demo/dist` nach `public/lage/demo`. Kopier ihn nach einer neuen Version dorthin, dazu die Anleitungen aus `docs` nach `projekte/lage/doku` und die `CHANGELOG.md` nach `projekte/lage`.

## Neue Version veröffentlichen

1. Setz die Version mit `npm version 2.2.0 --no-git-tag-version`.
2. Schreib den Eintrag oben in den [Changelog](../CHANGELOG.md), mit der Überschrift `## 2.2.0 (JJJJ-MM-TT)`.
3. Bring beides auf `main`.

Den Rest erledigt GitHub. Der Workflow **Docker-Image** baut das Image für `amd64` und `arm64`, startet es zur Probe und legt es als `latest`, `2.2.0`, `2.2` und `2` in die Registry. Danach entsteht das Release mit dem Text aus dem Changelog. Ohne neue Versionsnummer bekommt nur `latest` den neuen Stand.

## Das Repository einrichten

Diese Schritte sind nur einmal nötig. Den ersten brauchst du nur, wenn dein Repository anders heißt.

1. Ersetz `MaximilianGT500/lage` und `ghcr.io/maximiliangt500/lage` im ganzen Projekt durch deinen Namen. Docker erlaubt im Namen des Images nur Kleinbuchstaben.
2. Lad das Projekt auf GitHub hoch. Der erste Lauf von **Docker-Image** legt das Paket an.
3. Öffne auf der Seite des Pakets die Einstellungen und prüf, ob es öffentlich ist. Sonst kann es niemand ohne Anmeldung laden.
4. Schalte unter **Settings › Security** die Meldung von Sicherheitslücken ein.
5. Lad unter **Settings › General** bei **Social preview** das Bild `docs/bilder/social-preview.png` hoch. Es erscheint, wenn jemand den Link teilt.
6. Trag auf der Startseite des Repositorys unter **About** Beschreibung, Website und Themen ein, zum Beispiel `germany`, `open-data`, `dashboard`, `weather-warnings`, `fuel-prices`, `energy` und `self-hosted`.
