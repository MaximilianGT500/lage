# Betrieb

- [Der Befehl `lage`](#der-befehl-lage)
- [Aktualisieren](#aktualisieren)
- [Sichern und wiederherstellen](#sichern-und-wiederherstellen)
- [Auf einen anderen Server umziehen](#auf-einen-anderen-server-umziehen)
- [Was Lage speichert und wie lange](#was-lage-speichert-und-wie-lange)
- [Überwachen](#überwachen)
- [Protokoll](#protokoll)
- [Entfernen](#entfernen)

## Der Befehl `lage`

Das [Installationsskript](installation.md#mit-dem-installationsskript) richtet ihn ein. Alle Befehle brauchen `sudo`.

| Befehl                 | Was er tut                                                     |
| ---------------------- | -------------------------------------------------------------- |
| `lage status`          | Zustand, Version und Adresse zeigen, auch ob ein Update da ist |
| `lage sources`         | Zeigen, welche Quellen gerade liefern und warum andere nicht   |
| `lage logs`            | Protokoll mitlesen, beenden mit Strg+C                         |
| `lage start`           | Lage starten                                                   |
| `lage stop`            | Lage anhalten                                                  |
| `lage restart`         | Lage neu starten                                               |
| `lage env`             | Die [`.env`](env.md) öffnen, prüfen und übernehmen             |
| `lage update`          | Daten sichern und auf die neueste Version aktualisieren        |
| `lage backup [ordner]` | Daten sichern, Lage läuft dabei weiter                         |
| `lage restore <datei>` | Eine Sicherung einspielen                                      |
| `lage uninstall`       | Lage entfernen, die Daten bleiben                              |

## Aktualisieren

```sh
sudo lage update
```

Der Befehl sichert zuerst deine Daten nach `/opt/lage/backups` und behält die letzten drei Sicherungen. Danach lädt er das neue Image und startet Lage neu. Deine `.env` bleibt, wie sie ist.

Mit Docker Compose allein sind es zwei Befehle:

```sh
docker compose pull
docker compose up -d
```

Baust du das Image aus dem Quellcode, holst du die neuen Dateien und startest `docker compose up -d --build`.

Aktualisiere ab und zu. Ändert eine Quelle ihr Format, kommt die Anpassung mit der nächsten Version. Was sich geändert hat, steht im [Changelog](../CHANGELOG.md).

## Sichern und wiederherstellen

```sh
sudo lage backup
sudo lage restore /opt/lage/backups/lage-2026-12-24-120000.tar.gz
```

Die Sicherung enthält die Datenbank und deine `.env`. Nötig ist sie nur für die Verläufe, alles andere fragt Lage neu ab.

Ohne den Befehl `lage` geht es genauso:

```sh
docker compose exec -T lage lage backup > lage.tar.gz
```

```sh
docker compose stop lage
docker compose run --rm --no-deps -T lage lage restore < lage.tar.gz
docker compose start lage
```

Deine `.env` kopierst du dann selbst dazu.

Jede Nacht sichern, zum Beispiel mit `sudo crontab -e`:

```
15 4 * * * /usr/local/bin/lage backup /srv/backups/lage
```

Alte Sicherungen löscht Lage dabei nicht von selbst.

## Auf einen anderen Server umziehen

1. Sichere die Daten auf dem alten Server mit `sudo lage backup` und kopier die Datei auf den neuen.
2. Richte Lage dort mit dem [Installationsskript](installation.md#mit-dem-installationsskript) ein.
3. Spiel die Sicherung mit `sudo lage restore <datei>` ein.

Mit dem freien Schlüssel von Tankerkönig sollte immer nur ein Server fragen. Halte den alten also an.

## Was Lage speichert und wie lange

Alles liegt in einer SQLite-Datei auf deinem Server, meist weniger als 50 MB groß. Lage schickt keine Nutzungsdaten an uns oder andere.

| Was                                         | Wie lange |
| ------------------------------------------- | --------- |
| Durchschnittliche Spritpreise               | 400 Tage  |
| Füllstand der Gasspeicher                   | 800 Tage  |
| Wasserstände, für den Vergleich mit gestern | 2 Tage    |
| Erreichbarkeit wichtiger Dienste            | 2 Tage    |

Alle anderen Werte hält Lage nur im Arbeitsspeicher und fragt sie nach einem Neustart neu ab.

Über Besucher speichert Lage nichts. Die IP-Adresse merkt es sich höchstens drei Minuten im Arbeitsspeicher, um das Zugriffslimit zu führen. Den Ort, den jemand auswählt, behält nur sein Browser.

## Überwachen

Unter `/healthz` antwortet Lage ohne Anmeldung, auch für Werkzeuge wie Uptime Kuma:

```json
{ "ok": true, "ready": true }
```

`ready` wird `true`, sobald jede Quelle einmal gefragt wurde. Ob sie auch geantwortet haben, zeigt `sudo lage sources`.

Eine öffentliche Schnittstelle für die Daten gibt es nicht. Der Server beantwortet `/data` nur für die eigene Seite, andere Websites und Aufrufe mit `curl` bekommen den Fehler 403. Das hält Mitnutzer fern, aber niemanden auf, der die Kopfzeilen eines Browsers nachbaut.

## Protokoll

```sh
sudo lage logs
docker compose logs -f lage
```

Dort steht, wenn eine Quelle ausfällt und wenn sie wieder da ist. Docker hält höchstens 30 MB vor.

## Entfernen

```sh
sudo lage uninstall
```

Das entfernt Container und Befehl. Deine Daten und Einstellungen bleiben, bis du sie selbst löschst. Die Befehle dafür zeigt es am Ende an.
