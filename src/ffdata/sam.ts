import type { Field, Made, Notice, Page } from '#ffdata/ffdata'
import { lithuanian } from '#payroll/money'

/**
 * The SAM notice, version 07 (Pranešimas apie apdraustuosius už ataskaitinį laikotarpį), as Sodra's structure
 * description and EDAS's own files write it: a title page, then the SAM3SD appendix, six insured to a page.
 */
export const SAM_FORM_DEF = '{963BF380-47C3-4B69-A7F7-1B4593572CFE}'
export const SAM_VERSION = '07'
export const ROWS_PER_PAGE = 6

/** The employer as the notice names it; a value it does not have is ''. */
export type Insurer = {
  name: string
  /** Draudėjo kodas: Sodra's 7-digit code for the employer. */
  code: string
  /** Juridinio asmens kodas: the 9-digit company code. */
  companyCode: string
  phone: string
  address: string
  manager: string
  preparer: string
}

/** One insured person's row: money in cents, the whole rate in hundredths of a percent. */
export type Insured = {
  personCode: string
  firstName: string
  lastName: string
  /** The social insurance number's series and number, or '' where the notice leaves them to Sodra. */
  series: string
  number: string
  income: number
  basis: number
  contributions: number
}

export type Sam = {
  year: number
  month: number
  insurer: Insurer
  people: readonly Insured[]
  day: string
}

/** Text as the form writes it: in capitals, as its fields turn what is typed into them. */
function capitals(text: string): string {
  return text.toLocaleUpperCase('lt-LT')
}

function sum(people: readonly Insured[], of: (person: Insured) => number): number {
  return people.reduce((total, person) => total + of(person), 0)
}

function title(sam: Sam, pages: number): Page {
  const { insurer, people } = sam
  const fields: Field[] = [
    ['FormCode', 'SAM'],
    ['FormVersion', SAM_VERSION],
    ['Apdx2PageCount', String(pages)],
    ['Apdx3PageCount', ''],
    ['ApdxPageCountTotal', String(pages)],
    ['InsurerName', capitals(insurer.name)],
    ['InsurerCode', insurer.code],
    ['JuridicalPersonCode', insurer.companyCode],
    ['InsurerPhone', insurer.phone],
    ['InsurerAddress', capitals(insurer.address)],
    ['DocDate', sam.day],
    ['DocNumber', ''],
    ['CycleYear', String(sam.year)],
    ['CycleMonth', String(sam.month)],
    ['RevisedDocument', '0'],
    ['RevisedCycleYear', ''],
    ['RevisedCycleMonth', ''],
    ['Appendixes2', '1'],
    ['Apdx2PersonCount', String(people.length)],
    ['Apdx2InsIncomeSum', lithuanian(sum(people, (p) => p.income))],
    ['Apdx2PaymentSum', lithuanian(sum(people, (p) => p.contributions))],
    ['Appendixes3', '0'],
    ['Apdx3PersonCount', ''],
    ['Apdx3InsIncomeSum', ''],
    ['Apdx3PaymentSum', ''],
    ['ManagerFullName', capitals(insurer.manager)],
    ['PreparatorDetails', capitals(insurer.preparer)],
  ]
  return { definition: 'SAM', fields }
}

/** One row's fields: the person's, or every one empty where the page has no one there. */
function row(index: number, person: Insured | undefined): Field[] {
  const value = (of: (p: Insured) => string) => (person === undefined ? '' : of(person))
  return [
    [`PersonCode_${index}`, value((p) => p.personCode)],
    [`InsuranceSeries_${index}`, value((p) => p.series)],
    [`InsuranceNumber_${index}`, value((p) => p.number)],
    [`InsIncomeSum_${index}`, value((p) => lithuanian(p.income))],
    [`TaxRate_${index}`, value((p) => lithuanian(p.basis))],
    [`PaymentSum_${index}`, value((p) => lithuanian(p.contributions))],
    [`PersonFirstName_${index}`, value((p) => capitals(p.firstName))],
    [`PersonLastName_${index}`, value((p) => capitals(p.lastName))],
  ]
}

function appendix(sam: Sam, number: number, pages: number): Page {
  const first = (number - 1) * ROWS_PER_PAGE
  const people = sam.people.slice(first, first + ROWS_PER_PAGE)
  const indexes = Array.from({ length: ROWS_PER_PAGE }, (_, at) => at + 1)
  const fields: Field[] = [
    ['FormCode', 'SAM3SD'],
    ['FormVersion', SAM_VERSION],
    ['PageNumber', String(number)],
    ['PageTotal', String(pages)],
    ['InsurerCode', sam.insurer.code],
    ['DocDate', sam.day],
    ['DocNumber', ''],
    ...indexes.map((i): Field => [`RowNumber_${i}`, i <= people.length ? String(first + i) : '']),
    ['InsIncomePage', lithuanian(sum(people, (p) => p.income))],
    ['PaymentPage', lithuanian(sum(people, (p) => p.contributions))],
    ...indexes.flatMap((i) => row(i, people[i - 1])),
  ]
  return { definition: 'SAM3SD', fields }
}

/** The SAM notice for its month's insured, ready to write as FFDATA. */
export function samNotice(sam: Sam, made: Made): Notice {
  const pages = Math.ceil(sam.people.length / ROWS_PER_PAGE)
  const appendices = Array.from({ length: pages }, (_, at) => appendix(sam, at + 1, pages))
  return {
    formDefId: SAM_FORM_DEF,
    group: {
      name: 'Forma',
      pages: ['SAM'],
      groups: appendices.map(() => ({ name: 'Priedas SAM3SD', pages: ['SAM3SD'], groups: [] })),
    },
    pages: [title(sam, pages), ...appendices],
    made,
  }
}
