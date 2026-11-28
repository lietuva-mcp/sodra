import { ToolError } from '#errors/tool-error'

/** A page past the size this server reads, so a page cannot fill its memory. */
export class TooLargeError extends ToolError {
  override name = 'TooLargeError'
  constructor(limit: number) {
    super(
      `the page is larger than the ${limit / (1024 * 1024)} MB this server reads, so it was not read`,
    )
  }
}
