import type { DataService } from '#edas/data-service'
import { DocumentState, STATE_MEANING } from '#edas/edas'
import { accountSourceLine } from '#edas/markdown'
import { ArgumentError } from '#errors/argument-error'
import { inline, labelled, today } from '#markdown'
import type { Tool } from '#mcp/server'

/** Sodra's document ids are UUIDs, as uploadEdasDraft answers them. */
const DOCUMENT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const EXAMPLE_ID = 'd1e611e4-5af9-4f9d-ad8a-4526528c5b45'

function idFrom(args: Record<string, unknown>): string {
  const { id } = args
  if (typeof id !== 'string' || !DOCUMENT_ID.test(id)) {
    throw new ArgumentError(
      `id must be the document id Sodra gave when the draft was uploaded, such as ${EXAMPLE_ID}`,
    )
  }
  return id.toLowerCase()
}

export function statusTool(edas: DataService): Tool {
  return {
    name: 'sodra_status',
    description:
      "One document this employer's EDAS account uploaded to Sodra, by the id Sodra gave it, answered in Markdown: " +
      'its state as Sodra codes it (DRF an unsigned draft, NST signed but not submitted, PRC being processed, FNS ' +
      "accepted, ERR rejected for errors, ARC archived) with Sodra's own words for it, and, while it is an unsigned " +
      'draft, a fresh link that opens it in EDAS for a person to check, sign and submit. Links last a limited time: ' +
      'ask again for a new one. An id Sodra has no document for, or one deleted in EDAS, is an error. Without an ' +
      'EDAS account (SODRA_USER and SODRA_PASSWORD) it answers how to set one up.',
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          pattern: DOCUMENT_ID.source,
          description: `The document id Sodra gave the upload, such as ${EXAMPLE_ID}.`,
        },
      },
      required: ['id'],
    },
    annotations: {
      title: 'Read a Sodra document state',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    async handle(args, signal) {
      const id = idFrom(args)
      const status = await edas.status(id, signal)
      const lines = [
        labelled(
          'State',
          `${status.state}, ${STATE_MEANING[status.state]} (Sodra: ${inline(status.description)})`,
        ),
      ]
      if (status.state === DocumentState.DRF) {
        lines.push(labelled('Sign it in EDAS', await edas.link(id, signal)))
      }
      const text = [`## Sodra document ${id}`, lines.join('\n'), accountSourceLine(today())].join(
        '\n\n',
      )
      return [{ type: 'text', text }]
    },
  }
}
