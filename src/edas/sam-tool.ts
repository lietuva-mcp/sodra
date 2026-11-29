import type { DataService } from '#edas/data-service'
import { accountSourceLine } from '#edas/markdown'
import { type Environment, MAX_PEOPLE, samFrom } from '#edas/sam-args'
import { ffdata } from '#ffdata/ffdata'
import { type Sam, samNotice } from '#ffdata/sam'
import { labelled, table, today } from '#markdown'
import type { Tool } from '#mcp/server'
import { MAX_PAY } from '#payroll/args'
import { euros, percent } from '#payroll/money'
import { ACCIDENT_GROUPS, Contract } from '#payroll/rates'
import { VERSION } from '#version'

function period(sam: Sam): string {
  return `${sam.year}-${String(sam.month).padStart(2, '0')}`
}

function draftMarkdown(sam: Sam, draft: { id: string; link: string }): string {
  const total = (of: (p: Sam['people'][number]) => number) =>
    sam.people.reduce((sum, person) => sum + of(person), 0)
  const rows = sam.people.map((person, at) => [
    String(at + 1),
    `${person.firstName} ${person.lastName}`.toLocaleUpperCase('lt-LT'),
    euros(person.income),
    percent(person.basis),
    euros(person.contributions),
  ])
  return [
    `## SAM ${period(sam)}, a draft in Sodra`,
    [
      labelled('Insurer', `${sam.insurer.name.toLocaleUpperCase('lt-LT')} (${sam.insurer.code})`),
      labelled('Insured', String(sam.people.length)),
      labelled('Income (EUR)', euros(total((p) => p.income))),
      labelled('Contributions (EUR)', euros(total((p) => p.contributions))),
      labelled('Draft id', draft.id),
      labelled('Sign it in EDAS', draft.link),
    ].join('\n'),
    '### Insured',
    table(['Row', 'Name', 'Income (EUR)', 'Rate', 'Contributions (EUR)'], rows),
    'Nothing is submitted yet: a person opens the link, checks the draft (Tikrinti), then signs and submits it ' +
      'in EDAS. The link lasts a limited time; sodra_status gives a new one. The contributions are paid to Sodra ' +
      'with code 252 by the 15th of the next month.',
    accountSourceLine(today()),
  ].join('\n\n')
}

const TEXT = { type: 'string', maxLength: 68 }

export function samDraftTool(edas: DataService, env: Environment): Tool {
  return {
    name: 'sodra_sam_draft',
    description:
      "Drafts the month's SAM notice (Pranešimas apie apdraustuosius, version 07) in this employer's EDAS account " +
      "and answers in Markdown with the draft's id, a link that opens it in EDAS, the totals and a row per person. " +
      "Each person's contributions are the income at their whole rate (the employee's 19.5 %, 22.5 % with the II " +
      "pillar, plus the employer's by contract and accident group), rounded to cents, as the SAM reports them. The " +
      'draft is not submitted: a person checks, signs and submits it in EDAS through the link. Personal codes are ' +
      'checked and never repeated back; a personCode, insuranceSeries or insuranceNumber written as `$env:NAME` is ' +
      'read from that environment variable of this server, so it need not be typed into the call. The period must ' +
      'be a month that has ended. One call uploads one draft; calling again uploads another. Without an EDAS ' +
      'account (SODRA_USER and SODRA_PASSWORD) it answers how to set one up.',
    inputSchema: {
      type: 'object',
      properties: {
        period: {
          type: 'string',
          pattern: '^\\d{4}-(0[1-9]|1[0-2])$',
          description: 'The month reported, YYYY-MM.',
        },
        insurer: {
          type: 'object',
          properties: {
            name: { ...TEXT, description: "The employer's name, such as UAB Pavyzdys." },
            code: {
              type: 'string',
              pattern: '^\\d{7}$',
              description: "Sodra's 7-digit code for the employer (draudėjo kodas).",
            },
            companyCode: {
              type: 'string',
              pattern: '^[1-9]\\d{8}$',
              description: 'The 9-digit company code (įmonės kodas).',
            },
            phone: {
              type: 'string',
              maxLength: 15,
              description: "The employer's phone, if the notice should give it.",
            },
            address: {
              ...TEXT,
              description: "The employer's address, if the notice should give it.",
            },
            manager: {
              ...TEXT,
              description: 'The manager or authorised person signing: name and surname.',
            },
            preparer: {
              ...TEXT,
              description: 'Who prepared it: name, surname, phone, email, if given.',
            },
          },
          required: ['name', 'code', 'companyCode', 'manager'],
        },
        accidentGroup: {
          type: 'integer',
          enum: [...ACCIDENT_GROUPS],
          description:
            "The employer's accidents at work insurance group, 1 to 4; 1 for most offices.",
        },
        people: {
          type: 'array',
          minItems: 1,
          maxItems: MAX_PEOPLE,
          description: 'Every person insured that month, once each.',
          items: {
            type: 'object',
            properties: {
              personCode: {
                type: 'string',
                pattern: '^([1-6]\\d{10}|\\$env:[A-Z_][A-Z0-9_]{0,63})$',
                description:
                  'The personal code (asmens kodas), or `$env:NAME` to read it from an environment variable.',
              },
              firstName: TEXT,
              lastName: TEXT,
              income: {
                type: 'number',
                minimum: 0,
                maximum: MAX_PAY,
                description:
                  "The month's income contributions are calculated on, in euros (the gross pay, or the MMA where the floor applies).",
              },
              secondPillar: {
                type: 'boolean',
                description: 'Whether the person accumulates in the II pillar.',
              },
              contract: { type: 'string', enum: [Contract.indefinite, Contract.fixedTerm] },
              insuranceSeries: {
                type: 'string',
                pattern: '^([A-Za-z]{2}|\\$env:[A-Z_][A-Z0-9_]{0,63})$',
                description:
                  "The social insurance number's two letters, if known; with insuranceNumber.",
              },
              insuranceNumber: {
                type: 'string',
                pattern: '^(\\d{1,7}|\\$env:[A-Z_][A-Z0-9_]{0,63})$',
                description:
                  "The social insurance number's digits, if known; with insuranceSeries.",
              },
            },
            required: ['personCode', 'firstName', 'lastName', 'income', 'secondPillar', 'contract'],
          },
        },
      },
      required: ['period', 'insurer', 'accidentGroup', 'people'],
    },
    annotations: {
      title: 'Draft the SAM notice in Sodra',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    async handle(args, signal) {
      edas.ready()
      const day = today()
      const sam = samFrom(args, { day, env })
      const file = ffdata(
        samNotice(sam, { app: `lietuva-mcp-sodra ${VERSION}`, login: 'lietuva-mcp', on: day }),
      )
      const draft = await edas.upload(`SAM ${period(sam)}`, file, signal)
      return [{ type: 'text', text: draftMarkdown(sam, draft) }]
    },
  }
}
