import assert from 'node:assert/strict'

/** One `###` part of an answer, from its heading to the next part or the source line. */
export function partOf(answer: string, heading: string): string {
  const from = answer.indexOf(`\n### ${heading}\n`)
  assert.ok(from >= 0, `no ${heading} in ${answer}`)
  const rest = answer.slice(from + 1)
  return rest.slice(0, rest.search(/\n(?:### |_Source: )/))
}

/** The rows of the table in one part of an answer, each its cells. */
export function rowsOf(answer: string, heading: string): string[][] {
  return partOf(answer, heading)
    .split('\n')
    .filter((line) => line.startsWith('| '))
    .slice(2)
    .map((line) => line.slice(2, -2).split(' | '))
}
