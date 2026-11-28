import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import {
  BRANCH,
  closeWorlds,
  DAYS,
  DEFERRING,
  MONTHLY,
  quick,
  RAILWAYS,
  SMALL,
  TELIA,
  UNKNOWN,
} from '#test/world'

afterEach(closeWorlds)

type Month = Record<string, unknown> & { month: string }

test("an employer's latest 12 months are answered newest first, with its debt and their source", async () => {
  const { client, site } = await quick()
  const answer = await client.call('sodra_employer', { code: TELIA })
  assert.equal(answer.isError, false, answer.text)
  const { months, ...rest } = answer.json
  assert.deepEqual(rest, {
    code: TELIA,
    name: 'TELIA LIETUVA, AB',
    municipality: 'Vilniaus m. sav.',
    activity: {
      code: '63.10.00',
      name: 'Kompiuterijos infrastruktūros, duomenų apdorojimo, interneto serverių paslaugų (prieglobos) ir susijusi veikla',
    },
    debt: { as_of: '2026-10-31', owed: 0, deferred: 0 },
    source: `Valstybinio socialinio draudimo fondo valdyba (Sodra), Atviri įmonių duomenys: ${site.origin}/imones/detaliai/index.html?code=42307`,
  })
  const listed = months as Month[]
  assert.deepEqual(
    listed.map((month) => month.month),
    [
      '2026-10',
      '2026-09',
      '2026-08',
      '2026-07',
      '2026-06',
      '2026-05',
      '2026-04',
      '2026-03',
      '2026-02',
      '2026-01',
      '2025-12',
      '2025-11',
    ],
  )
  assert.deepEqual(listed[0], {
    month: '2026-10',
    insured: 1571,
    average_wage: 4033.26,
    insured_ii: 0,
    average_wage_ii: null,
    contributions: 1409900.32,
  })
})

test("Sodra is asked for the employer's months, then its debt and deferred debt in the latest month", async () => {
  const { client, site } = await quick()
  await client.call('sodra_employer', { code: TELIA })
  assert.deepEqual(
    site.seen.map((url) => `${url.pathname}${url.search}`),
    [
      `${MONTHLY}?format=json&jarCodes=${TELIA}`,
      `${DAYS}?measureCode=DEBT&codes=42307&monthFrom=202610&monthTo=202610`,
      `${DAYS}?measureCode=DEFERRED_DEBT&codes=42307&monthFrom=202610&monthTo=202610`,
    ],
  )
})

test('wages and contributions Sodra withholds, for 3 insured or fewer, are null; a month it skips is skipped', async () => {
  const { client } = await quick()
  const answer = await client.call('sodra_employer', { code: SMALL })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(answer.json.name, 'UAB LAISVĖS RYGOS NT')
  assert.deepEqual(answer.json.months, [
    {
      month: '2026-10',
      insured: 2,
      average_wage: null,
      insured_ii: 0,
      average_wage_ii: null,
      contributions: null,
    },
    {
      month: '2026-08',
      insured: 2,
      average_wage: null,
      insured_ii: 0,
      average_wage_ii: null,
      contributions: null,
    },
  ])
  assert.deepEqual(answer.json.debt, { as_of: '2026-10-31', owed: 0.25, deferred: 0 })
})

test('a debt mostly deferred is answered with both amounts', async () => {
  const { client } = await quick()
  const answer = await client.call('sodra_employer', { code: DEFERRING })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(answer.json.name, 'UAB "ČILI PICA"')
  assert.deepEqual(answer.json.debt, { as_of: '2026-10-31', owed: 612712.18, deferred: 459368.76 })
})

test("the second group's insured and average wage are answered where Sodra publishes them", async () => {
  const { client } = await quick()
  const answer = await client.call('sodra_employer', { code: RAILWAYS })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(answer.json.name, 'AKCINĖ BENDROVĖ "LIETUVOS GELEŽINKELIAI"')
  const [latest] = answer.json.months as Month[]
  assert.deepEqual(latest, {
    month: '2026-10',
    insured: 118,
    average_wage: 5270.86,
    insured_ii: 8,
    average_wage_ii: 4215,
    contributions: 135409.67,
  })
})

test('an employer Sodra lists no economic activity for has none, and the rest as usual', async () => {
  const { client } = await quick()
  const answer = await client.call('sodra_employer', { code: BRANCH })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(answer.json.activity, null)
  assert.equal(answer.json.municipality, 'Kelmės r. sav.')
  assert.equal((answer.json.months as Month[]).length, 2)
})

test('a code Sodra lists no employer under is an error saying so, after one request', async () => {
  const { client, site } = await quick()
  const answer = await client.call('sodra_employer', { code: UNKNOWN })
  assert.equal(answer.isError, true, answer.text)
  assert.equal(
    answer.text,
    `Sodra's open company data (atvira.sodra.lt) lists no employer with code ${UNKNOWN}: nobody has been ` +
      "insured under it since 2017, or it is no Lithuanian legal entity's code",
  )
  assert.equal(site.seen.length, 1)
})

test('a code sent as a number is read as its digits', async () => {
  const { client } = await quick()
  const answer = await client.call('sodra_employer', { code: Number(TELIA) })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(answer.json.code, TELIA)
})

test('bad arguments are refused before the site is asked', async () => {
  const { client, site } = await quick()
  for (const args of [
    {},
    { code: '' },
    { code: '12121543' },
    { code: '1212154340' },
    { code: '021215434' },
    { code: ' 121215434' },
    { code: '12121543a' },
    { code: 1.5 },
    { code: null },
  ]) {
    const answer = await client.call('sodra_employer', args)
    assert.equal(answer.isError, true, `${JSON.stringify(args)} answered ${answer.text}`)
    assert.equal(
      answer.text,
      "code must be a Lithuanian legal entity's 9-digit code (įmonės kodas), such as 121215434",
    )
  }
  assert.equal(site.seen.length, 0)
})
