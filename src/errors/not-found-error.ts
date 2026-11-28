import { ToolError } from '#errors/tool-error'

export class NotFoundError extends ToolError {
  override name = 'NotFoundError'
  constructor() {
    super('the site has no such page (HTTP 404): removed, or a wrong address')
  }
}
