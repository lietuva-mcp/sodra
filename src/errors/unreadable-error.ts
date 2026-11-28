import { ToolError } from '#errors/tool-error'

/** An answer these tools cannot read: nothing in its place would claim Sodra lists nothing. */
export class UnreadableError extends ToolError {
  override name = 'UnreadableError'
  constructor() {
    super("Sodra's site answered something these tools cannot read; it may have changed it")
  }
}
