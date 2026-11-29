import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { rowsOf } from '#test/answer'
import { closeWorlds, quick } from '#test/world'

afterEach(closeWorlds)

async function due(args: Record<string, unknown>): Promise<string[][]> {
  const { client } = await quick()
  const answer = await client.call('sodra_deadlines', args)
  assert.equal(answer.isError, false, answer.text)
  return rowsOf(answer.text, 'Deadlines')
}

test("a month's SAM and contributions are due on the 15th of the next month", async () => {
  assert.deepEqual(await due({ month: '2026-11' }), [
    [
      'SAM for 2026-11',
      '2026-12-15 (Tuesday)',
      '`sodra_sam_draft`, then a person signs it in EDAS',
    ],
    ['Contributions for 2026-11, code 252', '2026-12-15 (Tuesday)', 'a transfer to Sodra'],
  ])
})

test('a 15th on a Sunday moves to the Monday', async () => {
  const rows = await due({ month: '2026-02' })
  assert.equal(rows[0]?.[1], '2026-03-16 (Monday)')
})

test('a 1-SD is due the working day before work starts: Easter Monday and the weekend are passed over', async () => {
  const rows = await due({ starts: '2026-04-07' })
  assert.deepEqual(rows, [['1-SD for work starting 2026-04-07', '2026-04-03 (Friday)', 'EDAS']])
})

test('a 1-SD for work starting on 2 January is due on the last working day of the year before', async () => {
  const rows = await due({ starts: '2026-01-02' })
  assert.equal(rows[0]?.[1], '2025-12-31 (Wednesday)')
})

test('a 2-SD is due the next working day after the employment ends: Christmas is passed over', async () => {
  const rows = await due({ ends: '2026-12-23' })
  assert.deepEqual(rows, [['2-SD for employment ending 2026-12-23', '2026-12-28 (Monday)', 'EDAS']])
})

test("All Souls' day, the Monday after All Saints' Sunday, is a holiday too", async () => {
  assert.equal((await due({ ends: '2026-10-30' }))[0]?.[1], '2026-11-03 (Tuesday)')
})

test('all three can be asked at once, in that order, and the answer says how days are counted', async () => {
  const { client } = await quick()
  const answer = await client.call('sodra_deadlines', {
    month: '2026-11',
    starts: '2026-12-01',
    ends: '2026-12-31',
  })
  assert.deepEqual(
    rowsOf(answer.text, 'Deadlines').map(([what]) => what),
    [
      'SAM for 2026-11',
      'Contributions for 2026-11, code 252',
      '1-SD for work starting 2026-12-01',
      '2-SD for employment ending 2026-12-31',
    ],
  )
  assert.match(answer.text, /Darbo kodeksas, 123 str\./)
  assert.match(answer.text, /^_Source: /m)
})

for (const [why, args] of [
  ['nothing asked', {}],
  ['a month that is none', { month: '2026-13' }],
  ['a day that is none', { starts: '2026-02-30' }],
  ['a day in another form', { ends: '30.12.2026' }],
] as const) {
  test(`${why} is refused, saying what is expected`, async () => {
    const { client } = await quick()
    const answer = await client.call('sodra_deadlines', args)
    assert.equal(answer.isError, true, answer.text)
    assert.match(answer.text, /must/)
  })
}
