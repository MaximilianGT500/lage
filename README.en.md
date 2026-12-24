<div align="center">
  <a href="https://lunoxia-studio.de/lage/"><img src="docs/bilder/en/banner.webp" alt="How are things in Germany? Severe weather in the southwest." width="100%"></a>
  <h1>Lage</h1>
  <p>A live picture of the situation in Germany</p>

[![Checks](https://img.shields.io/github/actions/workflow/status/MaximilianGT500/lage/ci.yml?branch=main&label=Checks&style=flat-square&labelColor=000000&color=404040)](https://github.com/MaximilianGT500/lage/actions/workflows/ci.yml)
[![Version](https://img.shields.io/github/v/release/MaximilianGT500/lage?label=Version&style=flat-square&labelColor=000000&color=404040)](CHANGELOG.md)
[![Docker image](https://img.shields.io/badge/Docker-ghcr.io-404040?style=flat-square&logo=docker&logoColor=white&labelColor=000000)](https://github.com/MaximilianGT500/lage/pkgs/container/lage)
[![License](https://img.shields.io/github/license/MaximilianGT500/lage?label=License&style=flat-square&labelColor=000000&color=404040)](LICENSE)

<a href="https://lunoxia-studio.de/lage/">Website</a> &emsp; <a href="https://lunoxia-studio.de/lage/demo/">Demo</a> &emsp; <a href="#installation">Installation</a> &emsp; <a href="docs/en/env.md">The&nbsp;.env&nbsp;explained</a> &emsp; <a href="CHANGELOG.md">Changelog</a> &emsp; <a href="README.md">Deutsch</a>

</div>

Lage (German for “situation”) shows on one page what is going on in Germany right now: official warnings, outages, power and gas, fuel prices, motorways, weather, health and more. The figures come live from 28 public sources, each with its age, license and link. Everything runs in one container on your own server, without an account, without ads and without tracking. The interface is in German, as are the official warnings.

<img src="docs/bilder/uebersicht.webp" alt="Overview: the most important figures, below them the state of critical infrastructure and a map of the warnings" width="100%">

## What Lage can do

<table>
  <tr>
    <td width="50%"><img src="docs/bilder/karte.webp" alt="Map of Germany with warning areas, full closures, water levels and earthquakes"></td>
    <td width="50%"><img src="docs/bilder/ausfaelle.webp" alt="Reported outages and whether important services are reachable"></td>
  </tr>
  <tr>
    <td>Warnings, closures and floods on one map</td>
    <td>Outages of power, water, emergency calls and the internet</td>
  </tr>
  <tr>
    <td><img src="docs/bilder/strom.webp" alt="Power consumption, generation by source and exchange price"></td>
    <td><img src="docs/bilder/tanken.webp" alt="Cheap filling stations nearby and the price history"></td>
  </tr>
  <tr>
    <td>Where the power comes from, what it costs and whether it is enough</td>
    <td>Cheap fuel near you and at the right time of day</td>
  </tr>
</table>

- **Warnings:** Civil protection, severe weather, floods and police from the federal warning portal, filtered by state and kind, with the area on the map and the advice of the authority.
- **Outages:** Official reports on power, water, heat and emergency calls. Lage also measures itself whether twelve important services answer, and reads the status pages of nine online services such as GitHub and Discord.
- **Power and gas:** Consumption, generation by source, forecast, grid frequency, exchange price here and in neighbouring countries, level of the gas storage.
- **Fuel:** The cheapest filling stations around your place, the price history for all of Germany and the cheapest time of day.
- **On the road:** Closures, traffic jams and roadworks on motorways, with passage width and end date.
- **Weather and air:** Measurements, forecast for your place, UV index, avalanches, fine dust and pollen.
- **Environment:** Water levels of rivers, radiation at 1,700 stations, earthquakes and solar storms.
- **Health:** Free intensive care beds, respiratory infections, wastewater, e-prescriptions and patient records.
- **Everyday life:** Product recalls, school and public holidays of all states, inflation, interest and exchange rates, security vulnerabilities in software.
- **Map:** Warnings, full closures, floods, earthquakes, temperatures and bad air on top of each other.

New values appear by themselves without reloading. If a source fails, the last state stays and the page says so.

## Installation

You need a Linux server with about 200 MB of free memory, a Raspberry Pi is enough. One command does the rest:

```sh
curl -fsSL https://raw.githubusercontent.com/MaximilianGT500/lage/main/install.sh | sudo bash
```

The script checks your server, sets up Docker if it is missing, and starts Lage. If you give it a domain, it also takes care of HTTPS with Caddy. At the end it shows you the address.

You only need a key for fuel prices. Tankerkönig hands it out [for free](docs/en/sources.md#unlocking-fuel-prices), and you can enter it at any time with `sudo lage env`.

### With Docker Compose

```sh
curl -fsSLO https://raw.githubusercontent.com/MaximilianGT500/lage/main/compose.yaml
docker compose up -d
```

Then open `http://localhost:8097`.

### Just looking

In the browser it works without installing anything, in the [demo](https://lunoxia-studio.de/lage/demo/). On your computer with invented data and without a connection to the outside:

```sh
docker run --rm -p 8097:8097 ghcr.io/maximiliangt500/lage node server/index.ts --demo
```

All ways, also without Docker, are described in the [installation guide](docs/en/installation.md).

## The .env

After the installation script it is filled in, and you change it with `sudo lage env`. By hand, four lines are enough for your own domain:

```ini
DOMAIN=lage.example.com
COMPOSE_PROFILES=caddy
PUBLIC_URL=https://lage.example.com
TRUSTED_PROXIES=1
```

What every variable does is explained in [The .env explained](docs/en/env.md) with ready-made examples, also for your own web server, a public site and a home network.

## Guides

| Guide                                   | What is in it                                                    |
| --------------------------------------- | ---------------------------------------------------------------- |
| [Installation](docs/en/installation.md) | Script, Docker Compose, source code, without Docker, first start |
| [The .env explained](docs/en/env.md)    | Ready-made examples, every variable, typical mistakes            |
| [Domain and HTTPS](docs/en/https.md)    | Caddy, your own web server, home network, SSH tunnel             |
| [Sources](docs/en/sources.md)           | All 28 sources, the key for fuel prices, what happens on failure |
| [Operations](docs/en/operations.md)     | Updating, backup, moving, monitoring                             |

The changelog and the guide for contributors are in German for now: [CHANGELOG.md](CHANGELOG.md), [docs/entwicklung.md](docs/entwicklung.md) and [CONTRIBUTING.md](CONTRIBUTING.md). Issues in English are welcome.

## Security and data

Lage stores nothing about visitors, the IP address stays in memory for three minutes at most. The place you choose is only remembered by your browser. The sources do not see your visitors either, because the server does all the asking. How to report a vulnerability confidentially is described in the [SECURITY.md](SECURITY.md).

Lage does not replace a warning app. In case of danger rely on cell broadcast, NINA, the radio and the instructions of the authorities on site.

## License

[MIT](LICENSE). The data belongs to the sources and has [its own terms](docs/en/sources.md#licenses). Lage is an independent project and not affiliated with the authorities, services and companies named here.
