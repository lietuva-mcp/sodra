import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { rowsOf } from '#test/answer'
import { closeWorlds, ODD, PERSON_NAME, quick } from '#test/world'

afterEach(closeWorlds)

// Sodra lists its Lithuanian employers under their JAR codes: 105 253 of October 2026's 105 915, the other 662 being
// foreign employers and embassies, which have none. Neither has a natural person, such as a sole trader on individual
// activity (individuali veikla). Were Sodra ever to answer one for a code, it is left out.

test('a natural person Sodra answers for a code is left out: the code is not listed, the name never shown', async () => {
  const { client, site } = await quick()
  const answer = await client.call('sodra_employer', { code: ODD.person })
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /lists no employer with code 900000111/)
  assert.doesNotMatch(answer.text, /VARDENIS|PAVARDENIS/)
  assert.equal(site.seen.length, 1, 'a natural person was asked about further')
})

test('beside the employer asked about, a natural person is left out of its months and its name', async () => {
  const { client } = await quick()
  const answer = await client.call('sodra_employer', { code: ODD.mixed })
  assert.equal(answer.isError, false, answer.text)
  assert.match(answer.text, /^## UAB "PAVYZDYS" \(900000112\)\n/)
  assert.equal(rowsOf(answer.text, 'Months').length, 1)
  assert.equal(answer.text.includes(PERSON_NAME), false)
})

test("a natural person's 11-digit personal code is refused, and not repeated back", async () => {
  const { client, site } = await quick()
  const answer = await client.call('sodra_employer', { code: '38001010000' })
  assert.equal(answer.isError, true, answer.text)
  assert.equal(answer.text.includes('38001010000'), false)
  assert.equal(site.seen.length, 0)
})
