import type { DataService } from '#edas/data-service'
import { accountSourceLine } from '#edas/markdown'
import { MISSING, table, today } from '#markdown'
import type { Tool } from '#mcp/server'

/** The notices this server drafts, and the tool that does each. */
export const DRAFTING: Record<string, string> = { SAM: 'sodra_sam_draft' }

export function formsTool(edas: DataService): Tool {
  return {
    name: 'sodra_forms',
    description:
      "The notices (SD pranešimai) Sodra accepts from this employer's EDAS account through its DataService, " +
      'answered in Markdown: a table of each form code, the version Sodra accepts now, and the tool of this server ' +
      'that drafts it, or — where none does. Read from Sodra each time. Without an EDAS account (SODRA_USER and ' +
      'SODRA_PASSWORD) it answers how to set one up.',
    inputSchema: { type: 'object', properties: {} },
    annotations: {
      title: 'List the notices Sodra accepts',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    async handle(_args, signal) {
      const forms = await edas.forms(signal)
      const rows = forms.map((form) => {
        const tool = DRAFTING[form.code]
        return [form.code, form.version, tool === undefined ? MISSING : `\`${tool}\``]
      })
      const text = [
        '## Notices Sodra accepts from this account',
        '### Forms',
        table(['Form', 'Version', 'Drafted by'], rows),
        accountSourceLine(today()),
      ].join('\n\n')
      return [{ type: 'text', text }]
    },
  }
}
