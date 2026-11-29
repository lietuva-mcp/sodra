import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, test } from 'node:test'
import { today } from '#markdown'
import { rowsOf } from '#test/answer'
import { DRAFT_ID, EDAS_PASSWORD, EDAS_USER } from '#test/fake-edas'
import { closeWorlds, quick, signedIn, TEST_PACE_MS, world } from '#test/world'

afterEach(closeWorlds)

/** EDAS's own SAM, downloaded from a real account's drafts and made up throughout: what Sodra itself writes. */
const FROM_EDAS = readFileSync(
  new URL('../../fixtures/edas/sam-from-edas.ffdata', import.meta.url),
  'utf8',
)

const PERSON = '38001010009'

const INSURER = {
  name: 'UAB Pavyzdys',
  code: '1234567',
  companyCode: '300000000',
  phone: '+37060000000',
  address: 'Pavyzdžio g. 1, Vilnius, LT-01100',
  manager: 'Vardenis Pavardenis',
  preparer: 'Vardenis Pavardenis',
}

function person(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    personCode: PERSON,
    firstName: 'Vardenis',
    lastName: 'Pavardenis',
    income: 7.05,
    secondPillar: false,
    contract: 'indefinite',
    insuranceSeries: 'AA',
    insuranceNumber: '1234567',
    ...overrides,
  }
}

function sam(people: Record<string, unknown>[]): Record<string, unknown> {
  return { period: '2026-10', insurer: INSURER, accidentGroup: 1, people }
}

type Page = { name: string; fields: Map<string, string> }

/** An FFDATA file's pages, each its fields by name. */
function pagesOf(ffdata: string): Page[] {
  return [...ffdata.matchAll(/<Page PageDefName="([^"]+)" PageNumber="\d+">(.*?)<\/Page>/gs)].map(
    ([, name, body]) => ({
      name: name ?? '',
      fields: new Map(
        [...(body ?? '').matchAll(/<Field Name="([^"]+)">([^<]*)<\/Field>/g)].map(([, n, v]) => [
          n ?? '',
          v ?? '',
        ]),
      ),
    }),
  )
}

/** The fields Sodra fills on the day, which a draft made another day differs in. */
const DATED = new Set(['DocDate'])

test("a one-person SAM is the very file EDAS itself writes, field for field, but for the day's date", async () => {
  const { client, edas } = await signedIn()
  const answer = await client.call('sodra_sam_draft', sam([person()]))
  assert.equal(answer.isError, false, answer.text)
  const ours = pagesOf(edas.uploads[0] ?? '')
  const theirs = pagesOf(FROM_EDAS)
  assert.deepEqual(
    ours.map((page) => page.name),
    theirs.map((page) => page.name),
  )
  for (const [at, page] of theirs.entries()) {
    const mine = ours[at]?.fields ?? new Map()
    assert.deepEqual([...mine.keys()].sort(), [...page.fields.keys()].sort(), page.name)
    for (const [name, value] of page.fields) {
      if (!DATED.has(name)) assert.equal(mine.get(name), value, `${page.name} ${name}`)
    }
    assert.equal(mine.get('DocDate'), today())
  }
})

test('the file is FFDATA as Sodra describes it: its form, its page groups, a count for every list', async () => {
  const { client, edas } = await signedIn()
  await client.call('sodra_sam_draft', sam([person()]))
  const file = edas.uploads[0] ?? ''
  assert.match(
    file,
    /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<FFData Version="1" CreatedByApp="lietuva-mcp-sodra \d+\.\d+\.\d+" CreatedByLogin="lietuva-mcp" CreatedOn="\d{4}-\d{2}-\d{2}">/,
  )
  assert.match(file, /<Form FormDefId="\{963BF380-47C3-4B69-A7F7-1B4593572CFE\}" FormLocation="">/)
  assert.match(
    file,
    /<DocumentPages><Group Name="Forma"><ListPages><ListPage>SAM<\/ListPage><\/ListPages><Group Name="Priedas SAM3SD"><ListPages><ListPage>SAM3SD<\/ListPage><\/ListPages><\/Group><\/Group><\/DocumentPages>/,
  )
  assert.match(file, /<Pages Count="2">/)
  assert.match(file, /<Page PageDefName="SAM" PageNumber="1"><Fields Count="27">/)
  assert.match(file, /<Page PageDefName="SAM3SD" PageNumber="2"><Fields Count="63">/)
})

