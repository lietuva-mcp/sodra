import { after, before, dayOf, dueOf, fifteenthAfter, isoOf, onOrAfter } from '#deadlines/calendar'
import { ArgumentError } from '#errors/argument-error'
import { labelled, sourceLine, table, today } from '#markdown'
import type { Tool } from '#mcp/server'

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/

const RULES =
  'https://sodra.lt/formos-ir-sablonai/1-sd-pranesimo-pildymas-ir-pateikimas/1-sd-ir-2-sd-pranesimu-pateikimas-ir-pildymas, ' +
  'https://sodra.lt/formos-ir-sablonai/sam-pranesimo-pildymas-ir-pateikimas/sam-pranesimo-pateikimas-ir-pildymas'

function monthRows(text: unknown): string[][] {
  const match = typeof text === 'string' ? MONTH.exec(text) : null
  if (match === null) throw new ArgumentError('month must be the month reported, as YYYY-MM')
  const due = dueOf(onOrAfter(fifteenthAfter(Number(match[1]), Number(match[2]))))
  return [
    [`SAM for ${match[0]}`, due, '`sodra_sam_draft`, then a person signs it in EDAS'],
    [`Contributions for ${match[0]}, code 252`, due, 'a transfer to Sodra'],
  ]
}

function day(text: unknown, name: string): Date {
  const parsed = typeof text === 'string' ? dayOf(text) : null
  if (parsed === null) throw new ArgumentError(`${name} must be a day, as YYYY-MM-DD`)
  return parsed
}

export function deadlinesTool(): Tool {
  return {
    name: 'sodra_deadlines',
    description:
      "An employer's Sodra deadlines, answered in Markdown as a table of what is due, the day and how: for a month, " +
      'its SAM notice and its contributions (code 252), due on the 15th of the next month; for work starting on a ' +
      'day, the 1-SD notice, due the working day before; for employment ending on a day, the 2-SD, due the next ' +
      'working day. A due day that is not a working day moves to the next one; holidays are those of Darbo kodeksas, ' +
      '123 str., Easter included. Give any of month, starts and ends.',
    inputSchema: {
      type: 'object',
      properties: {
        month: { type: 'string', pattern: MONTH.source, description: 'A month reported, YYYY-MM.' },
        starts: {
          type: 'string',
          format: 'date',
          description: 'The day a person starts work, YYYY-MM-DD.',
        },
        ends: {
          type: 'string',
          format: 'date',
          description: "The day a person's employment ends, YYYY-MM-DD.",
        },
      },
    },
    annotations: {
      title: "List an employer's Sodra deadlines",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    async handle(args) {
      const rows: string[][] = []
      if (args.month !== undefined) rows.push(...monthRows(args.month))
      if (args.starts !== undefined) {
        const starts = day(args.starts, 'starts')
        rows.push([`1-SD for work starting ${isoOf(starts)}`, dueOf(before(starts)), 'EDAS'])
      }
      if (args.ends !== undefined) {
        const ends = day(args.ends, 'ends')
        rows.push([`2-SD for employment ending ${isoOf(ends)}`, dueOf(after(ends)), 'EDAS'])
      }
      if (rows.length === 0)
        throw new ArgumentError('at least one of month, starts and ends must be given')
      const text = [
        '## Sodra deadlines',
        '### Deadlines',
        table(['What', 'Due', 'How'], rows),
        labelled(
          'Working days',
          'Monday to Friday, less the holidays of Darbo kodeksas, 123 str.; a due day that is none moves to the next',
        ),
        sourceLine(
          { name: `Sodra, the notices' rules at ${RULES}`, licence: 'public pages' },
          today(),
        ),
      ].join('\n\n')
      return [{ type: 'text', text }]
    },
  }
}
