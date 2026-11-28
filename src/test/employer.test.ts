import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { today } from '#markdown'
import { partOf, rowsOf } from '#test/answer'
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

const MONTHS_HEAD = [
  '| Month | Insured | Average wage (EUR) | Insured II | Average wage II (EUR) | Contributions (EUR) |',
  '| --- | --- | --- | --- | --- | --- |',
]

function sourceLine(origin: string, insurer: number): string {
  return (
    '_Source: Valstybinio socialinio draudimo fondo valdyba (Sodra), Atviri įmonių duomenys: ' +
    `${origin}/imones/detaliai/index.html?code=${insurer}, public pages, read ${today()}._`
  )
}

test("an employer's latest 12 months are answered newest first, with its debt and their source", async () => {
  const { client, site } = await quick()
  const answer = await client.call('sodra_employer', { code: TELIA })
  assert.equal(answer.isError, false, answer.text)
  assert.ok(
    answer.text.startsWith(
      [
        '## TELIA LIETUVA, AB (121215434)',
        '',
        '### Employer',
        '',
        '**Municipality:** Vilniaus m. sav.',
        '**EVRK code:** 63.10.00',
        '**Economic activity:** Kompiuterijos infrastruktūros, duomenų apdorojimo, interneto serverių paslaugų (prieglobos) ir susijusi veikla',
        '',
        '### Months',
        '',
        ...MONTHS_HEAD,
        '| 2026-10 | 1571 | 4033.26 | 0 | — | 1409900.32 |',
        '',
      ].join('\n'),
    ),
    answer.text,
  )
  assert.deepEqual(
    rowsOf(answer.text, 'Months').map(([month]) => month),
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
  assert.ok(
    answer.text.endsWith(
      [
        '### Debt',
        '',
        '**As of:** 2026-10-31',
        '**Owed (EUR):** 0',
        '**Deferred (EUR):** 0',
        '',
        sourceLine(site.origin, 42307),
      ].join('\n'),
    ),
    answer.text,
  )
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

test('wages and contributions Sodra withholds, for 3 insured or fewer, are missing; a month it skips is skipped', async () => {
  const { client, site } = await quick()
  const answer = await client.call('sodra_employer', { code: SMALL })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(
    answer.text,
    [
      '## UAB LAISVĖS RYGOS NT (110014316)',
      '',
      '### Employer',
      '',
      '**Municipality:** Vilniaus m. sav.',
      '**EVRK code:** 68.11.00',
      '**Economic activity:** Nuosavo nekilnojamojo turto pirkimas ir pardavimas',
      '',
      '### Months',
      '',
      ...MONTHS_HEAD,
      '| 2026-10 | 2 | — | 0 | — | — |',
      '| 2026-08 | 2 | — | 0 | — | — |',
      '',
      '### Debt',
      '',
      '**As of:** 2026-10-31',
      '**Owed (EUR):** 0.25',
      '**Deferred (EUR):** 0',
      '',
      sourceLine(site.origin, 46134),
    ].join('\n'),
  )
})

test('a debt mostly deferred is answered with both amounts', async () => {
  const { client } = await quick()
  const answer = await client.call('sodra_employer', { code: DEFERRING })
  assert.equal(answer.isError, false, answer.text)
  assert.match(answer.text, /^## UAB "ČILI PICA" \(301806798\)\n/)
  assert.equal(
    partOf(answer.text, 'Debt'),
    '### Debt\n\n**As of:** 2026-10-31\n**Owed (EUR):** 612712.18\n**Deferred (EUR):** 459368.76\n',
  )
})

test("the second group's insured and average wage are answered where Sodra publishes them", async () => {
  const { client } = await quick()
  const answer = await client.call('sodra_employer', { code: RAILWAYS })
  assert.equal(answer.isError, false, answer.text)
  assert.match(answer.text, /^## AKCINĖ BENDROVĖ "LIETUVOS GELEŽINKELIAI" \(110053842\)\n/)
  const [latest] = rowsOf(answer.text, 'Months')
  assert.deepEqual(latest, ['2026-10', '118', '5270.86', '8', '4215', '135409.67'])
})

test('an employer Sodra lists no economic activity for has none, and the rest as usual', async () => {
  const { client } = await quick()
  const answer = await client.call('sodra_employer', { code: BRANCH })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(
    partOf(answer.text, 'Employer'),
    '### Employer\n\n**Municipality:** Kelmės r. sav.\n**EVRK code:** —\n**Economic activity:** —\n',
  )
  assert.equal(rowsOf(answer.text, 'Months').length, 2)
})

test('no answer is JSON', async () => {
  const { client } = await quick()
  for (const code of [TELIA, SMALL, DEFERRING, RAILWAYS, BRANCH]) {
    const answer = await client.call('sodra_employer', { code })
    assert.equal(answer.isError, false, answer.text)
    assert.throws(() => JSON.parse(answer.text), SyntaxError, answer.text)
  }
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
  assert.match(answer.text, /^## TELIA LIETUVA, AB \(121215434\)\n/)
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
