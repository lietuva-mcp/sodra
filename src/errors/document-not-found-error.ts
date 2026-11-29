import { ToolError } from '#errors/tool-error'

/** Sodra has no document under the id: never uploaded by this user, or deleted in EDAS since. */
export class DocumentNotFoundError extends ToolError {
  override name = 'DocumentNotFoundError'
  constructor(id: string, code: string) {
    super(
      `Sodra has no document ${id} for this user (${code}): it was uploaded by another user, or deleted in EDAS ` +
        '(Formos ir šablonai), or never uploaded.',
    )
  }
}
