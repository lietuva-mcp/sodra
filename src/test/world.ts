import { existsSync, readFileSync } from 'node:fs'
import type { ServerResponse } from 'node:http'
import { configFrom } from '#config'
import { serverFor } from '#serve'
import { Client } from '#test/client'
import { EDAS_PASSWORD, EDAS_USER, FakeEdas } from '#test/fake-edas'
import { FakeSite, html, json, redirect } from '#test/fake-site'

/** Sodra's own answers, saved from atvira.sodra.lt (2026-11-28) and trimmed to the last months. */
const FIXTURES = new URL('../../fixtures/', import.meta.url)

/** Where the site's pages read an employer's months, and one measure's days. */
export const MONTHLY = '/imones-rest/values/monthly/list'
export const DAYS = '/imones-rest/charts/measure/values/list'
/** Where the moved employer's months are, once the site has redirected to them. */
const MOVED = '/imones-rest/v2/values/monthly/list'

/** Real employers, each saved as Sodra answered for it. */
export const TELIA = '121215434'
/** Two insured, so Sodra withholds its wages and contributions; it owes Sodra a little. */
export const SMALL = '110014316'
/** Owes Sodra, most of it deferred. */
export const DEFERRING = '301806798'
/** Has people on author's and other such contracts: Sodra's second group. */
export const RAILWAYS = '110053842'
/** A branch Sodra lists no economic activity for. */
export const BRANCH = '110852497'
/** A code nobody is insured under: Sodra answers it an empty list. */
export const UNKNOWN = '999999999'

/** Codes the fake answers in its own ways, as the real site might. */
export const ODD = {
  slow: '900000000',
  challenge: '900000001',
  huge: '900000013',
  moved: '900000301',
  away: '900000302',
  loop: '900000303',
  outage: '900000777',
  object: '900000778',
  misshapen: '900000779',
  person: '900000111',
  mixed: '900000112',
  debtRefused: '900000555',
  debtUnpublished: '900000556',
} as const

/** The insurer codes of the odd employers whose debt the fake answers in its own way. */
const REFUSING_INSURER = 555
const UNPUBLISHED_INSURER = 556

/** A name as a natural person's would read, made up: no fixture holds anyone's real one. */
export const PERSON_NAME = 'VARDENIS PAVARDENIS'

function saved(path: string): string | null {
  const file = new URL(path, FIXTURES)
  return existsSync(file) ? readFileSync(file, 'utf8') : null
}

/** Telia's latest month as Sodra answered it, with overrides: an odd employer's one row. */
function row(overrides: Record<string, unknown>): Record<string, unknown> {
  const telia = JSON.parse(saved(`monthly/${TELIA}.json`) ?? '[]') as Record<string, unknown>[]
  return { ...telia.at(-1), ...overrides }
}

/** A natural person as Sodra would list one, were it to: no JAR code, a person's name. */
function person(code: number): Record<string, unknown> {
  return row({ code, jarCode: null, name: PERSON_NAME, shortname: PERSON_NAME })
}

function company(jarCode: string, code: number): Record<string, unknown> {
  return row({ code, jarCode, name: 'UAB "PAVYZDYS"', shortname: 'UAB "PAVYZDYS"' })
}

/** October 2026's days with nothing published for them, as Sodra answers a month it has no figures for yet. */
function unpublished(): string {
  const days = Array.from({ length: 31 }, (_, day) => ({
    time: `2026-10-${String(day + 1).padStart(2, '0')}`,
  }))
  return JSON.stringify(days)
}

type Answer = (response: ServerResponse, elsewhere: string) => void

const STATUSES = [403, 404, 429, 500, 503] as const

/** The status a code made of 900000 and that status is answered with: 900000403, say. */
export function statusCode(status: (typeof STATUSES)[number]): string {
  return `900000${status}`
}

