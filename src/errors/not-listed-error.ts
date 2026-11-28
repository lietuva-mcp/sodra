import { ToolError } from '#errors/tool-error'

/** A code Sodra's open company data lists no employer under: a typo, or nobody insured under it. */
export class NotListedError extends ToolError {
  override name = 'NotListedError'
  constructor(code: string) {
    super(
      `Sodra's open company data (atvira.sodra.lt) lists no employer with code ${code}: nobody has been insured ` +
        "under it since 2017, or it is no Lithuanian legal entity's code",
    )
  }
}
