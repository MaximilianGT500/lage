export const stateNames: Record<string, string> = {
  BW: 'Baden-Württemberg',
  BY: 'Bayern',
  BE: 'Berlin',
  BB: 'Brandenburg',
  HB: 'Bremen',
  HH: 'Hamburg',
  HE: 'Hessen',
  MV: 'Mecklenburg-Vorpommern',
  NI: 'Niedersachsen',
  NW: 'Nordrhein-Westfalen',
  RP: 'Rheinland-Pfalz',
  SL: 'Saarland',
  SN: 'Sachsen',
  ST: 'Sachsen-Anhalt',
  SH: 'Schleswig-Holstein',
  TH: 'Thüringen',
}

export const namesOf = (states: string[]) => Object.entries(stateNames).flatMap(([code, name]) => (states.includes(code) ? [name] : []))

const fold = (value: string) =>
  value
    .toLocaleLowerCase('de')
    .replaceAll('ä', 'ae')
    .replaceAll('ö', 'oe')
    .replaceAll('ü', 'ue')
    .replace(/[^a-z]/g, '')

const codes = new Map(Object.entries(stateNames).map(([code, name]) => [fold(name), code]))

export const stateCode = (name: string) => codes.get(fold(name)) ?? null
