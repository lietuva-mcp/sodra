import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { rowsOf } from '#test/answer'
import { closeWorlds, quick } from '#test/world'

afterEach(closeWorlds)

/** An ordinary employee: NPD at this employer, no II pillar, indefinite contract, group I, floor not applying. */
const ORDINARY = {
  year: 2026,
  npd: true,
  secondPillar: false,
  contract: 'indefinite',
  accidentGroup: 1,
  floor: false,
}

/** One table's rows as label → value. */
function lines(answer: string, part: string): Map<string, string> {
  return new Map(rowsOf(answer, part).map(([label, value]) => [label ?? '', value ?? '']))
}

async function pay(args: Record<string, unknown>) {
  const { client } = await quick()
  const answer = await client.call('sodra_payroll', { ...ORDINARY, ...args })
  assert.equal(answer.isError, false, answer.text)
  return answer.text
}

test('the minimum wage nets 846.96, as the ministry says it nets 846, with every line', async () => {
  const text = await pay({ gross: 1153 })
  assert.ok(text.startsWith('## Pay in 2026: 1153.00 EUR gross\n'), text)
  const employee = lines(text, 'Employee')
  assert.equal(employee.get('Gross pay'), '1153.00')
  assert.equal(employee.get('VSD, social insurance (12.52 %)'), '144.36')
  assert.equal(employee.get('PSD, health insurance (6.98 %)'), '80.48')
  assert.equal(employee.get('II pillar pension accumulation'), '—')
  assert.equal(employee.get('NPD, tax-exempt amount'), '747.00')
  assert.equal(employee.get('GPM, income tax (20.00 %)'), '81.20')
  assert.equal(employee.get('Net pay'), '846.96')
})

test("the employer's part is what Sodra charges at the whole rate less the employee's", async () => {
  const text = await pay({ gross: 1153 })
  const employer = lines(text, 'Employer')
  assert.equal(employer.get('Contributions (1.77 %)'), '20.40')
  assert.equal(employer.get('Cost of the pay'), '1173.40')
  const sodra = lines(text, 'Payments')
  assert.equal(sodra.get('Sodra, code 252, at 21.27 % on 1153.00'), '245.24')
  assert.equal(sodra.get('VMI, code 1311 (GPM)'), '81.20')
})

for (const [gross, npd] of [
  [1300, '674.97'],
  [1600, '527.97'],
  [1210, '719.07'],
] as const) {
  test(`NPD on ${gross} EUR is ${npd}, as VMI's 2026 examples give it`, async () => {
    const text = await pay({ gross })
    assert.equal(lines(text, 'Employee').get('NPD, tax-exempt amount'), npd)
  })
}

test('2000 EUR gross nets 1276.39', async () => {
  const employee = lines(await pay({ gross: 2000 }), 'Employee')
  assert.equal(employee.get('NPD, tax-exempt amount'), '331.97')
  assert.equal(employee.get('GPM, income tax (20.00 %)'), '333.61')
  assert.equal(employee.get('Net pay'), '1276.39')
})

test('NPD runs out above 2677.49 EUR', async () => {
  const employee = lines(await pay({ gross: 3000 }), 'Employee')
  assert.equal(employee.get('NPD, tax-exempt amount'), '0.00')
  assert.equal(employee.get('GPM, income tax (20.00 %)'), '600.00')
})

test('one hour at the minimum hourly wage, NPD taken elsewhere, nets 4.27 and costs Sodra 1.50', async () => {
  const text = await pay({ gross: 7.05, npd: false })
  const employee = lines(text, 'Employee')
  assert.equal(employee.get('NPD, tax-exempt amount'), '—')
  assert.equal(employee.get('GPM, income tax (20.00 %)'), '1.41')
  assert.equal(employee.get('Net pay'), '4.27')
  assert.equal(lines(text, 'Payments').get('Sodra, code 252, at 21.27 % on 7.05'), '1.50')
})

test('the II pillar adds 3 % to the employee and to the whole rate', async () => {
  const text = await pay({ gross: 1153, secondPillar: true })
  assert.equal(lines(text, 'Employee').get('II pillar pension accumulation (3.00 %)'), '34.59')
  assert.ok(lines(text, 'Payments').has('Sodra, code 252, at 24.27 % on 1153.00'))
})

test('a fixed-term contract and accident group IV raise the employer rate', async () => {
  const text = await pay({ gross: 2000, contract: 'fixed-term', accidentGroup: 4 })
  assert.equal(lines(text, 'Employer').get('Contributions (3.75 %)'), '75.00')
})

test('below the MMA with the floor, Sodra is paid on the MMA and the employer pays the difference', async () => {
  const text = await pay({ gross: 500, floor: true })
  const employee = lines(text, 'Employee')
  assert.equal(employee.get('VSD, social insurance (12.52 %)'), '62.60')
  assert.equal(employee.get('PSD, health insurance (6.98 %)'), '34.90')
  const sodra = lines(text, 'Payments')
  assert.equal(sodra.get('Sodra, code 252, at 21.27 % on 1153.00'), '245.24')
  const employer = lines(text, 'Employer')
  assert.equal(employer.get('Contributions (1.77 %)'), '147.74')
  assert.match(text, /contributions are due on at least the MMA, 1153\.00/)
})

test('a net pay is worked back to the least gross that pays it: a cent less nets a cent less', async () => {
  const text = await pay({ net: 846.96 })
  assert.ok(text.startsWith('## Pay in 2026: 1152.99 EUR gross\n'), text)
  assert.equal(lines(text, 'Employee').get('Net pay'), '846.96')
  const less = await pay({ gross: 1152.98 })
  assert.equal(lines(less, 'Employee').get('Net pay'), '846.95')
})

test('2025 has its own MMA and NPD', async () => {
  const text = await pay({ year: 2025, gross: 1038 })
  assert.equal(lines(text, 'Employee').get('Net pay'), '777.39')
})

test('the answer says when Sodra and VMI are due, GPM by the day the pay is paid out', async () => {
  const text = await pay({ gross: 1153 })
  assert.match(text, /\*\*Due:\*\* the SAM and the contributions by the 15th of the next month\./)
  assert.match(
    text,
    /by that month's 15th for pay paid out on the 1st to 15th, by its last day for pay paid out later/,
  )
})

test('the answer credits the published rates it used', async () => {
  const text = await pay({ gross: 1153 })
  assert.match(text, /_Source: Sodra and VMI, the 2026 rates published at https:\/\/sodra\.lt\//)
})

for (const [why, args] of [
  ['a year not in the table', { year: 2019, gross: 1000 }],
  ['both gross and net', { gross: 1000, net: 800 }],
  ['neither gross nor net', {}],
  ['more than cents', { gross: 1000.001 }],
  ['a negative pay', { gross: -1 }],
  ['an accident group that does not exist', { gross: 1000, accidentGroup: 5 }],
  ['a contract kind that does not exist', { gross: 1000, contract: 'casual' }],
  ['npd missing', { gross: 1000, npd: undefined }],
] as const) {
  test(`${why} is refused, saying what is expected`, async () => {
    const { client } = await quick()
    const answer = await client.call('sodra_payroll', { ...ORDINARY, ...args })
    assert.equal(answer.isError, true, answer.text)
    assert.match(answer.text, /must/)
  })
}
