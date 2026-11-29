import { share } from '#payroll/money'
import {
  type AccidentGroup,
  type Contract,
  employeeBasis,
  employerBasis,
  type Rates,
} from '#payroll/rates'

/** Who is paid and how: what sets each rate and amount. */
export type Terms = {
  rates: Rates
  /** The employee asked this employer to apply the NPD (it is applied at one employer only). */
  npd: boolean
  secondPillar: boolean
  contract: Contract
  accidentGroup: AccidentGroup
  /** Contributions are due on at least the MMA: no exception (another job, a pension, age 24 or under…) applies. */
  floor: boolean
}

/** One month's pay worked out, in cents; rates in hundredths of a percent. */
export type Payslip = {
  gross: number
  /** VSD withheld: pension, sickness and maternity insurance. */
  social: number
  /** PSD withheld. */
  health: number
  /** The II pillar's accumulation withheld, or null for one who does not accumulate. */
  pillar: number | null
  /** The NPD applied, or null where the employee takes it elsewhere. */
  npd: number | null
  incomeTax: number
  net: number
  /** The income contributions are calculated on: the pay, or the MMA where the floor raises it. */
  base: number
  /** Everything Sodra is paid for the month, at the whole rate on the base, as the SAM reports it. */
  contributions: number
  /** The employer's part of it: what Sodra is paid less what was withheld from the pay. */
  employer: number
  employeeBasis: number
  employerBasis: number
  wholeBasis: number
}

/** One month's pay on a gross, in cents. */
export function payslip(gross: number, terms: Terms): Payslip {
  const { rates } = terms
  const employee = employeeBasis(rates, terms.secondPillar)
  const employer = employerBasis(rates, terms.contract, terms.accidentGroup)
  const withheld = share(gross, employee)
  const pension = rates.employee.pension + rates.employee.sickness + rates.employee.maternity
  const social = share(gross, pension)
  const pillar = terms.secondPillar ? share(gross, rates.employee.secondPillar) : null
  const npd = terms.npd ? Math.min(gross, rates.npd(gross)) : null
  const incomeTax = share(gross - (npd ?? 0), rates.incomeTax)
  const base = terms.floor ? Math.max(gross, rates.minimumMonthlyWage) : gross
  const contributions = share(base, employee + employer)
  return {
    gross,
    social,
    health: withheld - social - (pillar ?? 0),
    pillar,
    npd,
    incomeTax,
    net: gross - withheld - incomeTax,
    base,
    contributions,
    employer: contributions - withheld,
    employeeBasis: employee,
    employerBasis: employer,
    wholeBasis: employee + employer,
  }
}

/** Past any monthly pay: a search for a net stops here. */
const MAX_GROSS = 100_000_000

/** The least gross, in cents, whose net is at least net; null where no pay up to MAX_GROSS reaches it. */
export function grossFor(net: number, terms: Terms): number | null {
  if (payslip(MAX_GROSS, terms).net < net) return null
  let low = 0
  let high = MAX_GROSS
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (payslip(middle, terms).net >= net) high = middle
    else low = middle + 1
  }
  return low
}
