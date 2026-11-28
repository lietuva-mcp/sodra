import { inline, labelled, MISSING, sourceLine, table } from '#markdown'
import type { Debt } from '#sodra/debt'
import { type Employer, LICENCE, SOURCE } from '#sodra/employer'

/** A figure as Sodra gives it, or missing where Sodra withholds it. */
function figure(value: number | null): string {
  return value === null ? MISSING : String(value)
}

function debt(owed: Debt | null): string {
  if (owed === null) return 'Sodra has published no debt for its latest month.'
  return [
    labelled('As of', owed.as_of),
    labelled('Owed (EUR)', String(owed.owed)),
    labelled('Deferred (EUR)', figure(owed.deferred)),
  ].join('\n')
}

/** sodra_employer's answer: the employer, its months a row each, its debt, then Sodra and its page credited. */
export function employerMarkdown(employer: Employer, read: string): string {
  const months = employer.months.map((m) => [
    m.month,
    String(m.insured),
    figure(m.average_wage),
    String(m.insured_ii),
    figure(m.average_wage_ii),
    figure(m.contributions),
  ])
  return [
    `## ${inline(employer.name)} (${employer.code})`,
    '### Employer',
    [
      labelled('Municipality', employer.municipality),
      labelled('EVRK code', employer.activity?.code ?? ''),
      labelled('Economic activity', employer.activity?.name ?? ''),
    ].join('\n'),
    '### Months',
    table(
      [
        'Month',
        'Insured',
        'Average wage (EUR)',
        'Insured II',
        'Average wage II (EUR)',
        'Contributions (EUR)',
      ],
      months,
    ),
    '### Debt',
    debt(employer.debt),
    sourceLine({ name: `${SOURCE}: ${employer.page}`, licence: LICENCE }, read),
  ].join('\n\n')
}
