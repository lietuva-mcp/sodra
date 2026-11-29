import { ToolError } from '#errors/tool-error'

/** The server was started without an EDAS account: the steps that give it one, nothing sent to Sodra. */
export class NotSetUpError extends ToolError {
  override name = 'NotSetUpError'
  constructor() {
    super(
      'This server has no EDAS account: SODRA_USER and SODRA_PASSWORD are not set, so nothing was sent to Sodra. ' +
        "To set them, the employer's representative: 1. signs in to EDAS (https://draudejai.sodra.lt) with " +
        'Smart-ID, Mobile-ID or an e-signature and chooses the employer; 2. opens Mano nustatymai, Tinklinė ' +
        'sąsaja, answers "Ar norite naudotis tinkline sąsaja?" Taip, notes the user name shown there, types a ' +
        'password of 10 to 14 characters with a digit and a special character or presses Generuoti slaptažodį, ' +
        'and presses Išsaugoti pasirinkimus; 3. restarts this server with SODRA_USER and SODRA_PASSWORD set to ' +
        "them in the MCP client's configuration, never in a chat or a repository.",
    )
  }
}