test('seven people take two appendix pages: six rows, then one, numbered on, each page summed', async () => {
  const { client, edas } = await signedIn()
  const people = Array.from({ length: 7 }, (_, at) =>
    person({
      income: 1000 + at,
      insuranceSeries: undefined,
      insuranceNumber: undefined,
      personCode: PERSON,
      firstName: `Vardenis${at}`,
    }),
  )
  // Seven people with one code would be one person seven times: give each its own valid code.
  const codes = [
    '38001010009',
    '38001010015',
    '38001010020',
    '38001010031',
    '38001010042',
    '38001010053',
    '38001010064',
  ]
  for (const [at, code] of codes.entries()) Object.assign(people[at] ?? {}, { personCode: code })
  const answer = await client.call('sodra_sam_draft', sam(people))
  assert.equal(answer.isError, false, answer.text)
  const [title, first, second] = pagesOf(edas.uploads[0] ?? '')
  assert.equal(title?.fields.get('Apdx2PageCount'), '2')
  assert.equal(title?.fields.get('ApdxPageCountTotal'), '2')
  assert.equal(title?.fields.get('Apdx2PersonCount'), '7')
  assert.equal(title?.fields.get('Apdx2InsIncomeSum'), '7021,00')
  assert.equal(first?.fields.get('PageNumber'), '1')
  assert.equal(first?.fields.get('PageTotal'), '2')
  assert.equal(first?.fields.get('RowNumber_6'), '6')
  assert.equal(first?.fields.get('InsIncomePage'), '6015,00')
  assert.equal(second?.fields.get('PageNumber'), '2')
  assert.equal(second?.fields.get('RowNumber_1'), '7')
  assert.equal(second?.fields.get('RowNumber_2'), '')
  assert.equal(second?.fields.get('InsIncomePage'), '1006,00')
  // Each row's contributions rounded on their own, and the totals the sums of the rounded rows.
  const rows = [first, second].flatMap((page) =>
    [1, 2, 3, 4, 5, 6].map((i) => page?.fields.get(`PaymentSum_${i}`) ?? '').filter(Boolean),
  )
  const total = rows.map((v) => Number(v.replace(',', ''))).reduce((a, b) => a + b)
  assert.equal(
    title?.fields.get('Apdx2PaymentSum'),
    `${Math.floor(total / 100)},${String(total % 100).padStart(2, '0')}`,
  )
  assert.equal(rows.length, 7)
})

test('each row has its own rate: the II pillar and a fixed-term contract raise it', async () => {
  const { client, edas } = await signedIn()
  await client.call(
    'sodra_sam_draft',
    sam([person({ income: 1000, secondPillar: true, contract: 'fixed-term' })]),
  )
  const [, appendix] = pagesOf(edas.uploads[0] ?? '')
  assert.equal(appendix?.fields.get('TaxRate_1'), '24,99')
  assert.equal(appendix?.fields.get('PaymentSum_1'), '249,90')
})

test('the answer gives the totals, a row per person without a personal code, the link and the id', async () => {
  const { client } = await signedIn()
  const answer = await client.call('sodra_sam_draft', sam([person()]))
  assert.ok(
    answer.text.startsWith(
      [
        '## SAM 2026-10, a draft in Sodra',
        '',
        '**Insurer:** UAB PAVYZDYS (1234567)',
        '**Insured:** 1',
        '**Income (EUR):** 7.05',
        '**Contributions (EUR):** 1.50',
        `**Draft id:** ${DRAFT_ID}`,
        '**Sign it in EDAS:** https://draudejai.sodra.lt/esd-forms/frm_sam_07/pgdf_0_ed.do?&action=browse&mode=edit&storage=drf&frm_rec_id=75931651&edas_sid=0123456789ABCDEF0123456789ABCDEF01234567',
      ].join('\n'),
    ),
    answer.text,
  )
  assert.deepEqual(rowsOf(answer.text, 'Insured'), [
    ['1', 'VARDENIS PAVARDENIS', '7.05', '21.27 %', '1.50'],
  ])
  assert.match(answer.text, /Nothing is submitted/)
  assert.equal(answer.text.includes(PERSON), false)
  assert.doesNotMatch(answer.text, /\bAA\b/, 'the social insurance number was repeated')
})

test('the draft is named for its form and period', async () => {
  const { client, edas } = await signedIn()
  await client.call('sodra_sam_draft', sam([person()]))
  assert.match(edas.envelopes[0] ?? '', /<fileName>SAM 2026-10<\/fileName>/)
})

