import { ToolError } from '#errors/tool-error'

/** A redirect past the last one followed: a loop, or a chain no page needs. */
export class TooManyRedirectsError extends ToolError {
  override name = 'TooManyRedirectsError'
  constructor(followed: number) {
    super(`the site redirected more than ${followed} times, so the page was not read`)
  }
}
