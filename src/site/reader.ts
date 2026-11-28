import { ChallengedError } from '#errors/challenged-error'
import { NotFoundError } from '#errors/not-found-error'
import { RedirectedError } from '#errors/redirected-error'
import { RefusedError } from '#errors/refused-error'
import { TooLargeError } from '#errors/too-large-error'
import { TooManyRedirectsError } from '#errors/too-many-redirects-error'
import type { ToolError } from '#errors/tool-error'
import { UnreachableError } from '#errors/unreachable-error'
import { messageOf } from '#mcp/server'
import { Pacer } from '#site/pacer'

/**
 * Well past any answer a tool needs (an employer's every month since 2017 is about 50 KB), so an answer cannot fill
 * this process's memory.
 */
const PAGE_LIMIT = 12 * 1024 * 1024
const MAX_REDIRECTS = 3
const TIMEOUT_MS = 20_000

export type Page = { at: URL; text: string }

/**
 * Reads the JSON the site's own pages read, as an anonymous visitor, paced: no cookie is kept, so no call carries
 * another's, a redirect is followed only within the origin asked, in its own turn, and nothing is ever retried.
 */
export class Reader {
  private readonly pacer: Pacer
  private readonly userAgent: string

  constructor(pace: number, userAgent: string) {
    this.pacer = new Pacer(pace)
    this.userAgent = userAgent
  }

  /** The answer at target and the address it was finally read from. */
  async get(target: URL, signal: AbortSignal): Promise<Page> {
    let at = target
    for (let redirects = 0; ; redirects++) {
      await this.pacer.wait(signal)
      const response = await this.fetch(at, signal)
      if (response.status >= 300 && response.status < 400) {
        await response.body?.cancel()
        const next = redirected(response.headers.get('location'), at)
        if (next === null || next.origin !== target.origin) throw new RedirectedError()
        if (redirects === MAX_REDIRECTS) throw new TooManyRedirectsError(MAX_REDIRECTS)
        at = next
        continue
      }
      if (response.status !== 200) {
        await response.body?.cancel()
        throw refusal(response)
      }
      return { at, text: await limited(response) }
    }
  }

  private async fetch(at: URL, signal: AbortSignal): Promise<Response> {
    try {
      return await fetch(at, {
        headers: { 'user-agent': this.userAgent, accept: 'application/json' },
        redirect: 'manual',
        signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      })
    } catch (error) {
      if (signal.aborted) throw error
      const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error
      throw new UnreachableError(messageOf(cause))
    }
  }
}

function redirected(location: string | null, from: URL): URL | null {
  if (location === null) return null
  try {
    return new URL(location, from)
  } catch {
    return null
  }
}

/** Why the site did not answer with the page: a bot check, a page it does not have, or a plain refusal. */
function refusal(response: Response): ToolError {
  if (response.headers.get('cf-mitigated') === 'challenge')
    return new ChallengedError(response.status)
  if (response.status === 404) return new NotFoundError()
  return new RefusedError(response.status)
}

async function limited(response: Response): Promise<string> {
  const chunks: Uint8Array[] = []
  let size = 0
  if (response.body === null) return ''
  for await (const chunk of response.body) {
    size += chunk.byteLength
    // Leaving the loop cancels the stream; a cancel() of our own here throws, the stream being locked to the loop.
    if (size > PAGE_LIMIT) throw new TooLargeError(PAGE_LIMIT)
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}
