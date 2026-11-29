import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { configFrom } from '#config'
import { ConfigError } from '#errors/config-error'
import { today } from '#markdown'
import { rowsOf } from '#test/answer'
import type { Client } from '#test/client'
import {
  DRAFT_ID,
  EDAS_PASSWORD,
  EDAS_USER,
  OUTAGE_ID,
  SIGNED_ID,
  UNKNOWN_ID,
} from '#test/fake-edas'
import { closeWorlds, quick, signedIn, TEST_PACE_MS, world } from '#test/world'

afterEach(closeWorlds)

const ACCOUNT_TOOLS = ['sodra_forms', 'sodra_sam_draft', 'sodra_status']

function listed(names: unknown[]): string[] {
  return names.filter((name): name is string => ACCOUNT_TOOLS.includes(String(name)))
}

async function toolNames(client: Client): Promise<string[]> {
  const answer = await client.request('tools/list', {})
  return (answer.result as { tools: { name: string }[] }).tools.map((tool) => tool.name)
}

const SOURCE = `_Source: Valstybinio socialinio draudimo fondo valdyba (Sodra), EDAS DataService, the employer's own account, read ${today()}._`

test('the account tools are listed with an EDAS account and without one', async () => {
  for (const made of [await quick(), await signedIn()]) {
    assert.deepEqual(listed(await toolNames(made.client)), ACCOUNT_TOOLS)
  }
})

test('without an EDAS account each account tool answers how to turn the DataService on, asking Sodra nothing', async () => {
  const { client, edas } = await quick()
  for (const [name, args] of [
    ['sodra_forms', {}],
    ['sodra_status', { id: DRAFT_ID }],
    ['sodra_sam_draft', {}],
  ] as const) {
    const answer = await client.call(name, args)
    assert.equal(answer.isError, true, name)
    assert.match(answer.text, /no EDAS account: SODRA_USER and SODRA_PASSWORD are not set/, name)
    assert.match(answer.text, /draudejai\.sodra\.lt/)
    assert.match(answer.text, /Mano nustatymai, Tinklinė sąsaja/)
    assert.match(answer.text, /Taip/)
    assert.match(answer.text, /Generuoti slaptažodį/)
    assert.match(answer.text, /Išsaugoti pasirinkimus/)
    assert.match(answer.text, /never in a chat/)
  }
  assert.equal(edas.envelopes.length, 0)
})

test('a user name without a password, or a password without a user name, stops the server at start', () => {
  for (const env of [{ SODRA_USER: EDAS_USER }, { SODRA_PASSWORD: EDAS_PASSWORD }]) {
    assert.throws(() => configFrom(env), ConfigError)
    assert.throws(() => configFrom(env), /SODRA_USER and SODRA_PASSWORD/)
  }
})

test('the password is never in the message that stops the server', () => {
  assert.throws(
    () => configFrom({ SODRA_PASSWORD: EDAS_PASSWORD }),
    (error: Error) => !error.message.includes(EDAS_PASSWORD),
  )
})

test('sodra_forms answers the notices Sodra accepts, as Sodra lists them, and its source', async () => {
  const { client } = await signedIn()
  const answer = await client.call('sodra_forms', {})
  assert.equal(answer.isError, false, answer.text)
  assert.ok(answer.text.startsWith('## Notices Sodra accepts from this account\n'), answer.text)
  const rows = rowsOf(answer.text, 'Forms')
  assert.equal(rows.length, 15)
  assert.deepEqual(rows[0], ['2-SD', '09', '—'])
  assert.deepEqual(
    rows.find(([form]) => form === 'SAM'),
    ['SAM', '07', '`sodra_sam_draft`'],
  )
  assert.ok(answer.text.endsWith(SOURCE), answer.text)
})

