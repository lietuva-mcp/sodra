import { ArgumentError } from '#errors/argument-error'

/** A Lithuanian legal entity's code: nine digits, as every JAR code Sodra's open company data lists is (2026-11-28). */
const ENTITY_CODE = /^[1-9]\d{8}$/

/** An example code for the tool to show: Telia Lietuva, AB. */
export const EXAMPLE_CODE = '121215434'

/**
 * A sodra_employer call's code, as the string the tool lists or as the number an agent may send: the digits of a
 * number as JSON writes it, so one with a leading zero, which would be another number, is no code. What was sent is
 * never repeated back: it may be a person's own code.
 */
export function codeFrom(args: Record<string, unknown>): string {
  const { code } = args
  const written = typeof code === 'number' && Number.isSafeInteger(code) ? String(code) : code
  if (typeof written !== 'string' || !ENTITY_CODE.test(written)) {
    throw new ArgumentError(
      `code must be a Lithuanian legal entity's 9-digit code (įmonės kodas), such as ${EXAMPLE_CODE}`,
    )
  }
  return written
}
