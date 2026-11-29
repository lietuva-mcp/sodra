import { readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { FakeSite, html } from '#test/fake-site'

/** Sodra's DataService answers, saved 2026-11-29 from a real employer's account, ids and sessions made up. */
const FIXTURES = new URL('../../fixtures/edas/', import.meta.url)

/** Where the DataService answers, on the real host and on the fake. */
export const DATA_SERVICE = '/edas-external/services/DataService'

/** A made-up EDAS user and the DataService password set for it. */
export const EDAS_USER = 'ZZ00000000001'
export const EDAS_PASSWORD = 'Bandymas-12!'

/** The draft the saved upload answer names: Sodra answers it as an unsigned draft. */
export const DRAFT_ID = 'd1e611e4-5af9-4f9d-ad8a-4526528c5b45'
/** A notice signed and accepted: Sodra gives no signing link for it any more. */
export const SIGNED_ID = '6f1c2a4e-0b7d-4c55-9e3a-2d8f1a7b9c01'
/** An id whose status Sodra answers with an outage page. */
export const OUTAGE_ID = 'ffffffff-ffff-4fff-bfff-ffffffffffff'
/** An id Sodra has no document for. */
export const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000'

const SOAP = 'application/soap+xml;charset=UTF-8'

function saved(name: string): string {
  return readFileSync(new URL(name, FIXTURES), 'utf8')
}

/** A DataService fault as Sodra writes one: the saved WSDATA-1, with another code and message. */
export function fault(code: string, message: string): string {
  return saved('fault-WSDATA-1.xml')
    .replace('WSDATA-1', code)
    .replace('Nerastas naudotojas', message)
}

function answer(response: ServerResponse, body: string, status = 200): void {
  response.writeHead(status, { 'content-type': SOAP })
  response.end(body)
}

function text(xml: string, name: string): string | null {
  return (
    new RegExp(`<(?:\\w+:)?${name}(?:\\s[^>]*)?>([^<]*)</(?:\\w+:)?${name}>`).exec(xml)?.[1] ?? null
  )
}

function status(response: ServerResponse, id: string | null) {
  if (id === DRAFT_ID) return answer(response, saved('getDocumentStatus.xml'))
  if (id === SIGNED_ID) {
    return answer(
      response,
      saved('getDocumentStatus.xml')
        .replace('>DRF<', '>FNS<')
        .replace('Nepasirašytas ruošinys', 'Įvykdytas/priimtas'),
    )
  }
  if (id === OUTAGE_ID) return html(response, '<!doctype html><h1>Laikinai neveikia</h1>', 503)
  answer(response, saved('fault-WSDATA-8.xml'), 500)
}

function link(response: ServerResponse, id: string | null) {
  if (id === DRAFT_ID) return answer(response, saved('getDocumentLink.xml'))
  if (id === SIGNED_ID) {
    return answer(
      response,
      fault('WSDATA-9', 'Veiksmas "getDocumentLink" būsenos dokumentui nėra galimas'),
      500,
    )
  }
  answer(response, saved('fault-WSDATA-8.xml'), 500)
}

/** Sodra's DataService on 127.0.0.1: checks the token as Sodra does, records every envelope and upload sent it. */
export class FakeEdas {
  readonly envelopes: string[] = []
  readonly contentTypes: string[] = []
  /** Every document uploaded, decoded from its base64. */
  readonly uploads: string[] = []
  readonly site: FakeSite

  private constructor(site: FakeSite) {
    this.site = site
  }

  static async start(): Promise<FakeEdas> {
    let made: FakeEdas | null = null
    const site = await FakeSite.start((request, response) => {
      made?.receive(request, response)
    })
    made = new FakeEdas(site)
    return made
  }

  get origin(): string {
    return this.site.origin
  }

  private receive(request: IncomingMessage, response: ServerResponse): void {
    const chunks: Buffer[] = []
    request.on('data', (chunk: Buffer) => chunks.push(chunk))
    request.on('end', () => {
      const envelope = Buffer.concat(chunks).toString('utf8')
      this.envelopes.push(envelope)
      this.contentTypes.push(request.headers['content-type'] ?? '')
      this.route(envelope, response)
    })
  }

  private route(envelope: string, response: ServerResponse) {
    const user = text(envelope, 'Username')
    if (user === null) return answer(response, saved('fault-no-token.xml'), 500)
    if (user !== EDAS_USER) return answer(response, saved('fault-WSDATA-1.xml'), 500)
    if (text(envelope, 'Password') !== EDAS_PASSWORD) {
      return answer(response, fault('WSDATA-2', 'Neteisingi prisijungimo parametrai'), 500)
    }
    const operation = /<s:Body><(?:\w+:)?(\w+)/.exec(envelope)?.[1]
    const id = text(envelope, 'docUID')
    if (operation === 'getPossibleDocuments') {
      return answer(response, saved('getPossibleDocuments.xml'))
    }
    if (operation === 'getDocumentStatus') return status(response, id)
    if (operation === 'getDocumentLink') return link(response, id)
    if (operation === 'uploadEdasDraft') {
      this.uploads.push(Buffer.from(text(envelope, 'document') ?? '', 'base64').toString('utf8'))
      return answer(response, saved('uploadEdasDraft.xml'))
    }
    answer(response, fault('WSDATA-0', `Sisteminė klaida: ${operation}`), 500)
  }

  close(): Promise<void> {
    return this.site.close()
  }
}
