/** A Lithuanian personal code (asmens kodas): 11 digits, the first 1 to 6, the last a check digit. */
const SHAPE = /^[1-6]\d{10}$/

const FIRST = [1, 2, 3, 4, 5, 6, 7, 8, 9, 1]
const SECOND = [3, 4, 5, 6, 7, 8, 9, 1, 2, 3]

function weighted(digits: number[], weights: number[]): number {
  return weights.reduce((sum, weight, at) => sum + weight * (digits[at] ?? 0), 0) % 11
}

/** Whether code is a personal code whose check digit is right, as the population register computes it. */
export function isPersonalCode(code: string): boolean {
  if (!SHAPE.test(code)) return false
  const digits = [...code].map(Number)
  let check = weighted(digits, FIRST)
  if (check === 10) check = weighted(digits, SECOND) % 10
  return check === digits[10]
}
