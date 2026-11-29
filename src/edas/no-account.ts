import type { DataService } from '#edas/data-service'
import type { Draft, Form, Status } from '#edas/edas'
import { NotSetUpError } from '#errors/not-set-up-error'

/** The DataService of a server started without an EDAS account: every call answers how to set one up. */
export class NoAccount implements DataService {
  ready(): void {
    throw new NotSetUpError()
  }

  forms(): Promise<Form[]> {
    return Promise.reject(new NotSetUpError())
  }

  upload(): Promise<Draft> {
    return Promise.reject(new NotSetUpError())
  }

  status(): Promise<Status> {
    return Promise.reject(new NotSetUpError())
  }

  link(): Promise<string> {
    return Promise.reject(new NotSetUpError())
  }
}
