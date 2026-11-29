import type { Draft, Form, Status } from '#edas/edas'

/** What the account tools ask of Sodra's DataService: answered by the account, or refused where there is none. */
export type DataService = {
  /** Throws why no call can be sent now (no account, or one Sodra refused); returns when one can. */
  ready(): void
  forms(signal: AbortSignal): Promise<Form[]>
  upload(name: string, document: string, signal: AbortSignal): Promise<Draft>
  status(id: string, signal: AbortSignal): Promise<Status>
  link(id: string, signal: AbortSignal): Promise<string>
}
