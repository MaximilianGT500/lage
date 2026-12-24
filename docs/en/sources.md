# Sources

Lage measures almost nothing itself. It asks 28 public sources, brings their answers into one shape and shows for every figure where it comes from and how old it is.

- [All sources](#all-sources)
- [Unlocking fuel prices](#unlocking-fuel-prices)
- [When a source fails](#when-a-source-fails)
- [Its own measurement](#its-own-measurement)
- [What is missing and why](#what-is-missing-and-why)
- [Licenses](#licenses)
- [No replacement for a warning app](#no-replacement-for-a-warning-app)

## All sources

| Topic                                       | Source                                                                       | Fetched |
| ------------------------------------------- | ---------------------------------------------------------------------------- | ------- |
| Warnings                                    | Federal warning portal: civil protection, weather service, floods and police | 1 min   |
| Consumption, generation, exchange price     | Bundesnetzagentur, SMARD.de                                                  | 10 min  |
| Grid frequency                              | Energy-Charts, Fraunhofer ISE                                                | 1 min   |
| Forecast, control areas, neighbours’ prices | Bundesnetzagentur, SMARD.de                                                  | 30 min  |
| Gas storage and imports                     | Bundesnetzagentur, gas situation report                                      | 3 h     |
| Fuel prices                                 | Tankerkönig, Market Transparency Unit for Fuels                              | 10 min  |
| Whether important services are reachable    | [Its own measurement](#its-own-measurement)                                  | 2 min   |
| Online services                             | Status pages of nine providers, for example GitHub and Discord               | 5 min   |
| E-prescriptions and patient records         | gematik, TI-Lage                                                             | 5 min   |
| Internet nationwide                         | IODA, Georgia Tech                                                           | 5 min   |
| Closures and traffic                        | Autobahn GmbH                                                                | 10 min  |
| Roadworks                                   | Autobahn GmbH                                                                | 2 h     |
| Weather and forecast                        | Deutscher Wetterdienst, through Bright Sky                                   | 15 min  |
| UV index                                    | Deutscher Wetterdienst                                                       | 3 h     |
| Avalanches                                  | Bavarian avalanche warning service                                           | 1 h     |
| Air quality                                 | Umweltbundesamt with data of the federal states                              | 30 min  |
| Pollen                                      | Deutscher Wetterdienst                                                       | 2 h     |
| Water levels                                | Pegelonline, Federal Waterways and Shipping Administration                   | 10 min  |
| Radiation                                   | Federal Office for Radiation Protection                                      | 20 min  |
| Earthquakes                                 | GEOFON, GFZ Potsdam                                                          | 5 min   |
| Solar storms                                | Kp index, GFZ Potsdam                                                        | 15 min  |
| Intensive care beds                         | Robert Koch Institute, DIVI register                                         | 3 h     |
| Respiratory infections and wastewater       | Robert Koch Institute                                                        | 6 h     |
| Inflation, employment, interest, rates      | Eurostat                                                                     | 6 h     |
| School holidays and public holidays         | OpenHolidays API                                                             | 1 day   |
| Product recalls                             | lebensmittelwarnung.de, federal government and states                        | 30 min  |
| Security vulnerabilities                    | BSI, CERT-Bund                                                               | 15 min  |
| Exploited vulnerabilities                   | CISA, Known Exploited Vulnerabilities                                        | 3 h     |

The server always does the asking. Your visitors’ browsers only talk to it.

## Unlocking fuel prices

Tankerkönig hands out the key for free: [creativecommons.tankerkoenig.de/api-key](https://creativecommons.tankerkoenig.de/api-key). Enter it as `TANKERKOENIG_KEY` into the [`.env`](env.md):

```sh
sudo lage env
```

The free access allows one request per minute. For each search Lage therefore fetches an area with a radius of 25 kilometres and uses it for five minutes for all searches nearby. If somebody searches somewhere else entirely right afterwards, the page shows a countdown. With a larger plan you lower [`STATION_GAP_SECONDS`](env.md#fuel-prices).

The average for all of Germany needs no search, Lage fetches it every ten minutes. It turns into the history and the cheapest time of day, both from the first day on.

## When a source fails

The last values stay, and the page adds how old they are. In the overview, a topic without current data does not count as free of problems, it says “Keine Daten”.

Lage keeps trying, first after a minute, then at longer intervals. If the source asks for a break, Lage respects it. Which ones do not answer right now and why is shown on the page **Quellen** or on the server:

```sh
sudo lage sources
```

## Its own measurement

Every two minutes Lage checks whether twelve important services answer: DENIC, DE-CIX, Telekom, Vodafone, O2, the federal warning portal, the weather service, ELSTER, BundID, Deutsche Bahn, Sparkasse and the Bundesbank. It measures from your server. If only the server’s own line is down, Lage notices because nobody answers, and reports no outages.

The targets are in `server/sources/services.ts`.

## What is missing and why

- **Local power cuts without an official warning.** The grid operators report them on [störungsauskunft.de](https://störungsauskunft.de), there is no free interface for it.
- **Disruptions in rail traffic.** The interface of Deutsche Bahn requires a contract.
- **RIPEstat.** Its terms forbid passing on the data.

## Licenses

Lage itself is under the [MIT license](../../LICENSE). The data belongs to the sources and has its own terms, mostly CC BY 4.0 or the Data licence Germany. Almost all of them require naming the source. Lage does that on every page, together with license and link on the page **Quellen**. If you change the interface, leave these notes in place.

If you run Lage publicly or for a company, read the terms of the sources yourself.

## No replacement for a warning app

Lage shows official warnings as soon as the federal warning portal publishes them, but it wakes nobody up. In case of danger rely on cell broadcast, a warning app like NINA, the radio and the instructions of the authorities on site.
