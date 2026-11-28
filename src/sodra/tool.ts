import { today } from '#markdown'
import type { Tool } from '#mcp/server'
import { codeFrom, EXAMPLE_CODE } from '#sodra/args'
import { employerOf } from '#sodra/employer'
import { employerMarkdown } from '#sodra/markdown'
import { MONTHS } from '#sodra/months'
import type { Sodra } from '#sodra/sodra'

export function employerTool(sodra: Sodra): Tool {
  return {
    name: 'sodra_employer',
    description:
      "One Lithuanian employer in the social insurance fund's (Sodra's) open company data on atvira.sodra.lt, by " +
      'its 9-digit company code, answered in Markdown: its name, municipality and economic activity (EVRK code ' +
      `and name, or — where Sodra lists none), then a table of the latest ${MONTHS} months Sodra lists for it, ` +
      'newest first, a row each: insured (people insured on the last day of the month), average wage (average ' +
      'gross monthly pay, in euros, of its employees on employment contracts and civil servants), insured II and ' +
      "average wage II (the same for Sodra's second group: author's, sports and performer's contracts, " +
      'tantiemes) and contributions (state social insurance contributions calculated for the month, in euros). ' +
      'Sodra withholds an average wage, and the contributions, where 3 people or fewer are behind them: those ' +
      'are —. Then its debt: what it owed Sodra (contributions, fines and late-payment interest, in euros) and ' +
      'the deferred part of it, on the last day of its latest month, or a sentence saying Sodra published none ' +
      'for that month. Sodra publishes a month by the end of the next. Names are in Lithuanian, as Sodra writes ' +
      "them; the last line names Sodra and the employer's page there, to credit with what you use. A code Sodra " +
      'lists no employer under is an error. Natural persons are never answered.',
    inputSchema: {
      type: 'object',
      properties: {
        code: {
          type: 'string',
          pattern: '^[1-9][0-9]{8}$',
          description: `The employer's 9-digit company code (įmonės kodas), such as ${EXAMPLE_CODE}.`,
        },
      },
      required: ['code'],
    },
    annotations: {
      title: "Read a Lithuanian employer's Sodra data",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    async handle(args, signal) {
      const employer = await employerOf(sodra, codeFrom(args), signal)
      return [{ type: 'text', text: employerMarkdown(employer, today()) }]
    },
  }
}
