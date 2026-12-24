<div align="center">
  <a href="https://lunoxia-studio.de/lage/"><img src="docs/bilder/banner.webp" alt="Wie ist die Lage? Unwetter im Südwesten." width="100%"></a>
  <h1>Lage</h1>
  <p>Live-Lagebild für Deutschland</p>

[![Prüfung](https://img.shields.io/github/actions/workflow/status/MaximilianGT500/lage/ci.yml?branch=main&label=Pr%C3%BCfung&style=flat-square&labelColor=000000&color=404040)](https://github.com/MaximilianGT500/lage/actions/workflows/ci.yml)
[![Version](https://img.shields.io/github/v/release/MaximilianGT500/lage?label=Version&style=flat-square&labelColor=000000&color=404040)](CHANGELOG.md)
[![Docker-Image](https://img.shields.io/badge/Docker-ghcr.io-404040?style=flat-square&logo=docker&logoColor=white&labelColor=000000)](https://github.com/MaximilianGT500/lage/pkgs/container/lage)
[![Lizenz](https://img.shields.io/github/license/MaximilianGT500/lage?label=Lizenz&style=flat-square&labelColor=000000&color=404040)](LICENSE)

<a href="https://lunoxia-studio.de/lage/">Website</a> &emsp; <a href="https://lunoxia-studio.de/lage/demo/">Demo</a> &emsp; <a href="#installation">Installation</a> &emsp; <a href="docs/env.md">Die&nbsp;.env&nbsp;erklärt</a> &emsp; <a href="CHANGELOG.md">Changelog</a> &emsp; <a href="README.en.md">English</a>

</div>

Lage zeigt dir auf einer Seite, was in Deutschland gerade los ist: amtliche Warnungen, Ausfälle, Strom und Gas, Spritpreise, Autobahnen, Wetter, Gesundheit und mehr. Die Zahlen kommen live von 28 öffentlichen Quellen, jede mit Stand, Lizenz und Link. Alles läuft in einem Container auf deinem eigenen Server, ohne Konto, ohne Werbung und ohne Tracking.

<img src="docs/bilder/uebersicht.webp" alt="Übersicht: die wichtigsten Zahlen, darunter der Zustand der kritischen Infrastruktur und eine Karte der Warnungen" width="100%">

## Was Lage kann

<table>
  <tr>
    <td width="50%"><img src="docs/bilder/karte.webp" alt="Deutschlandkarte mit Warngebieten, Vollsperrungen, Pegeln und Erdbeben"></td>
    <td width="50%"><img src="docs/bilder/ausfaelle.webp" alt="Gemeldete Ausfälle und die Erreichbarkeit wichtiger Dienste"></td>
  </tr>
  <tr>
    <td>Warnungen, Sperrungen und Hochwasser auf einer Karte</td>
    <td>Ausfälle bei Strom, Wasser, Notruf und Internet</td>
  </tr>
  <tr>
    <td><img src="docs/bilder/strom.webp" alt="Stromverbrauch, Erzeugung nach Quellen und Börsenpreis"></td>
    <td><img src="docs/bilder/tanken.webp" alt="Günstige Tankstellen in der Nähe und der Preisverlauf"></td>
  </tr>
  <tr>
    <td>Woher der Strom kommt, was er kostet und ob er reicht</td>
    <td>Günstig tanken in deiner Nähe und zur richtigen Uhrzeit</td>
  </tr>
</table>

- **Warnungen:** Katastrophenschutz, Unwetter, Hochwasser und Polizei aus dem Warnportal des Bundes, nach Bundesland und Art gefiltert, mit Gebiet auf der Karte und dem Rat der Behörde.
- **Ausfälle:** Amtliche Meldungen zu Strom, Wasser, Wärme und Notruf. Dazu misst Lage selbst, ob zwölf wichtige Dienste antworten, und liest die Statusseiten von neun Online-Diensten wie GitHub und Discord.
- **Strom und Gas:** Verbrauch, Erzeugung nach Quelle, Prognose, Netzfrequenz, Börsenpreis hier und bei den Nachbarn, Füllstand der Gasspeicher.
- **Tanken:** Die günstigsten Tankstellen um deinen Ort, der Verlauf der Preise in ganz Deutschland und die günstigste Uhrzeit.
- **Unterwegs:** Sperrungen, Staus und Baustellen auf Autobahnen, mit Durchfahrtsbreite und Ende.
- **Wetter und Luft:** Messwerte, Vorhersage für deinen Ort, UV-Index, Lawinen, Feinstaub und Pollenflug.
- **Umwelt:** Pegel an Flüssen, Strahlung an 1.700 Messstellen, Erdbeben und Sonnenstürme.
- **Gesundheit:** Freie Intensivbetten, Atemwegsinfekte, Abwasser, E-Rezept und Patientenakte.
- **Alltag:** Rückrufe, Schulferien und Feiertage aller Länder, Inflation, Zinsen und Kurse, Sicherheitslücken in Software.
- **Karte:** Warnungen, Vollsperrungen, Hochwasser, Erdbeben, Temperaturen und schlechte Luft übereinander.

Neue Werte erscheinen von selbst, ohne dass du neu lädst. Fällt eine Quelle aus, bleibt der letzte Stand stehen, und die Seite sagt es dazu.

## Installation

Du brauchst einen Linux-Server mit etwa 200 MB freiem Arbeitsspeicher, ein Raspberry Pi reicht. Ein Befehl erledigt den Rest:

```sh
curl -fsSL https://raw.githubusercontent.com/MaximilianGT500/lage/main/install.sh | sudo bash
```

Das Skript prüft deinen Server, richtet Docker ein, falls es fehlt, und startet Lage. Nennst du ihm eine Domain, kümmert es sich mit Caddy auch um HTTPS. Am Ende zeigt es dir die Adresse.

Nur für Spritpreise brauchst du einen Schlüssel. Tankerkönig vergibt ihn [kostenlos](docs/quellen.md#spritpreise-freischalten), eintragen kannst du ihn jederzeit mit `sudo lage env`.

### Mit Docker Compose

```sh
curl -fsSLO https://raw.githubusercontent.com/MaximilianGT500/lage/main/compose.yaml
docker compose up -d
```

Danach öffnest du `http://localhost:8097`.

### Nur ansehen

Im Browser geht das ohne Installation, in der [Demo](https://lunoxia-studio.de/lage/demo/). Auf deinem Rechner mit erfundenen Daten und ohne Verbindung nach außen:

```sh
docker run --rm -p 8097:8097 ghcr.io/maximiliangt500/lage node server/index.ts --demo
```

Alle Wege, auch ohne Docker, stehen in der [Anleitung zur Installation](docs/installation.md).

## Die .env

Nach dem Installationsskript ist sie fertig ausgefüllt, und du änderst sie mit `sudo lage env`. Von Hand reichen für eine eigene Domain vier Zeilen:

```ini
DOMAIN=lage.example.com
COMPOSE_PROFILES=caddy
PUBLIC_URL=https://lage.example.com
TRUSTED_PROXIES=1
```

Was jede Variable bewirkt, erklärt [Die .env erklärt](docs/env.md) mit fertigen Beispielen, auch für deinen eigenen Webserver, eine öffentliche Seite und das Heimnetz.

## Anleitungen

| Anleitung                            | Darin steht                                                            |
| ------------------------------------ | ---------------------------------------------------------------------- |
| [Installation](docs/installation.md) | Skript, Docker Compose, Quellcode, ohne Docker, erster Start           |
| [Die .env erklärt](docs/env.md)      | Fertige Beispiele, jede Variable, typische Fehler                      |
| [Domain und HTTPS](docs/https.md)    | Caddy, eigener Webserver, Heimnetz, SSH-Tunnel                         |
| [Quellen](docs/quellen.md)           | Alle 28 Quellen, Schlüssel für Spritpreise, was bei Ausfällen passiert |
| [Betrieb](docs/betrieb.md)           | Aktualisieren, sichern, umziehen, überwachen                           |
| [Entwicklung](docs/entwicklung.md)   | Mitprogrammieren, neue Quellen, Tests, neue Version                    |

Auf Englisch gibt es sie unter [docs/en](docs/en/installation.md).

## Sicherheit und Daten

Über Besucher speichert Lage nichts, die IP-Adresse bleibt höchstens drei Minuten im Arbeitsspeicher. Den Ort, den du auswählst, merkt sich nur dein Browser. Auch die Quellen sehen deine Besucher nicht, denn alles fragt der Server ab. Wie du eine Lücke vertraulich meldest, steht in der [SECURITY.md](SECURITY.md).

Lage ersetzt keine Warn-App. Verlass dich bei Gefahr auf Cell Broadcast, NINA, Radio und die Hinweise der Behörden vor Ort.

## Mitmachen

Fehler und Ideen sind in den [Issues](https://github.com/MaximilianGT500/lage/issues) willkommen, Pull Requests und neue Quellen auch. Wie es geht, steht in der [CONTRIBUTING.md](CONTRIBUTING.md).

## Lizenz

[MIT](LICENSE). Die Daten gehören den Quellen und haben [eigene Bedingungen](docs/quellen.md#lizenzen). Lage ist ein eigenständiges Projekt und gehört nicht zu den genannten Behörden, Diensten und Unternehmen.
