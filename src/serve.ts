import type { Config } from '#config'
import { deadlinesTool } from '#deadlines/tool'
import { Edas } from '#edas/edas'
import { formsTool } from '#edas/forms-tool'
import { samDraftTool } from '#edas/sam-tool'
import { statusTool } from '#edas/status-tool'
import { McpServer, type Tool } from '#mcp/server'
import { payrollTool } from '#payroll/tool'
import { Reader } from '#site/reader'
import { Sodra } from '#sodra/sodra'
import { employerTool } from '#sodra/tool'
import { VERSION } from '#version'

const INSTRUCTIONS =
  "Lithuania's social insurance fund (Valstybinio socialinio draudimo fondo valdyba, Sodra) and an employer's Sodra " +
  "work. sodra_employer reads Sodra's open company data on atvira.sodra.lt by company code. sodra_payroll works out " +
  "a month's pay, gross to net or back, with the year's published rates; sodra_deadlines says when the SAM, the " +
  'contributions, the 1-SD and the 2-SD are due. Where an EDAS account is set, sodra_forms lists the notices Sodra ' +
  "accepts, sodra_sam_draft uploads the month's SAM as an unsigned draft and answers a link a person uses to check, " +
  'sign and submit it in EDAS, and sodra_status reads its state. Nothing is ever signed, submitted or paid by this ' +
  'server. Credit the source each answer names with what you use.'

/**
 * The server config describes: the open-data tool always, through one reader and one pace; the employer's account
 * tools only where an EDAS account is set, through their own pace.
 */
export function serverFor(config: Config): McpServer {
  const sodra = new Sodra(config.origin, new Reader(config.pace, config.userAgent))
  const tools: Tool[] = [employerTool(sodra), payrollTool(), deadlinesTool()]
  if (config.account !== null) {
    const edas = new Edas(config.account, config.pace, config.userAgent)
    tools.push(formsTool(edas), samDraftTool(edas), statusTool(edas))
  }
  return new McpServer({ name: 'sodra', version: VERSION, instructions: INSTRUCTIONS }, tools)
}
