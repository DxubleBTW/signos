import type { ServerErrorCode } from '@shared/protocol'

/** A refusal from the SignOS server, or no answer at all. `message` can be shown to the user. */
export class ServerError extends Error {
  constructor(
    public code: ServerErrorCode | 'offline',
    message: string
  ) {
    super(message)
    this.name = 'ServerError'
  }
}