test('every call is SOAP 1.2 carrying the user name and password as a WS-Security token', async () => {
  const { client, edas } = await signedIn()
  await client.call('sodra_forms', {})
  assert.equal(edas.contentTypes[0], 'application/soap+xml; charset=utf-8')
  const envelope = edas.envelopes[0] ?? ''
  assert.match(envelope, /^<s:Envelope xmlns:s="http:\/\/www\.w3\.org\/2003\/05\/soap-envelope">/)
  assert.match(envelope, new RegExp(`<wsse:Username>${EDAS_USER}</wsse:Username>`))
  assert.match(envelope, /#PasswordText">Bandymas-12!<\/wsse:Password>/)
  assert.match(
    envelope,
    /<s:Body><t:getPossibleDocuments xmlns:t="http:\/\/types\.data\.external\.ws\.edas\.sodra\.epr\.lt"\/><\/s:Body>/,
  )
})

test('a wrong password is said once with what to do, and no further call reaches Sodra', async () => {
  const { client, edas } = await world(TEST_PACE_MS, {
    SODRA_USER: EDAS_USER,
    SODRA_PASSWORD: 'Neteisingas-1!',
  })
  const first = await client.call('sodra_forms', {})
  assert.equal(first.isError, true)
  assert.match(first.text, /WSDATA-2/)
  assert.match(first.text, /five failed sign-ins/)
  assert.match(first.text, /Mano nustatymai/)
  assert.equal(first.text.includes('Neteisingas-1!'), false)
  const second = await client.call('sodra_status', { id: DRAFT_ID })
  assert.equal(second.isError, true)
  assert.match(second.text, /restart/)
  assert.equal(edas.envelopes.length, 1, 'a second call reached Sodra')
})

test('a user name Sodra does not know is said, and no further call reaches Sodra', async () => {
  const { client, edas } = await world(TEST_PACE_MS, {
    SODRA_USER: 'ZZ99999999999',
    SODRA_PASSWORD: EDAS_PASSWORD,
  })
  const first = await client.call('sodra_forms', {})
  assert.match(first.text, /WSDATA-1/)
  await client.call('sodra_forms', {})
  assert.equal(edas.envelopes.length, 1)
})

test('sodra_status of a draft answers its state and a fresh link to sign it, unescaped', async () => {
  const { client } = await signedIn()
  const answer = await client.call('sodra_status', { id: DRAFT_ID })
  assert.equal(answer.isError, false, answer.text)
  assert.ok(
    answer.text.startsWith(
      [
        `## Sodra document ${DRAFT_ID}`,
        '',
        '**State:** DRF, an unsigned draft (Sodra: Nepasirašytas ruošinys)',
        '**Sign it in EDAS:** https://draudejai.sodra.lt/esd-forms/frm_sam_07/pgdf_0_ed.do?&action=browse&mode=edit&storage=drf&frm_rec_id=75931651&edas_sid=FEDCBA9876543210FEDCBA9876543210FEDCBA98',
      ].join('\n'),
    ),
    answer.text,
  )
  assert.ok(answer.text.endsWith(SOURCE), answer.text)
})

test('sodra_status of a signed notice answers its state, and no link', async () => {
  const { client, edas } = await signedIn()
  const answer = await client.call('sodra_status', { id: SIGNED_ID })
  assert.equal(answer.isError, false, answer.text)
  assert.match(answer.text, /\*\*State:\*\* FNS, accepted \(Sodra: Įvykdytas\/priimtas\)/)
  assert.doesNotMatch(answer.text, /Sign it/)
  assert.equal(edas.envelopes.length, 1, 'a link was asked for a signed notice')
})

test('sodra_status of an id Sodra has no document for says so', async () => {
  const { client } = await signedIn()
  const answer = await client.call('sodra_status', { id: UNKNOWN_ID })
  assert.equal(answer.isError, true)
  assert.match(answer.text, /WSDATA-8/)
  assert.match(answer.text, /deleted/)
})

test('an id that is not a document id is refused before Sodra is asked', async () => {
  const { client, edas } = await signedIn()
  for (const id of ['', 'abc', `${DRAFT_ID}x`, 42]) {
    const answer = await client.call('sodra_status', { id })
    assert.equal(answer.isError, true, String(id))
    assert.match(answer.text, /id must be/)
  }
  assert.equal(edas.envelopes.length, 0)
})

test('an answer that is not SOAP is an error, sent once and not retried', async () => {
  const { client, edas } = await signedIn()
  const answer = await client.call('sodra_status', { id: OUTAGE_ID })
  assert.equal(answer.isError, true)
  assert.match(answer.text, /HTTP 503/)
  assert.equal(edas.envelopes.length, 1)
})
