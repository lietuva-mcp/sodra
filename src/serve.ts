import type { Config } from '#config'
import { McpServer } from '#mcp/server'
import { Reader } from '#site/reader'
import { Sodra } from '#sodra/sodra'
import { employerTool } from '#sodra/tool'
import { VERSION } from '#version'

const INSTRUCTIONS =
  "Lithuania's social insurance fund (Valstybinio socialinio draudimo fondo valdyba, Sodra) open company data, " +
  "from atvira.sodra.lt: sodra_employer reads, by an employer's company code, how many people it insures, their " +
  'average wage and its contributions month by month, and what it owes Sodra. Credit Sodra as the source with ' +
  'what you use, as every answer does.'

/** The server config describes: its one tool reads one site, through one reader and one pace. */
export function serverFor(config: Config): McpServer {
  const sodra = new Sodra(config.origin, new Reader(config.pace, config.userAgent))
  return new McpServer({ name: 'sodra', version: VERSION, instructions: INSTRUCTIONS }, [
    employerTool(sodra),
  ])
}
