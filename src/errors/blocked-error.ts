import { ToolError } from '#errors/tool-error'

/** Sodra has turned the DataService off for the account, as it does after five failed sign-ins. */
export class BlockedError extends ToolError {
  override name = 'BlockedError'
  constructor(code: string, message: string) {
    super(
      `Sodra has turned the DataService off for this user (${code}: ${message}), as it does after five failed ` +
        'sign-ins. In EDAS (draudejai.sodra.lt), Mano nustatymai, Tinklinė sąsaja: choose Taip again, set a new ' +
        'password, and restart this server with it.',
    )
  }
}
