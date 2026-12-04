/** Date and time in Italian, in the given time zone (e.g. "sabato 6 dicembre 2026 alle ore 23:13"). */
export function formatDateTime(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('it-IT', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone,
  }).format(date)
}

/** Time zones known to the browser, with the current one always included. */
export function timeZoneOptions(current: string): string[] {
  const zones = Intl.supportedValuesOf('timeZone')
  return zones.includes(current) ? zones : [current, ...zones]
}
