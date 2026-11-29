import { share } from '#payroll/money'

/** How an employment contract runs, which sets the employer's unemployment insurance rate. */
export const Contract = { indefinite: 'indefinite', fixedTerm: 'fixed-term' } as const
export type Contract = (typeof Contract)[keyof typeof Contract]

/** The employer's group for accidents at work insurance, by its activity's risk; most offices are group I. */
export const ACCIDENT_GROUPS = [1, 2, 3, 4] as const
export type AccidentGroup = (typeof ACCIDENT_GROUPS)[number]

/**
 * One year's figures for an employee's monthly pay: money in cents, rates in hundredths of a percent. Each comes
 * from the pages in sources; a year not listed here is not worked out.
 */
export type Rates = {
  year: number
  /** Minimalioji mėnesinė alga (MMA). */
  minimumMonthlyWage: number
  minimumHourlyWage: number
  /** Vidutinis darbo užmokestis (VDU) the year's insured income and tax bands are counted in. */
  averageWage: number
  /** The employee's: VSD (pension, sickness, maternity), PSD, and the II pillar's accumulation. */
  employee: {
    pension: number
    sickness: number
    maternity: number
    health: number
    secondPillar: number
  }
  /** The employer's: unemployment by contract, accidents at work by group, guarantee and long-term funds. */
  employer: {
    unemployment: Record<Contract, number>
    accidents: Record<AccidentGroup, number>
    guaranteeFund: number
    longTermFund: number
  }
  /** GPM on a monthly employment payout, withheld at 20 %; higher bands are settled in the annual return. */
  incomeTax: number
  /** The month's tax-exempt amount (NPD) on a gross pay, both in cents. */
  npd: (gross: number) => number
  sources: readonly string[]
}

const NPD = 74_700

/** 2026: 747 EUR up to the MMA, then 0.49 less per euro above it, to nothing (GPMĮ 20 str., VMI). */
function npd2026(gross: number): number {
  if (gross <= 115_300) return NPD
  return Math.max(0, NPD - share(gross - 115_300, 4900))
}

/** 2025: 747 EUR up to the MMA, then 0.49 less per euro to 2387.29, then 400 − 0.18 × (pay − 642), to nothing. */
function npd2025(gross: number): number {
  if (gross <= 103_800) return NPD
  if (gross <= 238_729) return NPD - share(gross - 103_800, 4900)
  return Math.max(0, 40_000 - share(gross - 64_200, 1800))
}

const EMPLOYEE = { pension: 872, sickness: 199, maternity: 181, health: 698, secondPillar: 300 }

export const RATES: Readonly<Record<number, Rates>> = {
  2026: {
    year: 2026,
    minimumMonthlyWage: 115_300,
    minimumHourlyWage: 705,
    averageWage: 231_215,
    employee: EMPLOYEE,
    employer: {
      unemployment: { indefinite: 131, 'fixed-term': 203 },
      accidents: { 1: 14, 2: 49, 3: 70, 4: 140 },
      guaranteeFund: 16,
      longTermFund: 16,
    },
    incomeTax: 2000,
    npd: npd2026,
    sources: [
      'https://sodra.lt/nuo-2026-m-sausio-1-d-taikomi-sodros-imoku-tarifai-turintiems-samdomu-darbuotoju',
      'https://sodra.lt/imoku-tarifai/imoku-tarifai-taikomi-uz-samdomus-darbuotojus',
      'https://www.vmi.lt/evmi/npd-pnpd-taikymas-20-str.-1',
      'https://www.vmi.lt/evmi/5725',
    ],
  },
  2025: {
    year: 2025,
    minimumMonthlyWage: 103_800,
    minimumHourlyWage: 635,
    averageWage: 210_888,
    employee: EMPLOYEE,
    employer: {
      unemployment: { indefinite: 131, 'fixed-term': 203 },
      accidents: { 1: 14, 2: 43, 3: 70, 4: 140 },
      guaranteeFund: 16,
      longTermFund: 16,
    },
    incomeTax: 2000,
    npd: npd2025,
    sources: [
      'https://sodra.lt/imoku-tarifai/imoku-tarifai-taikomi-uz-samdomus-darbuotojus',
      'https://www.vmi.lt/evmi/npd-pnpd-taikymas-20-str.-1',
      'https://www.vmi.lt/evmi/gyventoju-pajamu-mokestis2',
    ],
  },
}

/** The years this server can work pay out for, oldest first. */
export const YEARS = Object.keys(RATES).map(Number).sort()

/** The employee's whole rate: VSD and PSD, with the II pillar's 3 % for one who accumulates. */
export function employeeBasis(rates: Rates, secondPillar: boolean): number {
  const { pension, sickness, maternity, health } = rates.employee
  return pension + sickness + maternity + health + (secondPillar ? rates.employee.secondPillar : 0)
}

/** The employer's whole rate for one person: unemployment, accidents at work, the guarantee and long-term funds. */
export function employerBasis(rates: Rates, contract: Contract, group: AccidentGroup): number {
  const { unemployment, accidents, guaranteeFund, longTermFund } = rates.employer
  return unemployment[contract] + accidents[group] + guaranteeFund + longTermFund
}
