import { ToolError } from '#errors/tool-error'

/** Sodra answered the call with a fault of its own: said as Sodra says it, sent once and not retried. */
export class SodraFaultError extends ToolError {
  override name = 'SodraFaultError'
  constructor(code: string, message: string) {
    super(`Sodra did not do it (${code}: ${message}); the call was sent once and is not retried.`)
  }
}
