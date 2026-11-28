import type { Reader } from '#site/reader'
import { type Day, daysOf } from '#sodra/debt'
import { parsed } from '#sodra/fields'

/** Where the site's employer pages read their figures. */
const MONTHLY = '/imones-rest/values/monthly/list'
const DAYS = '/imones-rest/charts/measure/values/list'

/** The daily measures Sodra publishes per employer that these tools read. */
export type Measure = 'DEBT' | 'DEFERRED_DEBT'

/** One measure of one employer, by its insurer code, through one month as Sodra writes it (202610). */
export type DaysQuery = { measure: Measure; insurer: number; month: number }

/**
 * Sodra's open company data, read as the site's own employer page reads it (atvira.sodra.lt/imones/detaliai): the
 * same JSON, one paced request at a time, through one reader.
 */
export class Sodra {
  readonly origin: URL
  private readonly reader: Reader

  constructor(origin: URL, reader: Reader) {
    this.origin = origin
    this.reader = reader
  }

  /** Every month Sodra lists under a JAR code, as it answers them: what a person downloads from the page. */
  async months(code: string, signal: AbortSignal): Promise<unknown> {
    const url = new URL(MONTHLY, this.origin)
    url.searchParams.set('format', 'json')
    url.searchParams.set('jarCodes', code)
    return parsed((await this.reader.get(url, signal)).text)
  }

  /** One measure's days in a month: what the page's chart of it reads. */
  async days(query: DaysQuery, signal: AbortSignal): Promise<Day[]> {
    const url = new URL(DAYS, this.origin)
    url.searchParams.set('measureCode', query.measure)
    url.searchParams.set('codes', String(query.insurer))
    url.searchParams.set('monthFrom', String(query.month))
    url.searchParams.set('monthTo', String(query.month))
    return daysOf(parsed((await this.reader.get(url, signal)).text))
  }

  /** The employer's own page on the site, which a person can open to see the same figures. */
  pageOf(insurer: number): string {
    const url = new URL('/imones/detaliai/index.html', this.origin)
    url.searchParams.set('code', String(insurer))
    return url.href
  }
}
