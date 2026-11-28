import { UnreadableError } from '#errors/unreadable-error'
import { amountOrNull, fieldsOf, listOf, text } from '#sodra/fields'

/** What an employer owed Sodra on a day, in euros. */
export type Debt = {
  /** YYYY-MM-DD: the last day of its latest month that Sodra published its debt for. */
  as_of: string
  /** Social insurance contributions, fines and late-payment interest owed, the deferred part included. */
  owed: number
  /** The part of it Sodra deferred; null where Sodra published none for that day. */
  deferred: number | null
}

/** One day of a measure Sodra publishes daily, its value null where Sodra has published none for it yet. */
export type Day = { date: string; value: number | null }

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** The days of one measure's answer, each read: a day of another shape is not Sodra's. */
export function daysOf(answer: unknown): Day[] {
  return listOf(answer).map(dayOf)
}

function dayOf(row: unknown): Day {
  const fields = fieldsOf(row)
  const date = text(fields.time)
  if (!DATE.test(date)) throw new UnreadableError()
  return { date, value: amountOrNull(fields.val1) }
}

/** The last of days with a value published, or null where none has one. */
export function lastPublished(days: Day[]): { date: string; value: number } | null {
  let last: { date: string; value: number } | null = null
  for (const { date, value } of days) {
    if (value !== null && (last === null || date > last.date)) last = { date, value }
  }
  return last
}

/** The value published for date among days, or null where there is none. */
export function valueOn(days: Day[], date: string): number | null {
  return days.find((day) => day.date === date)?.value ?? null
}
