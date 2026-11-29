import { ToolError } from '#errors/tool-error'

/**
 * Sodra refused the account's user name or password. Sodra blocks the DataService after five failed sign-ins in a
 * row, so the server makes no further call with them: the person fixes them in EDAS and restarts it.
 */
export class SignInError extends ToolError {
  override name = 'SignInError'
  constructor(code: string, message: string) {
    super(
      `Sodra refused SODRA_USER or SODRA_PASSWORD (${code}: ${message}). Sodra blocks the DataService after five ` +
        'failed sign-ins in a row, so this server makes no more calls to it: in EDAS (draudejai.sodra.lt), Mano ' +
        'nustatymai, Tinklinė sąsaja, check the user name and set a new password, then restart this server with them.',
    )
  }
}
