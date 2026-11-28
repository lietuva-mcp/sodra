import { ConfigError } from '#errors/config-error'
import { PACE_MS } from '#site/pacer'
import { VERSION } from '#version'

/** Sodra's open data site: its employer pages, and the JSON those pages read. */
export const ORIGIN = 'https://atvira.sodra.lt'

const HOME = 'https://github.com/lietuva-mcp/sodra'

/** A name such as example.com: nothing that could close the comment and forge the rest of the header. */
const OPERATOR = /^[A-Za-z0-9][A-Za-z0-9.-]{0,99}$/

export type Config = {
  /** Where the site answers: ORIGIN, or a test's in its place. */
  origin: URL
  /** The least time between two requests to the site, in milliseconds: PACE_MS, or a test's. */
  pace: number
  /** Who is asking, sent with every request rather than passing for a browser. */
  userAgent: string
}

/**
 * The config this process's environment describes. LIETUVA_MCP_OPERATOR is for whoever hosts the server for others:
 * their name goes into the user agent, so a site seeing many people's requests from one address knows whose they are.
 */
export function configFrom(env: Record<string, string | undefined>): Config {
  return {
    origin: new URL(ORIGIN),
    pace: PACE_MS,
    userAgent: userAgent(env.LIETUVA_MCP_OPERATOR),
  }
}

function userAgent(operator: string | undefined): string {
  if (operator === undefined) return `lietuva-mcp-sodra/${VERSION} (+${HOME})`
  if (!OPERATOR.test(operator)) {
    throw new ConfigError(
      'LIETUVA_MCP_OPERATOR must be a name such as example.com: letters, digits, dots and hyphens, at most 100.',
    )
  }
  return `lietuva-mcp-sodra/${VERSION} (+${HOME}; operated by ${operator})`
}
