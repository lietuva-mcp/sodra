import { NotListedError } from '#errors/not-listed-error'
import { type Debt, lastPublished, valueOn } from '#sodra/debt'
import { type Activity, listingOf, type Month } from '#sodra/months'
import type { Sodra } from '#sodra/sodra'

/** One employer in Sodra's open company data. */
export type Employer = {
  code: string
  name: string
  municipality: string
  activity: Activity | null
  months: Month[]
  debt: Debt | null
  /** Whose data it is and where: the attribution its re-use asks for. */
  source: string
}

/** The attribution, with the employer's own page on Sodra's site. */
export const SOURCE =
  'Valstybinio socialinio draudimo fondo valdyba (Sodra), Atviri įmonių duomenys'

/**
 * The employer with code: its months, then its debt and the deferred part of it on the last day of its latest month.
 * The deferred part is not asked where no debt is published that month. A refusal of any is the call's error: an
 * answer missing its debt would read as an employer that owes nothing.
 */
export async function employerOf(
  sodra: Sodra,
  code: string,
  signal: AbortSignal,
): Promise<Employer> {
  const listing = listingOf(await sodra.months(code, signal), code)
  if (listing === null) throw new NotListedError(code)
  const asked = { insurer: listing.insurer, month: listing.latest }
  const owed = lastPublished(await sodra.days({ ...asked, measure: 'DEBT' }, signal))
  let debt: Debt | null = null
  if (owed !== null) {
    const deferred = await sodra.days({ ...asked, measure: 'DEFERRED_DEBT' }, signal)
    debt = { as_of: owed.date, owed: owed.value, deferred: valueOn(deferred, owed.date) }
  }
  return {
    code,
    name: listing.name,
    municipality: listing.municipality,
    activity: listing.activity,
    months: listing.months,
    debt,
    source: `${SOURCE}: ${sodra.pageOf(listing.insurer)}`,
  }
}
