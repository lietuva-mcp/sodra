import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { PACE_MS } from '#site/pacer'
import { closeWorlds, ODD, quick, world } from '#test/world'

afterEach(closeWorlds)

test('a redirect on the origin is followed, in its own turn', async () => {
  const { client, site } = await world(PACE_MS, {})
  const started = performance.now()
  const answer = await client.call('sodra_employer', { code: ODD.moved })
  assert.equal(answer.isError, false, answer.text)
  assert.match(answer.text, /^## UAB "PAVYZDYS" \(900000301\)\n/)
  assert.equal(site.seen.length, 4)
  assert.ok(performance.now() - started >= 3 * PACE_MS - 5, 'the redirect was not paced')
})

test('a redirect off the origin is refused, and the other origin never asked', async () => {
  const { client, elsewhere } = await quick()
  const answer = await client.call('sodra_employer', { code: ODD.away })
  assert.equal(answer.isError, true)
  assert.match(answer.text, /redirected away/)
  assert.equal(elsewhere.seen.length, 0)
})

test('a redirect loop is given up after 3 redirects', async () => {
  const { client, site } = await quick()
  const answer = await client.call('sodra_employer', { code: ODD.loop })
  assert.equal(answer.isError, true)
  assert.match(answer.text, /redirected more than 3 times/)
  assert.equal(site.seen.length, 4)
})
