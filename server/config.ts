const text = (name: string, fallback = '') => process.env[name]?.trim() || fallback
const flag = (name: string) => /^(1|true|ja|yes|on)$/i.test(text(name))
const whole = (name: string, fallback: number) => {
  const value = Number.parseInt(text(name), 10)
  return Number.isFinite(value) && value >= 0 ? value : fallback
}

export const config = {
  port: whole('PORT', 8097),
  host: text('HOST', '0.0.0.0'),
  database: text('DATABASE', 'storage/lage.db'),
  publicUrl: text('PUBLIC_URL').replace(/\/+$/, ''),
  contact: text('CONTACT'),
  imprint: /^https?:\/\//.test(text('IMPRINT_URL')) ? text('IMPRINT_URL') : '',
  proxies: whole('TRUSTED_PROXIES', 0),
  requestsPerMinute: whole('REQUESTS_PER_MINUTE', 120),
  tankerkoenigKey: text('TANKERKOENIG_KEY'),
  stationGapSeconds: whole('STATION_GAP_SECONDS', 60),
  demo: flag('DEMO') || process.argv.includes('--demo'),
}
