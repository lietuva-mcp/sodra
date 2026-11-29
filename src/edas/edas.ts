import type { Account } from '#config'
import type { DataService } from '#edas/data-service'
import { CONTENT_TYPE, envelope, type Fault, faultOf, isEnvelope, part, texts } from '#edas/soap'
import { BlockedError } from '#errors/blocked-error'
import { DocumentNotFoundError } from '#errors/document-not-found-error'
import { SignInError } from '#errors/sign-in-error'
import { SodraFaultError } from '#errors/sodra-fault-error'
import { StoppedError } from '#errors/stopped-error'
import type { ToolError } from '#errors/tool-error'
import { UnreachableError } from '#errors/unreachable-error'
import { UnreadableError } from '#errors/unreadable-error'
import { messageOf } from '#mcp/server'
import { limited, refusal } from '#site/answers'
import { Pacer } from '#site/pacer'

/** Where the DataService answers, under the account's origin. */
export const DATA_SERVICE = '/edas-external/services/DataService'

/** Long enough for Sodra to save a draft of many pages; past it the call is dropped, and never sent again. */
const TIMEOUT_MS = 60_000

/** A document's state, as Sodra codes it (DataService, Dokumento būsenų klasifikatoriai). */
export const DocumentState = {
  /** Ruošinys: uploaded, not signed. */
  DRF: 'DRF',
  /** Nepateiktas: signed, not submitted. */
  NST: 'NST',
  /** Vykdomas/Apdorojamas. */
  PRC: 'PRC',
  /** Įvykdytas/priimtas. */
  FNS: 'FNS',
  /** Atmestas dėl klaidų. */
  ERR: 'ERR',
  /** Padėtas į archyvą. */
  ARC: 'ARC',
} as const
export type DocumentState = (typeof DocumentState)[keyof typeof DocumentState]

/** What each state means, in the words an answer gives it. */
export const STATE_MEANING: Record<DocumentState, string> = {
  DRF: 'an unsigned draft',
  NST: 'signed, not submitted',
  PRC: 'being processed',
  FNS: 'accepted',
  ERR: 'rejected for errors',
  ARC: 'archived',
}

/** A notice Sodra accepts through the DataService: its form code and version. */
export type Form = { code: string; version: string }

/** An uploaded draft: Sodra's id for it, and the link that opens it in EDAS to sign. */
export type Draft = { id: string; link: string }

export type Status = { state: DocumentState; description: string }

/** One call: its operation, its parts, and the document id it is about, for a fault to name. */
type Call = { operation: string; parts: string; id: string | null }

/** The faults that mean the account itself was refused: after one, no call is sent again. */
const SIGN_IN = new Set(['WSDATA-1', 'WSDATA-2'])
const BLOCKED = 'WSDATA-3'
const NOT_FOUND = 'WSDATA-8'

/** An 11-digit number in Sodra's own message, which may be a person's code: never repeated. */
const PERSONAL_CODE = /\b[1-6]\d{10}\b/g

function isState(value: string): value is DocumentState {
  return Object.hasOwn(DocumentState, value)
}

/**
 * Sodra's DataService for the employer's own account: the notices it accepts, a draft uploaded for a person to sign
 * in EDAS, and a document's state. Every call is paced and sent once. Once Sodra refuses the account, no call is sent
 * again: five failed sign-ins in a row block the service.
 */
export class Edas implements DataService {
  private readonly account: Account
  private readonly pacer: Pacer
  private readonly userAgent: string
  /** Why Sodra refused the account, once it has: every later call is answered with it, unsent. */
  private refused: string | null = null

  constructor(account: Account, pace: number, userAgent: string) {
    this.account = account
    this.pacer = new Pacer(pace)
    this.userAgent = userAgent
  }

  ready(): void {
    if (this.refused !== null) throw new StoppedError(this.refused)
  }

  async forms(signal: AbortSignal): Promise<Form[]> {
    const answer = await this.call(
      { operation: 'getPossibleDocuments', parts: '', id: null },
      signal,
    )
    const codes = texts(answer, 'code')
    const versions = texts(answer, 'version')
    if (codes.length !== versions.length) throw new UnreadableError()
    return codes.map((code, at) => ({ code, version: versions[at] ?? '' }))
  }

  /** Uploads document, an FFDATA file, as an unsigned draft named name: Sodra's id and the link to sign it. */
  async upload(name: string, document: string, signal: AbortSignal): Promise<Draft> {
    const parts = `${part('fileName', name)}<document>${Buffer.from(document, 'utf8').toString('base64')}</document>`
    const answer = await this.call({ operation: 'uploadEdasDraft', parts, id: null }, signal)
    const [link] = texts(answer, 'signingURL')
    const [id] = texts(answer, 'docUID')
    if (link === undefined || id === undefined) throw new UnreadableError()
    return { id, link }
  }

  async status(id: string, signal: AbortSignal): Promise<Status> {
    const answer = await this.call(
      { operation: 'getDocumentStatus', parts: part('docUID', id), id },
      signal,
    )
    const [state] = texts(answer, 'docStatus')
    const [description] = texts(answer, 'docStatusDescription')
    if (state === undefined || !isState(state)) throw new UnreadableError()
    return { state, description: description ?? '' }
  }

  /** A fresh link to sign a draft not yet signed: links Sodra gives last a limited time. */
  async link(id: string, signal: AbortSignal): Promise<string> {
    const answer = await this.call(
      { operation: 'getDocumentLink', parts: part('docUID', id), id },
      signal,
    )
    const [link] = texts(answer, 'documentURL')
    if (link === undefined) throw new UnreadableError()
    return link
  }

  private async call(call: Call, signal: AbortSignal): Promise<string> {
    this.ready()
    await this.pacer.wait(signal)
    const response = await this.post(envelope(this.account, call.operation, call.parts), signal)
    const answer = await limited(response)
    if (!isEnvelope(answer)) throw refusal(response)
    const fault = faultOf(answer)
    if (fault !== null) throw this.failed(fault, call.id)
    if (response.status !== 200) throw refusal(response)
    return answer
  }

  private async post(body: string, signal: AbortSignal): Promise<Response> {
    try {
      return await fetch(new URL(DATA_SERVICE, this.account.origin), {
        method: 'POST',
        headers: { 'content-type': CONTENT_TYPE, 'user-agent': this.userAgent },
        body,
        redirect: 'manual',
        signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      })
    } catch (error) {
      if (signal.aborted) throw error
      const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error
      throw new UnreachableError(messageOf(cause))
    }
  }

  /** The error a fault is answered with; one refusing the account also stops every later call. */
  private failed(fault: Fault, id: string | null): ToolError {
    const message = fault.message.replace(PERSONAL_CODE, '(a personal code)')
    if (SIGN_IN.has(fault.code) || fault.code === BLOCKED) {
      const error =
        fault.code === BLOCKED
          ? new BlockedError(fault.code, message)
          : new SignInError(fault.code, message)
      this.refused = error.message
      return error
    }
    if (fault.code === NOT_FOUND && id !== null) return new DocumentNotFoundError(id, fault.code)
    return new SodraFaultError(fault.code, message)
  }
}
