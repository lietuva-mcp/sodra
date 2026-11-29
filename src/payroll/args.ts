import { ArgumentError } from '#errors/argument-error'
import { centsOf, hasCents } from '#payroll/money'
import type { Terms } from '#payroll/payroll'
import {
  ACCIDENT_GROUPS,
  type AccidentGroup,
  Contract,
  RATES,
  type Rates,
  YEARS,
} from '#payroll/rates'

/** Past any monthly pay anyone is asked about: a guard on a mistyped amount, not a rule of Sodra's. */
export const MAX_PAY = 1_000_000

/** What sodra_payroll is asked: the terms, and a gross or a net in cents. */
export type PayQuestion = { terms: Terms; gross: number | null; net: number | null }

function flag(args: Record<string, unknown>, name: string, means: string): boolean {
  const value = args[name]
  if (typeof value !== 'boolean') throw new ArgumentError(`${name} must be true or false: ${means}`)
  return value
}

/** A euro amount of at most two decimals, from 0 to MAX_PAY, in cents; null where it was not sent. */
export function amountFrom(args: Record<string, unknown>, name: string): number | null {
  const value = args[name]
  if (value === undefined) return null
  if (typeof value !== 'number' || !hasCents(value) || value < 0 || value > MAX_PAY) {
    throw new ArgumentError(
      `${name} must be an amount in euros, at most two decimals, 0 to ${MAX_PAY}`,
    )
  }
  return centsOf(value)
}

export function contractFrom(value: unknown, name: string): Contract {
  if (value === Contract.indefinite || value === Contract.fixedTerm) return value
  throw new ArgumentError(
    `${name} must be "indefinite" or "fixed-term" (the employment contract's kind)`,
  )
}

export function groupFrom(value: unknown): AccidentGroup {
  const group = ACCIDENT_GROUPS.find((g) => g === value)
  if (group === undefined) {
    throw new ArgumentError(
      "accidentGroup must be 1, 2, 3 or 4: the employer's accidents at work group, 1 for most offices",
    )
  }
  return group
}

/** The rates of the year asked about; a year this server has none for is refused. */
export function ratesFrom(value: unknown): Rates {
  const rates = typeof value === 'number' ? RATES[value] : undefined
  if (rates === undefined) {
    throw new ArgumentError(
      `year must be one of ${YEARS.join(', ')}: this server has no rates for other years`,
    )
  }
  return rates
}

export function questionFrom(args: Record<string, unknown>): PayQuestion {
  const terms: Terms = {
    rates: ratesFrom(args.year),
    npd: flag(args, 'npd', 'whether this employer applies the NPD for the employee'),
    secondPillar: flag(args, 'secondPillar', 'whether the employee accumulates in the II pillar'),
    contract: contractFrom(args.contract, 'contract'),
    accidentGroup: groupFrom(args.accidentGroup),
    floor: flag(args, 'floor', 'whether contributions are due on at least the MMA'),
  }
  const gross = amountFrom(args, 'gross')
  const net = amountFrom(args, 'net')
  if ((gross === null) === (net === null)) {
    throw new ArgumentError('exactly one of gross and net must be given, in euros')
  }
  return { terms, gross, net }
}
