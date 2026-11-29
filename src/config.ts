import { ConfigError } from '#errors/config-error'
import { PACE_MS } from '#site/pacer'
import { VERSION } from '#version'

/** Sodra's open data site: its employer pages, and the JSON those pages read. */
export const ORIGIN = 'https://atvira.sodra.lt'

/** Where Sodra's DataService for employers' own systems answers (EDAS, the employer's account). */
export const EDAS_ORIGIN = 'https://draudejai.sodra.lt'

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
  /** The employer's EDAS account the account tools sign in to, or null where none is set and they are not served. */
  account: Account | null
  /** The environment the server was started with, which a call's `$env:` values are read from. */
  env: Readonly<Record<string, string | undefined>>
}

/** An EDAS user and the password it set for the DataService (EDAS, Mano nustatymai, Tinklinė sąsaja). */
export type Account = { origin: URL; user: string; password: string }

/**
 * The config this process's environment describes. LIETUVA_MCP_OPERATOR is for whoever hosts the server for others:
 * their name goes into the user agent, so a site seeing many people's requests from one address knows whose they are.
 */
export function configFrom(env: Record<string, string | undefined>): Config {
  return {
    origin: new URL(ORIGIN),
    pace: PACE_MS,
    userAgent: userAgent(env.LIETUVA_MCP_OPERATOR),
    account: accountFrom(env.SODRA_USER, env.SODRA_PASSWORD),
    env,
  }
}

/** Both set, or neither: one alone is a mistake said at start, never a server half signed in. */
function accountFrom(user: string | undefined, password: string | undefined): Account | null {
  const name = user === '' ? undefined : user
  const secret = password === '' ? undefined : password
  if (name === undefined && secret === undefined) return null
  if (name === undefined || secret === undefined) {
    throw new ConfigError(
      'SODRA_USER and SODRA_PASSWORD go together: set both (the EDAS user name and the password set for the ' +
        'DataService in EDAS, Mano nustatymai, Tinklinė sąsaja) or neither.',
    )
  }
  return { origin: new URL(EDAS_ORIGIN), user: name, password: secret }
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