const ODD_MONTHS: Record<string, Answer> = {
  [ODD.challenge]: (response) => {
    response.writeHead(403, { 'content-type': 'text/html', 'cf-mitigated': 'challenge' })
    response.end('<!doctype html><title>Just a moment...</title><p>Checking your browser.</p>')
  },
  [ODD.huge]: (response) => json(response, `["${'x'.repeat(13 * 1024 * 1024)}"]`),
  [ODD.moved]: (response) => redirect(response, `${MOVED}?format=json&jarCodes=${ODD.moved}`),
  [ODD.away]: (response, elsewhere) =>
    redirect(response, `${elsewhere}${MONTHLY}?format=json&jarCodes=${TELIA}`),
  [ODD.loop]: (response) => redirect(response, `${MONTHLY}?format=json&jarCodes=${ODD.loop}`),
  [ODD.outage]: (response) =>
    html(response, '<!doctype html><h1>Atsiprašome, svetainė laikinai neveikia</h1>'),
  [ODD.object]: (response) => json(response, '{"content":[],"totalElements":0}'),
  [ODD.misshapen]: (response) =>
    json(response, JSON.stringify([row({ jarCode: ODD.misshapen, numInsured: '1571' })])),
  [ODD.person]: (response) => json(response, JSON.stringify([person(111)])),
  [ODD.mixed]: (response) => json(response, JSON.stringify([person(113), company(ODD.mixed, 112)])),
  [ODD.debtRefused]: (response) =>
    json(response, JSON.stringify([company(ODD.debtRefused, REFUSING_INSURER)])),
  [ODD.debtUnpublished]: (response) =>
    json(response, JSON.stringify([company(ODD.debtUnpublished, UNPUBLISHED_INSURER)])),
}
for (const status of STATUSES) {
  ODD_MONTHS[statusCode(status)] = (response) => json(response, '{"status":0}', status)
}

function months(response: ServerResponse, url: URL, elsewhere: string) {
  const code = url.searchParams.get('jarCodes') ?? ''
  const odd = ODD_MONTHS[code]
  if (odd !== undefined) return odd(response, elsewhere)
  return json(response, saved(`monthly/${code}.json`) ?? '[]')
}

function days(response: ServerResponse, url: URL) {
  const insurer = Number(url.searchParams.get('codes'))
  const measure = url.searchParams.get('measureCode') ?? ''
  if (insurer === REFUSING_INSURER) return json(response, '{"status":403}', 403)
  if (insurer === UNPUBLISHED_INSURER) return json(response, unpublished())
  return json(response, saved(`days/${measure}-${insurer}.json`) ?? unpublished())
}

/** A promise and the function that settles it. */
type Latch = { done: Promise<void>; open: () => void }

function latch(): Latch {
  let open: () => void = () => undefined
  const done = new Promise<void>((resolve) => {
    open = resolve
  })
  return { done, open }
}

export type World = {
  client: Client
  site: FakeSite
  /** Another origin, which a redirect must never reach. */
  elsewhere: FakeSite
  /** Sodra's DataService, which only the employer's account tools call. */
  edas: FakeEdas
  /** The slow request reached the site, and the site saw it dropped. */
  slow: { asked: Promise<void>; dropped: Promise<void> }
}

/** The pace a test's server keeps: short, so a suite of three-request calls stays quick. */
export const TEST_PACE_MS = 1

const worlds: World[] = []

/** Closes every world a test made; each test file runs it after each test. */
export async function closeWorlds(): Promise<void> {
  for (const made of worlds.splice(0)) {
    await made.client.close()
    await made.site.close()
    await made.elsewhere.close()
    await made.edas.close()
  }
}

/** The server under test, initialized, over a fake of Sodra's site; env is the whole environment it starts with. */
export async function world(pace: number, env: Record<string, string>): Promise<World> {
  const elsewhere = await FakeSite.start((_request, response) => json(response, '[]'))
  const asked = latch()
  const dropped = latch()
  const site = await FakeSite.start((_request, response, url) => {
    if (url.searchParams.get('jarCodes') === ODD.slow) {
      // Never answered: the request stays open until the server drops it.
      response.on('close', dropped.open)
      return asked.open()
    }
    if (url.pathname === MONTHLY) return months(response, url, elsewhere.origin)
    if (url.pathname === DAYS) return days(response, url)
    if (url.pathname === MOVED) return json(response, JSON.stringify([company(ODD.moved, 42307)]))
    return json(response, '{"status":404}', 404)
  })
  const edas = await FakeEdas.start()
  const config = configFrom(env)
  const account = config.account && { ...config.account, origin: new URL(edas.origin) }
  const client = new Client(serverFor({ ...config, origin: new URL(site.origin), pace, account }))
  await client.request('initialize', { protocolVersion: '2025-06-18', capabilities: {} })
  const made = {
    client,
    site,
    elsewhere,
    edas,
    slow: { asked: asked.done, dropped: dropped.done },
  }
  worlds.push(made)
  return made
}

/** The usual world: the test pace, nobody operating it. */
export function quick(): Promise<World> {
  return world(TEST_PACE_MS, {})
}

/** The usual world with an employer's EDAS account: its user name and DataService password set. */
export function signedIn(): Promise<World> {
  return world(TEST_PACE_MS, { SODRA_USER: EDAS_USER, SODRA_PASSWORD: EDAS_PASSWORD })
}
