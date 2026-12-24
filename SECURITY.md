# Sicherheit

Lage zeigt nur öffentliche Daten und kennt keine Konten. Trotzdem läuft es auf deinem Server und fragt von dort viele Adressen im Internet ab. Findest du eine Lücke, hilft eine vertrauliche Meldung allen, die Lage betreiben.

## Eine Lücke melden

Melde Sicherheitslücken bitte nicht öffentlich als Issue, sondern vertraulich:

- über **Security › Report a vulnerability** in diesem Repository oder
- über das [Kontaktformular](https://m-s.gg).

Hilfreich sind:

- die Version von Lage, sie steht in `sudo lage status`
- ob der Angriff vom Browser eines Besuchers, aus dem Netz oder von einer Quelle ausgeht
- die Schritte zum Nachstellen und was jemand damit erreicht

Schick keine echten Schlüssel mit und teste nur auf deiner eigenen Installation.

## Unterstützte Versionen

Sicherheitsupdates gibt es für die neueste Version. Wie du aktualisierst, steht unter [Betrieb](docs/betrieb.md#aktualisieren).

## So ist Lage gesichert

- Der Browser spricht nur mit deinem Server. Eine Content Security Policy verbietet fremde Skripte, Schriften und Verbindungen, und die Seite lässt sich nicht in andere einbetten.
- Was eine Quelle liefert, behandelt Lage als Text. Antworten über 24 MB und solche, die nicht zum erwarteten Format passen, nimmt es nicht an.
- Der Schlüssel von Tankerkönig bleibt auf dem Server, der Browser bekommt ihn nie zu sehen.
- Jeder Besucher darf nur eine begrenzte Zahl von Anfragen stellen. Dazu merkt sich Lage die IP-Adresse höchstens drei Minuten im Arbeitsspeicher.
- Die Daten unter `/data` gibt der Server nur an die eigene Seite heraus.
- Der Container läuft ohne Root-Rechte, mit schreibgeschütztem Dateisystem und ohne zusätzliche Rechte.
- Mit Docker lauscht Lage ohne weitere Einstellung nur auf `127.0.0.1`.

## Sicher betreiben

- Mach Lage im Internet nur über [HTTPS](docs/https.md) erreichbar.
- Trag bei [`TRUSTED_PROXIES`](docs/env.md#adresse-und-port) genau die Zahl deiner eigenen Webserver ein. Sonst lässt sich das Zugriffslimit umgehen.
- Gib [Sicherungen](docs/betrieb.md#sichern-und-wiederherstellen) nicht weiter. Darin steckt deine `.env` mit dem Schlüssel von Tankerkönig.

## Bewusste Grenzen

- Eine Anmeldung gibt es nicht. Wer die Adresse erreicht, sieht die Seite. Soll sie nicht jeder sehen, schütz sie in deinem Webserver mit einem Passwort.
- Der Schutz von `/data` hält andere Websites fern, aber niemanden auf, der die Kopfzeilen eines Browsers nachbaut.
- Lage prüft nicht, ob die Angaben einer Quelle stimmen. Es zeigt, woher sie kommen und von wann sie sind.

## In English

Please report vulnerabilities privately through **Security › Report a vulnerability** in this repository, not as a public issue. Include the version, where the attack starts from and the steps to reproduce it.
