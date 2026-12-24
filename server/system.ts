import { config } from './config.ts'
import { createHub, type Hub } from './hub.ts'
import { air, pollen } from './sources/air.ts'
import { holidays, recalls } from './sources/daily.ts'
import { economy } from './sources/economy.ts'
import { createBudget, createStationSearch, fuelSource } from './sources/fuel.ts'
import { gasSource } from './sources/gas.ts'
import { hospitals, infections } from './sources/health.ts'
import { quakes, radiation, space, waterSource } from './sources/nature.ts'
import { platforms } from './sources/online.ts'
import { frequency, outlook, power } from './sources/power.ts'
import { exploited, security } from './sources/security.ts'
import { health, network, servicesSource } from './sources/services.ts'
import { roadworks, traffic } from './sources/traffic.ts'
import { warnings } from './sources/warnings.ts'
import { avalanches, createForecast, uv, weather } from './sources/weather.ts'
import type { Store } from './store.ts'

export function createSystem(store: Store, log?: (text: string) => void) {
  const hub: Hub = createHub(log)
  const budget = createBudget(config.stationGapSeconds)
  hub.add(warnings)
  hub.add(power)
  hub.add(frequency)
  hub.add(outlook)
  hub.add(gasSource(store))
  hub.add(fuelSource(store, budget))
  hub.add(servicesSource(store))
  hub.add(platforms)
  hub.add(health)
  hub.add(network)
  hub.add(traffic)
  hub.add(roadworks)
  hub.add(weather)
  hub.add(uv)
  hub.add(avalanches)
  hub.add(air)
  hub.add(pollen)
  hub.add(waterSource(store))
  hub.add(radiation)
  hub.add(quakes)
  hub.add(space)
  hub.add(hospitals)
  hub.add(infections)
  hub.add(economy)
  hub.add(holidays)
  hub.add(recalls)
  hub.add(security)
  hub.add(exploited)
  return { hub, search: createStationSearch(budget), forecast: createForecast() }
}
