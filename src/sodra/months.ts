import { UnreadableError } from '#errors/unreadable-error'
import { amountOrNull, count, fieldsOf, listOf, text, textOrNull } from '#sodra/fields'

/** How many of an employer's latest months an answer holds. */
export const MONTHS = 12

/** One month of an employer's figures, as Sodra publishes them. */
export type Month = {
  /** YYYY-MM. */
  month: string
  /** People insured through it on the month's last day. */
  insured: number
  /** The average gross monthly pay, in euros, of its employees on employment contracts and its civil servants. */
  average_wage: number | null
  /** Sodra's second group: people on author's, sports or performer's contracts, or receiving tantiemes. */
  insured_ii: number
  average_wage_ii: number | null
  /** The state social insurance contributions calculated for the month, in euros. */
  contributions: number | null
}

/** An economic activity, by its EVRK code and name. */
export type Activity = { code: string; name: string }

/** The employer with a code, as its latest month lists it, and its months newest first. */
export type Listing = {
  /** Sodra's own code for it (draudėjo kodas), which its debt is asked by. */
  insurer: number
  name: string
  municipality: string
  activity: Activity | null
  /** Its latest month, as Sodra writes it (202610), which its debt is asked for. */
  latest: number
  months: Month[]
}

/** One row of Sodra's monthly list. */
type Row = Omit<Listing, 'latest' | 'months'> & {
  /** The JAR code it lists the row under; null for an employer with none. */
  jarCode: string | null
  month: number
  figures: Month
}

/**
 * The employer whose JAR code is code, from Sodra's monthly list: only its own rows, so no one else's, a natural
 * person's above all (who has no JAR code), is answered for it. Null where the list holds none.
 */
export function listingOf(answer: unknown, code: string): Listing | null {
  const rows = listOf(answer)
    .map(rowOf)
    .filter((row) => row.jarCode === code)
    .sort((a, b) => b.month - a.month)
  const [latest] = rows
  if (latest === undefined) return null
  // Its insurer code as its latest month has it: a code it once had is another employer's months.
  const own = rows.filter((row) => row.insurer === latest.insurer)
  return {
    insurer: latest.insurer,
    name: latest.name,
    municipality: latest.municipality,
    activity: latest.activity,
    latest: latest.month,
    months: own.slice(0, MONTHS).map((row) => row.figures),
  }
}

function rowOf(row: unknown): Row {
  const fields = fieldsOf(row)
  const month = monthOf(fields.month)
  return {
    jarCode: textOrNull(fields.jarCode),
    insurer: count(fields.code),
    name: text(fields.name),
    municipality: text(fields.municipality),
    activity: activityOf(fields.ecoActCodeStr, fields.ecoActName),
    month,
    figures: {
      month: `${Math.floor(month / 100)}-${String(month % 100).padStart(2, '0')}`,
      insured: count(fields.numInsured),
      average_wage: amountOrNull(fields.avgWage),
      insured_ii: count(fields.numInsured2),
      average_wage_ii: amountOrNull(fields.avgWage2),
      contributions: amountOrNull(fields.tax),
    },
  }
}

/** A month as Sodra writes it, 202610: a year since 2000 and a month of it. */
function monthOf(value: unknown): number {
  const month = count(value)
  const year = Math.floor(month / 100)
  if (year < 2000 || year > 2999 || month % 100 < 1 || month % 100 > 12) {
    throw new UnreadableError()
  }
  return month
}

/** The activity Sodra lists, or null where it lists none: both its code and its name, or neither. */
function activityOf(code: unknown, name: unknown): Activity | null {
  const evrk = textOrNull(code)
  const called = textOrNull(name)
  return evrk === null || called === null ? null : { code: evrk, name: called }
}
