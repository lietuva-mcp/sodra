import { type Source, sourceLine } from '#markdown'

/** Whose answers the account tools give: Sodra's, from the employer's own account. */
export const ACCOUNT_SOURCE: Source = {
  name: 'Valstybinio socialinio draudimo fondo valdyba (Sodra), EDAS DataService',
  licence: "the employer's own account",
}

/** An account answer's last line. */
export function accountSourceLine(read: string): string {
  return sourceLine(ACCOUNT_SOURCE, read)
}
