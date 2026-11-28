import { ToolError } from '#errors/tool-error'

/** A redirect off the origin asked: following it would answer, as the site's, a page nobody asked for. */
export class RedirectedError extends ToolError {
  override name = 'RedirectedError'
  constructor() {
    super('the site redirected away from its own address, so the page was not read')
  }
}
