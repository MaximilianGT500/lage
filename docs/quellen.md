# Quellen

Lage misst fast nichts selbst. Es fragt 28 öffentliche Quellen ab, bringt ihre Antworten in eine Form und zeigt zu jeder Zahl, woher sie kommt und von wann sie ist.

- [Alle Quellen](#alle-quellen)
- [Spritpreise freischalten](#spritpreise-freischalten)
- [Wenn eine Quelle ausfällt](#wenn-eine-quelle-ausfällt)
- [Die eigene Messung](#die-eigene-messung)
- [Was fehlt und warum](#was-fehlt-und-warum)
- [Lizenzen](#lizenzen)
- [Kein Ersatz für eine Warn-App](#kein-ersatz-für-eine-warn-app)

## Alle Quellen

| Bereich                                   | Quelle                                                                 | Abruf   |
| ----------------------------------------- | ---------------------------------------------------------------------- | ------- |
| Warnungen                                 | Warnportal des Bundes: Katastrophenschutz, DWD, Hochwasser und Polizei | 1 Min.  |
| Verbrauch, Erzeugung, Börsenpreis         | Bundesnetzagentur, SMARD.de                                            | 10 Min. |
| Netzfrequenz                              | Energy-Charts, Fraunhofer ISE                                          | 1 Min.  |
| Prognose, Regelzonen, Preise der Nachbarn | Bundesnetzagentur, SMARD.de                                            | 30 Min. |
| Gasspeicher und Importe                   | Bundesnetzagentur, Lagebericht Gas                                     | 3 Std.  |
| Spritpreise                               | Tankerkönig, Markttransparenzstelle für Kraftstoffe                    | 10 Min. |
| Erreichbarkeit wichtiger Dienste          | [Eigene Messung](#die-eigene-messung)                                  | 2 Min.  |
| Online-Dienste                            | Statusseiten von neun Anbietern, zum Beispiel GitHub und Discord       | 5 Min.  |
| E-Rezept und Patientenakte                | gematik, TI-Lage                                                       | 5 Min.  |
| Internet landesweit                       | IODA, Georgia Tech                                                     | 5 Min.  |
| Sperrungen und Verkehr                    | Autobahn GmbH                                                          | 10 Min. |
| Baustellen                                | Autobahn GmbH                                                          | 2 Std.  |
| Wetter und Vorhersage                     | Deutscher Wetterdienst, über Bright Sky                                | 15 Min. |
| UV-Index                                  | Deutscher Wetterdienst                                                 | 3 Std.  |
| Lawinen                                   | Lawinenwarndienst Bayern                                               | 1 Std.  |
| Luftqualität                              | Umweltbundesamt mit Daten der Länder                                   | 30 Min. |
| Pollen                                    | Deutscher Wetterdienst                                                 | 2 Std.  |
| Pegel                                     | Pegelonline, Wasserstraßen- und Schifffahrtsverwaltung                 | 10 Min. |
| Strahlung                                 | Bundesamt für Strahlenschutz                                           | 20 Min. |
| Erdbeben                                  | GEOFON, GFZ Potsdam                                                    | 5 Min.  |
| Sonnensturm                               | Kp-Index, GFZ Potsdam                                                  | 15 Min. |
| Intensivbetten                            | Robert Koch-Institut, DIVI-Intensivregister                            | 3 Std.  |
| Atemwegsinfekte und Abwasser              | Robert Koch-Institut                                                   | 6 Std.  |
| Inflation, Arbeit, Zinsen, Kurse          | Eurostat                                                               | 6 Std.  |
| Ferien und Feiertage                      | OpenHolidays API                                                       | 1 Tag   |
| Rückrufe                                  | lebensmittelwarnung.de, Bund und Länder                                | 30 Min. |
| Sicherheitslücken                         | BSI, CERT-Bund                                                         | 15 Min. |
| Ausgenutzte Lücken                        | CISA, Known Exploited Vulnerabilities                                  | 3 Std.  |

Abgefragt wird immer vom Server. Der Browser deiner Besucher spricht nur mit ihm.

## Spritpreise freischalten

Tankerkönig vergibt den Schlüssel kostenlos: [creativecommons.tankerkoenig.de/api-key](https://creativecommons.tankerkoenig.de/api-key). Trag ihn als `TANKERKOENIG_KEY` in die [`.env`](env.md) ein:

```sh
sudo lage env
```

Der freie Zugang erlaubt eine Abfrage pro Minute. Lage holt deshalb pro Suche ein Gebiet mit 25 Kilometern Umkreis und nutzt es fünf Minuten lang für alle Suchen in der Nähe. Sucht gleich danach jemand ganz woanders, zeigt die Seite einen Countdown. Mit einem größeren Tarif senkst du [`STATION_GAP_SECONDS`](env.md#spritpreise).

Der Durchschnitt für ganz Deutschland braucht keine Suche, den holt Lage alle zehn Minuten. Daraus entstehen der Verlauf und die günstigste Uhrzeit, beides ab dem ersten Tag.

## Wenn eine Quelle ausfällt

Die letzten Werte bleiben stehen, und die Seite schreibt dazu, von wann sie sind. In der Übersicht zählt ein Bereich ohne aktuelle Daten nicht als störungsfrei, dort steht „Keine Daten“.

Lage versucht es weiter, zuerst nach einer Minute, dann in größeren Abständen. Bittet die Quelle um eine Pause, hält es sich daran. Welche gerade nicht antworten und warum, siehst du auf der Seite **Quellen** oder auf dem Server:

```sh
sudo lage sources
```

## Die eigene Messung

Alle zwei Minuten prüft Lage, ob zwölf wichtige Dienste antworten: DENIC, DE-CIX, Telekom, Vodafone, O2, das Warnportal des Bundes, der Deutsche Wetterdienst, ELSTER, BundID, die Deutsche Bahn, die Sparkasse und die Bundesbank. Gemessen wird von deinem Server aus. Ist nur seine eigene Leitung gestört, erkennt Lage das daran, dass keiner antwortet, und meldet keine Ausfälle.

Die Ziele stehen in `server/sources/services.ts`.

## Was fehlt und warum

- **Örtliche Stromausfälle ohne amtliche Warnung.** Die Netzbetreiber melden sie auf [störungsauskunft.de](https://störungsauskunft.de), eine freie Schnittstelle dafür gibt es nicht.
- **Störungen im Bahnverkehr.** Die Schnittstelle der Deutschen Bahn setzt einen Vertrag voraus.
- **RIPEstat.** Die Bedingungen verbieten es, die Daten weiterzugeben.

## Lizenzen

Lage selbst steht unter der [MIT-Lizenz](../LICENSE). Die Daten gehören den Quellen und haben eigene Bedingungen, meist CC BY 4.0 oder die Datenlizenz Deutschland. Fast alle verlangen, dass die Quelle genannt wird. Das macht Lage auf jeder Seite, zusammen mit Lizenz und Link auf der Seite **Quellen**. Änderst du die Oberfläche, lass diese Angaben stehen.

Betreibst du Lage öffentlich oder für eine Firma, lies die Bedingungen der Quellen selbst nach.

## Kein Ersatz für eine Warn-App

Lage zeigt amtliche Warnungen, sobald das Warnportal des Bundes sie veröffentlicht, aber es weckt niemanden. Verlass dich bei Gefahr auf Cell Broadcast, eine Warn-App wie NINA, Radio und die Hinweise der Behörden vor Ort.
