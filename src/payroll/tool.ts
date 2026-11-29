import { ArgumentError } from '#errors/argument-error'
import { today } from '#markdown'
import type { Tool } from '#mcp/server'
import { MAX_PAY, questionFrom } from '#payroll/args'
import { payslipMarkdown } from '#payroll/markdown'
import { grossFor, payslip } from '#payroll/payroll'
import { ACCIDENT_GROUPS, Contract, YEARS } from '#payroll/rates'

export function payrollTool(): Tool {
  return {
    name: 'sodra_payroll',
    description:
      "One Lithuanian employee's monthly pay worked out from a gross pay, or back from a net one, for a year this " +
      `server has the published rates of (${YEARS.join(', ')}), answered in Markdown: the employee's lines (gross, ` +
      'VSD and PSD withheld, the II pillar where the employee accumulates, the NPD where this employer applies it, ' +
      "GPM at 20 % and the net pay), the employer's contributions and the pay's cost, and what is paid to Sodra " +
      '(code 252, at the whole rate the SAM reports, on the pay or on the MMA where the floor applies) and to VMI ' +
      "(code 1311). Amounts are rounded half up to cents as Sodra rounds them; the employer's part is what Sodra " +
      'is paid less what was withheld. A net is worked back to the least gross that pays it. Nothing is asked of ' +
      'Sodra or VMI: the rates are in the server, each credited in the last line.',
    inputSchema: {
      type: 'object',
      properties: {
        year: { type: 'integer', enum: YEARS, description: 'The year the pay is for.' },
        gross: {
          type: 'number',
          minimum: 0,
          maximum: MAX_PAY,
          description: 'The gross monthly pay in euros, such as 2000. Give this or net, not both.',
        },
        net: {
          type: 'number',
          minimum: 0,
          maximum: MAX_PAY,
          description:
            'The net monthly pay in euros to work the gross back from. Give this or gross, not both.',
        },
        npd: {
          type: 'boolean',
          description:
            'Whether this employer applies the NPD (the employee asked it to; it is applied at one employer only).',
        },
        secondPillar: {
          type: 'boolean',
          description:
            'Whether the employee accumulates a pension in the II pillar (3 % more withheld).',
        },
        contract: {
          type: 'string',
          enum: [Contract.indefinite, Contract.fixedTerm],
          description:
            'The employment contract: indefinite (neterminuota) or fixed-term (terminuota).',
        },
        accidentGroup: {
          type: 'integer',
          enum: [...ACCIDENT_GROUPS],
          description:
            "The employer's accidents at work insurance group, 1 to 4; 1 for most offices.",
        },
        floor: {
          type: 'boolean',
          description:
            'Whether contributions are due on at least the MMA: true unless the employee works for another employer ' +
            'or is insured by the state that month, gets a pension, is 24 or younger, or another exception of ' +
            "Sodra's applies.",
        },
      },
      required: ['year', 'npd', 'secondPillar', 'contract', 'accidentGroup', 'floor'],
    },
    annotations: {
      title: "Work out a Lithuanian employee's pay",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    async handle(args) {
      const question = questionFrom(args)
      const gross = question.gross ?? grossFor(question.net ?? 0, question.terms)
      if (gross === null) throw new ArgumentError('net must be one a monthly pay can reach')
      const text = payslipMarkdown(payslip(gross, question.terms), question.terms, today())
      return [{ type: 'text', text }]
    },
  }
}
