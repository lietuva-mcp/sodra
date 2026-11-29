/**
 * Lithuania's working days: Monday to Friday, less the holidays of Darbo kodeksas, 123 str. 1 d. Days are UTC dates
 * at midnight, so no time zone moves a day.
 */

const DAY_MS = 86_400_000

export const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const

/** A date as YYYY-MM-DD. */
export function isoOf(day: Date): string {
  return day.toISOString().slice(0, 10)
}

/** A YYYY-MM-DD that is a real day, or null. */
export function dayOf(text: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null
  const day = new Date(`${text}T00:00:00Z`)
  return Number.isNaN(day.getTime()) || isoOf(day) !== text ? null : day
}

function utc(year: number, month: number, date: number): Date {
  return new Date(Date.UTC(year, month - 1, date))
}

function plus(day: Date, days: number): Date {
  return new Date(day.getTime() + days * DAY_MS)
}

/** Western Easter Sunday (the anonymous Gregorian computus). */
export function easter(year: number): Date {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((8 * b + 13) / 25) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const date = ((h + l - 7 * m + 114) % 31) + 1
  return utc(year, month, date)
}

/** The first Sunday of a month: Mother's day in May, Father's day in June. */
function firstSunday(year: number, month: number): Date {
  const first = utc(year, month, 1)
  return plus(first, (7 - first.getUTCDay()) % 7)
}

/** The year's holidays (švenčių dienos), as YYYY-MM-DD. */
export function holidays(year: number): Set<string> {
  const fixed: [number, number][] = [
    [1, 1],
    [2, 16],
    [3, 11],
    [5, 1],
    [6, 24],
    [7, 6],
    [8, 15],
    [11, 1],
    [11, 2],
    [12, 24],
    [12, 25],
    [12, 26],
  ]
  const sunday = easter(year)
  return new Set(
    [
      ...fixed.map(([month, date]) => utc(year, month, date)),
      sunday,
      plus(sunday, 1),
      firstSunday(year, 5),
      firstSunday(year, 6),
    ].map(isoOf),
  )
}

export function isWorkingDay(day: Date): boolean {
  const weekday = day.getUTCDay()
  return weekday !== 0 && weekday !== 6 && !holidays(day.getUTCFullYear()).has(isoOf(day))
}

/** The day itself if it is a working day, else the next one that is. */
export function onOrAfter(day: Date): Date {
  let at = day
  while (!isWorkingDay(at)) at = plus(at, 1)
  return at
}

/** The first working day after the day. */
export function after(day: Date): Date {
  return onOrAfter(plus(day, 1))
}

/** The last working day before the day. */
export function before(day: Date): Date {
  let at = plus(day, -1)
  while (!isWorkingDay(at)) at = plus(at, -1)
  return at
}

/** A due day as an answer writes it: 2026-12-15 (Tuesday). */
export function dueOf(day: Date): string {
  return `${isoOf(day)} (${WEEKDAYS[day.getUTCDay()]})`
}

/** The 15th of the month after year-month: when a month's SAM and contributions are due, before moving it. */
export function fifteenthAfter(year: number, month: number): Date {
  return utc(month === 12 ? year + 1 : year, month === 12 ? 1 : month + 1, 15)
}
