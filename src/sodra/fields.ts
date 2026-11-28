import { UnreadableError } from '#errors/unreadable-error'
import { isRecord } from '#mcp/server'

/** An answer's text as JSON, or an UnreadableError: an outage page is no list of Sodra's. */
export function parsed(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    throw new UnreadableError()
  }
}

/** An answer that must be a list: anything else is not Sodra's, and no rows in its place would be. */
export function listOf(answer: unknown): unknown[] {
  if (!Array.isArray(answer)) throw new UnreadableError()
  return answer
}

/** One row's fields, or an UnreadableError for a row that is no object. */
export function fieldsOf(row: unknown): Record<string, unknown> {
  if (!isRecord(row)) throw new UnreadableError()
  return row
}

/** A whole number from 0 up that every row has: missing, the row is not Sodra's. */
export function count(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new UnreadableError()
  }
  return value
}

/** An amount in euros a row may leave out, as Sodra does for an employer of 3 insured or fewer. */
export function amountOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new UnreadableError()
  return value
}

/** Text every row has: missing or empty, the row is not Sodra's. */
export function text(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') throw new UnreadableError()
  return value.trim()
}

/** Text a row may leave out: null where it does, or where it is empty. */
export function textOrNull(value: unknown): string | null {
  if (value === null || value === undefined) return null
  if (typeof value !== 'string') throw new UnreadableError()
  return value.trim() === '' ? null : value.trim()
}
