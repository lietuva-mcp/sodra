import { labelled, MISSING, sourceLine, table } from '#markdown'
import { euros, percent } from '#payroll/money'
import type { Payslip, Terms } from '#payroll/payroll'

function amount(cents: number | null): string {
  return cents === null ? MISSING : euros(cents)
}

function employee(slip: Payslip, terms: Terms): string {
  const { rates } = terms
  const social = rates.employee.pension + rates.employee.sickness + rates.employee.maternity
  const pillar =
    slip.pillar === null
      ? 'II pillar pension accumulation'
      : `II pillar pension accumulation (${percent(rates.employee.secondPillar)})`
  return table(
    ['Line', 'EUR'],
    [
      ['Gross pay', euros(slip.gross)],
      [`VSD, social insurance (${percent(social)})`, euros(slip.social)],
      [`PSD, health insurance (${percent(rates.employee.health)})`, euros(slip.health)],
      [pillar, amount(slip.pillar)],
      ['NPD, tax-exempt amount', amount(slip.npd)],
      [`GPM, income tax (${percent(rates.incomeTax)})`, euros(slip.incomeTax)],
      ['Net pay', euros(slip.net)],
    ],
  )
}

function employer(slip: Payslip): string {
  return table(
    ['Line', 'EUR'],
    [
      [`Contributions (${percent(slip.employerBasis)})`, euros(slip.employer)],
      ['Cost of the pay', euros(slip.gross + slip.employer)],
    ],
  )
}

function payments(slip: Payslip): string {
  return table(
    ['To', 'EUR'],
    [
      [
        `Sodra, code 252, at ${percent(slip.wholeBasis)} on ${euros(slip.base)}`,
        euros(slip.contributions),
      ],
      ['VMI, code 1311 (GPM)', euros(slip.incomeTax)],
    ],
  )
}

/** What the answer says beside the figures: the floor where it raised the base, and what is settled elsewhere. */
function notes(slip: Payslip, terms: Terms): string {
  const said = [
    labelled(
      'Due',
      'the SAM and the contributions by the 15th of the next month. GPM goes to VMI in the month the pay is ' +
        "paid out: by that month's 15th for pay paid out on the 1st to 15th, by its last day for pay paid out " +
        'later; the GPM313 by the 15th of the month after',
    ),
  ]
  if (slip.base > slip.gross) {
    said.push(
      labelled(
        'Floor',
        `contributions are due on at least the MMA, ${euros(slip.base)}: the employer pays both parts on the ` +
          `${euros(slip.base - slip.gross)} difference`,
      ),
    )
  }
  said.push(
    labelled(
      'GPM',
      'withheld at 20 % after the NPD; income above 36 average wages a year (25 %) or 60 (32 %) is settled in ' +
        `the annual return. The ${terms.rates.year} average wage (VDU) is ${euros(terms.rates.averageWage)}.`,
    ),
  )
  return said.join('\n')
}

/** sodra_payroll's answer: the employee's lines, the employer's, what goes to Sodra and VMI, and the sources. */
export function payslipMarkdown(slip: Payslip, terms: Terms, read: string): string {
  const { rates } = terms
  return [
    `## Pay in ${rates.year}: ${euros(slip.gross)} EUR gross`,
    '### Employee',
    employee(slip, terms),
    '### Employer',
    employer(slip),
    '### Payments',
    payments(slip),
    notes(slip, terms),
    sourceLine(
      {
        name: `Sodra and VMI, the ${rates.year} rates published at ${rates.sources.join(', ')}`,
        licence: 'public pages',
      },
      read,
    ),
  ].join('\n\n')
}
