/**
 * SOAP 1.2 as Sodra's DataService speaks it: one envelope per call, the EDAS user name and password as a WS-Security
 * UsernameToken in plain text (its policy is UsernameToken 1.1), the document inline as base64 (tried 2026-11-29: no
 * MTOM needed). Answers are read for the few elements each call returns, never parsed as a whole.
 */

const SOAP_12 = 'http://www.w3.org/2003/05/soap-envelope'
const WSSE = 'http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd'
const PASSWORD_TEXT =
  'http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordText'
/** The DataService's types namespace, which every operation's element is in. */
const TYPES = 'http://types.data.external.ws.edas.sodra.epr.lt'

export const CONTENT_TYPE = 'application/soap+xml; charset=utf-8'

/** Who signs in: the EDAS user and the password it set for the DataService. */
export type Token = { user: string; password: string }

/** A fault Sodra answered: its own code (WSDATA-0 to WSDATA-9) and message, as it wrote them. */
export type Fault = { code: string; message: string }

/** Text as XML may carry it: the five characters that would end it or open markup, escaped. */
export function escaped(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

/** Escaped XML text read back: what Sodra escapes in a link, and the numeric references it may use. */
export function unescaped(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&')
}

/** One operation's envelope: the token in the header, the operation's element with its parts in the body. */
export function envelope(token: Token, operation: string, parts: string): string {
  const security =
    `<wsse:Security xmlns:wsse="${WSSE}" s:mustUnderstand="true"><wsse:UsernameToken>` +
    `<wsse:Username>${escaped(token.user)}</wsse:Username>` +
    `<wsse:Password Type="${PASSWORD_TEXT}">${escaped(token.password)}</wsse:Password>` +
    '</wsse:UsernameToken></wsse:Security>'
  const body =
    parts === ''
      ? `<t:${operation} xmlns:t="${TYPES}"/>`
      : `<t:${operation} xmlns:t="${TYPES}">${parts}</t:${operation}>`
  return `<s:Envelope xmlns:s="${SOAP_12}"><s:Header>${security}</s:Header><s:Body>${body}</s:Body></s:Envelope>`
}

/** One part of an operation: an element of no namespace, as the DataService's schema has them. */
export function part(name: string, value: string): string {
  return `<${name}>${escaped(value)}</${name}>`
}

/** The text of every element named name, with or without a prefix, in the order the answer has them. */
export function texts(xml: string, name: string): string[] {
  const pattern = new RegExp(`<(?:[\\w.-]+:)?${name}>([^<]*)</(?:[\\w.-]+:)?${name}>`, 'g')
  return [...xml.matchAll(pattern)].map((match) => unescaped(match[1] ?? ''))
}

/** The fault an answer carries, or null for an answer that is none. */
export function faultOf(xml: string): Fault | null {
  if (!/<(?:[\w.-]+:)?Fault>/.test(xml)) return null
  const [code] = texts(xml, 'errorCode')
  const [message] = texts(xml, 'errorMsg')
  if (code !== undefined) return { code, message: message ?? '' }
  // A fault before the DataService read the call (no token, a malformed envelope): SOAP's own reason.
  return { code: 'SOAP', message: (texts(xml, 'Text')[0] ?? '').replace(/\s+/g, ' ').trim() }
}

/** Whether an answer is an envelope at all, rather than an outage page or a proxy's. */
export function isEnvelope(xml: string): boolean {
  return /^(?:<\?xml[^>]*\?>\s*)?<(?:[\w.-]+:)?Envelope[\s>]/.test(xml.trimStart())
}
