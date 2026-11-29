import { ChallengedError } from '#errors/challenged-error'
import { NotFoundError } from '#errors/not-found-error'
import { RefusedError } from '#errors/refused-error'
import { TooLargeError } from '#errors/too-large-error'
import type { ToolError } from '#errors/tool-error'

/**
 * Well past any answer a tool needs (an employer's every month since 2017 is about 50 KB), so an answer cannot fill
 * this process's memory.
 */
export const PAGE_LIMIT = 12 * 1024 * 1024

/** Why the site did not answer with the page: a bot check, a page it does not have, or a plain refusal. */
export function refusal(response: Response): ToolError {
  if (response.headers.get('cf-mitigated') === 'challenge')
    return new ChallengedError(response.status)
  if (response.status === 404) return new NotFoundError()
  return new RefusedError(response.status)
}

export async function limited(response: Response): Promise<string> {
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
