import { isPersonalCode } from '#edas/personal-code'
import { ArgumentError } from '#errors/argument-error'
import type { Insured, Insurer, Sam } from '#ffdata/sam'
import { isRecord } from '#mcp/server'
import { contractFrom, groupFrom, MAX_PAY, ratesFrom } from '#payroll/args'
import { centsOf, hasCents, share } from '#payroll/money'
import { type AccidentGroup, employeeBasis, employerBasis, type Rates } from '#payroll/rates'

/** Past any one employer's monthly notice this server would be asked to draft. */
export const MAX_PEOPLE = 1000

/** The longest text a SAM field takes (68 characters on the form). */
const LONGEST = 68

const PERIOD = /^(\d{4})-(0[1-9]|1[0-2])$/

/** A value written as `$env:NAME`: read from the server's own environment, so it is never typed into a call. */
const ENV_REFERENCE = /^\$env:([A-Z_][A-Z0-9_]{0,63})$/

/** The environment a call's `$env:` values are read from. */
export type Environment = Readonly<Record<string, string | undefined>>

/**
 * A personal value as sent, or the environment variable it names. The account's own variables are never read this
 * way, and a variable that is not set is refused by its name, never by a value.
 */
function referenced(value: unknown, label: string, env: Environment): unknown {
  const match = typeof value === 'string' ? ENV_REFERENCE.exec(value) : null
  if (match === null) return value
  const name = match[1] ?? ''
  if (name.startsWith('SODRA_')) {
    throw new ArgumentError(`${label} must not name the account's own variable ${name}`)
  }
  const found = env[name]
  if (found === undefined || found === '') {
    throw new ArgumentError(
      `${label} names the environment variable ${name}, which is not set: it must be set where this server runs`,
    )
  }
  return found
}

function text(value: unknown, label: string, needed: boolean): string {
  if (value === undefined && !needed) return ''
  if (typeof value !== 'string' || value.length > LONGEST || (needed && value.trim() === '')) {
    throw new ArgumentError(
      `${label} must be text of at most ${LONGEST} characters${needed ? ', not empty' : ''}`,
    )
  }
  return value.trim()
}

function insurerFrom(value: unknown): Insurer {
  if (!isRecord(value)) throw new ArgumentError('insurer must be an object naming the employer')
  const { code, companyCode } = value
  if (typeof code !== 'string' || !/^\d{7}$/.test(code)) {
    throw new ArgumentError(
      "insurer.code must be Sodra's 7-digit code for the employer (draudėjo kodas)",
    )
  }
  if (typeof companyCode !== 'string' || !/^[1-9]\d{8}$/.test(companyCode)) {
    throw new ArgumentError(
      "insurer.companyCode must be the employer's 9-digit company code (įmonės kodas)",
    )
  }
  const phone = text(value.phone, 'insurer.phone', false)
  if (phone.length > 15) throw new ArgumentError('insurer.phone must be at most 15 characters')
  return {
    name: text(value.name, 'insurer.name', true),
    code,
    companyCode,
    phone,
    address: text(value.address, 'insurer.address', false),
    manager: text(value.manager, 'insurer.manager', true),
    preparer: text(value.preparer, 'insurer.preparer', false),
  }
}

function incomeFrom(value: unknown, label: string): number {
  if (typeof value !== 'number' || !hasCents(value) || value < 0 || value > MAX_PAY) {
    throw new ArgumentError(
      `${label} must be the month's income in euros, at most two decimals, 0 to ${MAX_PAY}`,
    )
  }
  return centsOf(value)
}

/** The social insurance number, both parts or neither: '' leaves them to Sodra's own register. */
/** What every person's row is worked out with: the year's rates, the employer's accident group, the environment. */
type Terms = { rates: Rates; group: AccidentGroup; env: Environment }

function insuranceFrom(
  person: Record<string, unknown>,
  label: string,
  env: Environment,
): { series: string; number: string } {
  const series = referenced(person.insuranceSeries, `${label}.insuranceSeries`, env)
  const number = referenced(person.insuranceNumber, `${label}.insuranceNumber`, env)
  if (series === undefined && number === undefined) return { series: '', number: '' }
  if (
    typeof series !== 'string' ||
    !/^[A-Za-z]{2}$/.test(series) ||
    typeof number !== 'string' ||
    !/^\d{1,7}$/.test(number)
  ) {
    throw new ArgumentError(
      `${label}.insuranceSeries and ${label}.insuranceNumber must be given together: two letters and up to 7 digits`,
    )
  }
  return { series: series.toUpperCase(), number }
}

function insuredFrom(value: unknown, at: number, terms: Terms): Insured {
  const label = `people[${at}]`
  if (!isRecord(value))
    throw new ArgumentError(`${label} must be an object describing one insured person`)
  const personCode = referenced(value.personCode, `${label}.personCode`, terms.env)
  if (typeof personCode !== 'string' || !isPersonalCode(personCode)) {
    throw new ArgumentError(
      `${label}.personCode must be an 11-digit Lithuanian personal code with a valid check digit`,
    )
  }
  if (typeof value.secondPillar !== 'boolean') {
    throw new ArgumentError(
      `${label}.secondPillar must be true or false: whether the person accumulates in the II pillar`,
    )
  }
  const contract = contractFrom(value.contract, `${label}.contract`)
  const income = incomeFrom(value.income, `${label}.income`)
  const basis =
    employeeBasis(terms.rates, value.secondPillar) +
    employerBasis(terms.rates, contract, terms.group)
  return {
    personCode,
    firstName: text(value.firstName, `${label}.firstName`, true),
    lastName: text(value.lastName, `${label}.lastName`, true),
    ...insuranceFrom(value, label, terms.env),
    income,
    basis,
    contributions: share(income, basis),
  }
}

function peopleFrom(value: unknown, terms: Terms): Insured[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_PEOPLE) {
    throw new ArgumentError(`people must list from 1 to ${MAX_PEOPLE} insured persons`)
  }
  const people = value.map((person, at) => insuredFrom(person, at, terms))
  const seen = new Set<string>()
  for (const [at, person] of people.entries()) {
    if (seen.has(person.personCode)) {
      throw new ArgumentError(
        `people[${at}] must be listed once: the same personal code is already listed`,
      )
    }
    seen.add(person.personCode)
  }
  return people
}

/** When a draft is made: the day, and the environment its `$env:` values are read from. */
export type Drafting = { day: string; env: Environment }

/** A sodra_sam_draft call's notice, as drafted then; nothing sent is repeated in an error. */
export function samFrom(args: Record<string, unknown>, drafting: Drafting): Sam {
  const { day, env } = drafting
  const period = typeof args.period === 'string' ? PERIOD.exec(args.period) : null
  if (period === null) throw new ArgumentError('period must be the month reported, as YYYY-MM')
  const [year, month] = [Number(period[1]), Number(period[2])]
  if (period[0] >= day.slice(0, 7)) {
    throw new ArgumentError(
      'period must be a month that has ended: Sodra takes a SAM only after its calendar month ends (EDAS error ' +
        'C2579), so draft it from the 1st of the next month',
    )
  }
  const rates = ratesFrom(year)
  const group = groupFrom(args.accidentGroup)
  return {
    year,
    month,
    insurer: insurerFrom(args.insurer),
    people: peopleFrom(args.people, { rates, group, env }),
    day,
  }
}
