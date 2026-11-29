/**
 * Money in whole cents and rates in hundredths of a percent, so every sum is exact: 7,05 EUR at 21,27 % is
 * 705 × 2127 / 10000 = 149,9535 cents, rounded half up to 150, as Sodra rounds a person's contributions.
 */

/** Cents in a euro amount given with at most two decimals (checked where it is read). */
export function centsOf(eur: number): number {
  return Math.round(eur * 100)
}

/** Hundredths of a percent in a rate given with at most two decimals: 21.27 % is 2127. */
export function basisOf(percent: number): number {
  return Math.round(percent * 100)
}

/** A percentage of an amount, in cents, rounded half up: amounts here are never negative. */
export function share(cents: number, basis: number): number {
  return Math.floor((cents * basis + 5000) / 10000)
}

/** Cents as an answer writes euros: 1234.56. */
export function euros(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  const whole = Math.abs(cents)
  return `${sign}${Math.floor(whole / 100)}.${String(whole % 100).padStart(2, '0')}`
}

/** Cents as Sodra's forms write euros: 1234,56, with the Lithuanian decimal comma. */
export function lithuanian(cents: number): string {
  return euros(cents).replace('.', ',')
}

/** A rate as an answer writes it: 21.27 %. */
export function percent(basis: number): string {
  return `${euros(basis)} %`
}

/** Whether a number has at most two decimals, as a euro amount or a rate here must. */
export function hasCents(value: number): boolean {
  return Number.isFinite(value) && Math.abs(value * 100 - Math.round(value * 100)) < 1e-6
}
