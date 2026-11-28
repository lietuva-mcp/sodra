import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { closeWorlds, ODD, quick, statusCode } from '#test/world'

afterEach(closeWorlds)

test('an answer past the size limit is an error saying so', async () => {
  const { client } = await quick()
  const answer = await client.call('sodra_employer', { code: ODD.huge })
  assert.equal(answer.isError, true)
  assert.match(answer.text, /larger than the 12 MB this server reads/)
})

test('a refusal is an error, sent once and never retried', async () => {
  for (const status of [403, 429, 503] as const) {
    const { client, site } = await quick()
    const answer = await client.call('sodra_employer', { code: statusCode(status) })
    assert.equal(answer.isError, true, `${status}`)
    assert.equal(
      answer.text,
      `the site answered HTTP ${status}; the request was sent once and is not retried`,
    )
    assert.equal(site.seen.length, 1, `${status} was sent ${site.seen.length} times`)
  }
})

// A website's rules, not a data API's: Sodra publishes no API, so a server error is not asked again either.
test('a server error is an error, sent once and never retried', async () => {
  const { client, site } = await quick()
  const answer = await client.call('sodra_employer', { code: statusCode(500) })
  assert.equal(answer.isError, true)
  assert.match(answer.text, /HTTP 500; the request was sent once/)
  assert.equal(site.seen.length, 1)
})

test('an address the site does not have is an error saying so', async () => {
  const { client } = await quick()
  const answer = await client.call('sodra_employer', { code: statusCode(404) })
  assert.equal(answer.isError, true)
  assert.match(answer.text, /HTTP 404/)
})

test('a bot challenge is an error saying so, sent once and never retried', async () => {
  const { client, site } = await quick()
  const answer = await client.call('sodra_employer', { code: ODD.challenge })
  assert.equal(answer.isError, true)
  assert.match(answer.text, /HTTP 403 with a bot check/)
  assert.equal(site.seen.length, 1)
})

test('an answer that is not Sodra\'s list is an error, never "not listed"', async () => {
  for (const code of [ODD.outage, ODD.object, ODD.misshapen]) {
    const { client, site } = await quick()
    const answer = await client.call('sodra_employer', { code })
    assert.equal(answer.isError, true, `${code} answered ${answer.text}`)
    assert.equal(
      answer.text,
      "Sodra's site answered something these tools cannot read; it may have changed it",
      code,
    )
    assert.equal(site.seen.length, 1, code)
  }
})

test("a refused debt is the call's error: an answer without it would read as owing nothing", async () => {
  const { client, site } = await quick()
  const answer = await client.call('sodra_employer', { code: ODD.debtRefused })
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /HTTP 403; the request was sent once/)
  assert.equal(site.seen.length, 2)
})

test('a month Sodra has published no debt for answers none, and deferred debt is not asked', async () => {
  const { client, site } = await quick()
  const answer = await client.call('sodra_employer', { code: ODD.debtUnpublished })
  assert.equal(answer.isError, false, answer.text)
  assert.match(answer.text, /\n### Debt\n\nSodra has published no debt for its latest month\.\n/)
  assert.equal(site.seen.length, 2)
})
