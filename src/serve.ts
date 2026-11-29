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
  "Lithuania's social insurance fund (Valstybinio socialinio draudimo fondo valdyba, Sodra) open company data, " +
  "from atvira.sodra.lt: sodra_employer reads, by an employer's company code, how many people it insures, their " +
  'average wage and its contributions month by month, and what it owes Sodra. Credit Sodra as the source with ' +
  'what you use, as every answer does.'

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