for (const [why, args] of [
  ['a personal code with a wrong check digit', sam([person({ personCode: '38001010008' })])],
  ['a personal code of ten digits', sam([person({ personCode: '3800101000' })])],
  ['one person twice', sam([person(), person()])],
  ['no people', sam([])],
  ['a period that is no month', { ...sam([person()]), period: '2026-13' }],
  ['a period of a year without rates', { ...sam([person()]), period: '2019-05' }],
  [
    'an insurer code of six digits',
    { ...sam([person()]), insurer: { ...INSURER, code: '123456' } },
  ],
  ['an income with more than cents', sam([person({ income: 7.051 })])],
  ['a series without its number', sam([person({ insuranceNumber: undefined })])],
] as const) {
  test(`${why} is refused before Sodra is asked, and no personal code is repeated`, async () => {
    const { client, edas } = await signedIn()
    const answer = await client.call('sodra_sam_draft', args)
    assert.equal(answer.isError, true, answer.text)
    assert.match(answer.text, /must/)
    assert.doesNotMatch(answer.text, /\d{10,11}/)
    assert.equal(edas.envelopes.length, 0)
  })
}

test('without an EDAS account a draft is refused for that first, before its arguments are read', async () => {
  const { client } = await quick()
  const answer = await client.call('sodra_sam_draft', sam([person({ personCode: '1' })]))
  assert.equal(answer.isError, true)
  assert.match(answer.text, /no EDAS account/)
  assert.doesNotMatch(answer.text, /personCode/)
})

test('after Sodra refused the account, a draft is refused for that first, before its arguments are read', async () => {
  const { client, edas } = await world(TEST_PACE_MS, {
    SODRA_USER: EDAS_USER,
    SODRA_PASSWORD: 'Neteisingas-1!',
  })
  await client.call('sodra_forms', {})
  const answer = await client.call('sodra_sam_draft', {})
  assert.match(answer.text, /not sent to Sodra/)
  assert.equal(edas.envelopes.length, 1)
})

test("the current month's SAM is refused before Sodra is asked: Sodra takes one only after its month ends", async () => {
  const { client, edas } = await signedIn()
  const answer = await client.call('sodra_sam_draft', {
    ...sam([person()]),
    period: today().slice(0, 7),
  })
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /period must be a month that has ended/)
  assert.match(answer.text, /C2579/)
  assert.equal(edas.envelopes.length, 0)
})

test('a personal code and social insurance number named as $env: variables are read from the server environment', async () => {
  const { client, edas } = await world(TEST_PACE_MS, {
    SODRA_USER: EDAS_USER,
    SODRA_PASSWORD: EDAS_PASSWORD,
    WORKER_CODE: PERSON,
    WORKER_SERIES: 'AA',
    WORKER_NUMBER: '1234567',
  })
  const answer = await client.call(
    'sodra_sam_draft',
    sam([
      person({
        personCode: '$env:WORKER_CODE',
        insuranceSeries: '$env:WORKER_SERIES',
        insuranceNumber: '$env:WORKER_NUMBER',
      }),
    ]),
  )
  assert.equal(answer.isError, false, answer.text)
  const [, appendix] = pagesOf(edas.uploads[0] ?? '')
  assert.equal(appendix?.fields.get('PersonCode_1'), PERSON)
  assert.equal(appendix?.fields.get('InsuranceSeries_1'), 'AA')
  assert.equal(appendix?.fields.get('InsuranceNumber_1'), '1234567')
  assert.equal(answer.text.includes(PERSON), false)
})

test('an $env: variable that is not set is refused by its name, before Sodra is asked', async () => {
  const { client, edas } = await signedIn()
  const answer = await client.call(
    'sodra_sam_draft',
    sam([person({ personCode: '$env:NO_SUCH_CODE' })]),
  )
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /environment variable NO_SUCH_CODE, which is not set/)
  assert.equal(edas.envelopes.length, 0)
})

test('an $env: variable may not name the account itself', async () => {
  const { client, edas } = await signedIn()
  const answer = await client.call(
    'sodra_sam_draft',
    sam([person({ firstName: 'x', personCode: '$env:SODRA_PASSWORD' })]),
  )
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /must/)
  assert.equal(answer.text.includes(EDAS_PASSWORD), false)
  assert.equal(edas.envelopes.length, 0)
})
