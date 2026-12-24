# Mitwirken an Lage

Danke, dass du Lage besser machen willst. Fehler, Ideen und Pull Requests sind willkommen. Für alle, die mitmachen, gilt der [Verhaltenskodex](CODE_OF_CONDUCT.md).

## Fehler melden

Schau zuerst in die [Issues](https://github.com/MaximilianGT500/lage/issues), ob es den Fehler schon gibt. Wenn nicht, eröffne ein neues mit der Vorlage „Fehler melden“. Am meisten helfen die Version, die Art der Installation und die passenden Zeilen aus dem Protokoll. Nimm vorher deinen Schlüssel heraus.

Steht auf der Seite ein falscher Wert, vergleich ihn zuerst mit der Quelle, sie ist überall verlinkt. Stimmt er dort auch nicht, kann nur die Quelle ihn ändern.

Sicherheitslücken meldest du bitte nicht öffentlich, sondern vertraulich wie in der [SECURITY.md](SECURITY.md) beschrieben.

## Ideen vorschlagen

Für neue Funktionen gibt es die Vorlage „Idee vorschlagen“. Beschreib dort vor allem, was du erreichen möchtest.

### Eine Quelle vorschlagen oder ergänzen

Gut passt eine Quelle, die

- ganz Deutschland betrifft oder wenigstens alle Orte einer Art,
- von einer Behörde, einem Netzbetreiber oder einer Forschungseinrichtung kommt,
- ohne Vertrag und ohne Anmeldung der Besucher auskommt und
- in ihren Bedingungen erlaubt, die Daten weiterzugeben.

Schreib in den Vorschlag, wo die Bedingungen stehen. Wie eine Quelle in den Code kommt, steht unter [Entwicklung](docs/entwicklung.md#eine-quelle-ergänzen).

### Einen Dienst für die eigene Messung ergänzen

Die Liste steht in `server/sources/services.ts`, die der Statusseiten in `server/sources/online.ts`. Nimm nur Dienste auf, deren Ausfall viele Menschen in Deutschland betrifft.

## Code beitragen

Wie du startest, steht unter [Entwicklung](docs/entwicklung.md). Vor einem Pull Request sollten diese Befehle ohne Fehler durchlaufen:

```sh
npm run format
npm run check
npm test
npm run pages
```

## Regeln für den Code

- Keine Kommentare im Code. Namen von Funktionen und Variablen erklären, was passiert.
- Formatiert wird mit Prettier, die Einstellungen stehen in `.prettierrc`.
- Abhängigkeiten immer in der neuesten stabilen Version.
- Beispielnamen in Code, Tests und Beispieldaten sind Emi, Emily, Mia und Lea, Beispieladressen nutzen `example.com` oder `.example`, erfundene Orte gibt es wirklich nicht.
- Texte sprechen mit „du“, ohne Ausrufezeichen und ohne Übertreibungen. Fehlen Daten, sagt die Seite das und beruhigt nicht.
- Farben, Größen und Abstände kommen aus `src/styles.css`.
- Jede Zahl nennt ihre Quelle und ihr Alter.
- Kommt eine Umgebungsvariable dazu, gehört sie in beide Vorlagen, `.env.example` und `.env.en.example`, und in beide Anleitungen, [`docs/env.md`](docs/env.md) und [`docs/en/env.md`](docs/en/env.md).

## Lizenz

Mit deinem Beitrag bestätigst du, dass du ihn selbst erstellt hast und er unter der [MIT-Lizenz](LICENSE) des Projekts stehen darf.
