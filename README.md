# sodra-mcp

[![ci](https://github.com/lietuva-mcp/sodra/actions/workflows/ci.yml/badge.svg)](https://github.com/lietuva-mcp/sodra/actions/workflows/ci.yml)

Lithuania's social insurance fund (Valstybinio socialinio draudimo fondo valdyba, Sodra) for Claude and any MCP
client, and an employer's Sodra work in one place. Ask "how many people does the company with code 121215434 employ,
and what is their average wage?" and it reads Sodra's open company data on
[atvira.sodra.lt](https://atvira.sodra.lt/imones/). Ask "what does 2000 EUR gross pay net, and what does it cost us?"
or "when is November's SAM due?" and it works them out. Give it your own employer account and "draft November's
SAM" puts the notice in your EDAS, ready for you to sign.

Zero dependencies: Node's own `fetch`, and nothing else.

**Lietuviškai:** Sodros atviri duomenys apie bet kurį darbdavį: apdraustųjų skaičius, vidutinis atlyginimas, įmokos ir skola. Taip pat darbuotojo mėnesio atlyginimas su mokesčiais, SAM, 1-SD ir 2-SD terminai, o prisijungus prie savo EDAS paskyros – nepasirašytas SAM juodraštis. Kaip įsidiegti: [lietuva.dev/lt/mcp/sodra](https://lietuva.dev/lt/mcp/sodra).

---

## What it can do

| Tool | What it answers |
| --- | --- |
| `sodra_employer` | One employer by its 9-digit company code: its name, municipality and economic activity; its latest 12 months, newest first, each with the people it insured, their average gross wage, Sodra's second group (author's, sports and performer's contracts, tantiemes) and the social insurance contributions calculated; and what it owed Sodra, with the deferred part, on the last day of its latest month. |
| `sodra_payroll` | One employee's month, from a gross pay or back from a net one, for 2025 or 2026: VSD and PSD withheld, the II pillar, the NPD, GPM, the net pay, the employer's contributions by contract and accident group, the pay's cost, the MMA floor, and what goes to Sodra (code 252) and VMI (code 1311). |
| `sodra_deadlines` | When a month's SAM and contributions are due, and the 1-SD for work starting on a day or the 2-SD for employment ending on one, past weekends and the holidays of the Labour Code. |
| `sodra_forms` | With your account: the notices Sodra accepts from it now, and which this server drafts. |
| `sodra_sam_draft` | With your account: the month's SAM notice, built from the people and incomes you give and uploaded to your EDAS as an unsigned draft; answers the draft's id, the totals and the link to check and sign it. |
| `sodra_status` | With your account: a document's state (draft, processing, accepted, rejected) and, while it is unsigned, a fresh link to sign it. |

The answer is Markdown: a heading with the employer's name and code, its municipality and activity, a table of its
months, its debt, and a last line crediting Sodra and the employer's page. Sodra withholds an average wage and the
contributions where 3 people or fewer are behind them; those are `—`. Sodra publishes a month by the end of the next, so late in November the latest is October. Names are in
Lithuanian, as Sodra writes them; amounts are in euros.

What it does not do: find an employer by its name (the Register of Legal Entities does, for example with
[@lietuva-mcp/jar](https://github.com/lietuva-mcp/jar)'s `jar_search`), answer months before the latest 12, read the
medians, quartiles and averages by sex or the daily debtor list that Sodra publishes as files on
[sodra.lt](https://sodra.lt/viesi-draudeju-duomenys), draft the 1-SD and 2-SD notices (yet), or sign, submit or pay
anything: a person does that in EDAS and the bank.

---

## Install it

You need Node.js 22 or newer (`node --version`; get it from [nodejs.org](https://nodejs.org)).

**Claude Code**

```sh
claude mcp add sodra -- npx -y @lietuva-mcp/sodra
```

**Claude Desktop**: Settings → Developer → Edit Config, and add:

```json
{
  "mcpServers": {
    "sodra": { "command": "npx", "args": ["-y", "@lietuva-mcp/sodra"] }
  }
}
```

Any other MCP client: run `npx -y @lietuva-mcp/sodra` as a stdio server.

---

## Your own employer account

`sodra_forms`, `sodra_sam_draft` and `sodra_status` use Sodra's DataService, the interface Sodra offers employers'
own systems ([its instructions](https://sodra.lt/edas-dataservice-public-versionpdf?kam=draudejams)). They work once
the server is started with your EDAS user name and a password you set for the DataService; until then each answers
these steps, and sends Sodra nothing:

1. Sign in to [EDAS](https://draudejai.sodra.lt) and choose the employer.
2. Mano nustatymai → Tinklinė sąsaja: "Ar norite naudotis tinkline sąsaja?" Taip. The user name is shown there. Type a
   password of 10 to 14 characters with a digit and a special character (or press Generuoti slaptažodį), and press
   Išsaugoti pasirinkimus.
3. Start the server with both:

```sh
claude mcp add sodra -e SODRA_USER=<user name> -e SODRA_PASSWORD=<password> -- npx -y @lietuva-mcp/sodra
```

What to know:

- **It drafts; you sign.** A draft is uploaded unsigned. It is submitted only when a person opens the link, checks it
  (Tikrinti), signs it (Mobile-ID, Smart-ID or an e-signature) and submits it in EDAS. A draft not wanted is deleted
  in EDAS, Formos ir šablonai.
- **The DataService works for every employer your EDAS user represents.** The notice names its employer by code; check
  the code before you sign.
- **One wrong password stops it.** Sodra blocks the DataService after five failed sign-ins in a row, so after one
  refusal the server sends nothing more until it is restarted with a corrected user name or password.
- **Keep the user name and password private.** EDAS user names contain the person's personal code. Put them in your
  MCP client's environment, never in a repository or a shared config.
- **A SAM only after the month ends.** Sodra refuses a month's SAM before the month is over (EDAS error C2579), so
  the server refuses it first.
- **Personal codes need not be typed.** `personCode`, `insuranceSeries` and `insuranceNumber` may be written as
  `$env:NAME`: the server reads that environment variable where it runs, so the value never enters the conversation.
- **Personal codes go one way.** Each person's code is checked (its check digit, and listed once) and sent to Sodra in
  the notice; it is never repeated in an answer or an error, and nothing is stored.
- **A SAM is built as Sodra writes it**: FFDATA per Sodra's
  [structure description](https://sodra.lt/sam-strukturos-aprasas?kam=draudejams), six people to an appendix page,
  each person's contributions at their whole rate rounded to cents. A one-person draft is, field for field, the file
  EDAS itself makes.

---

## How it treats Sodra

- **It asks only about the employer asked about.** Sodra publishes its company data two ways: whole files on its
  [datasets page](https://atvira.sodra.lt/imones/rinkiniai/index.html) (2026's ten months so far are 13 MB zipped,
  159 MB of CSV; a month of daily figures, debt among them, 22 MB zipped), and an employer's own page, which reads that employer's
  figures as JSON. This server reads what the page reads, and nothing else: the employer's months (about 50 KB),
  then its debt and its deferred debt in its latest month (about 1 KB each). Three small requests a call, the
  deferred debt left out where no debt is published; it never downloads a file of every employer.
- **It says who it is.** Every request carries
  `lietuva-mcp-sodra/<version> (+https://github.com/lietuva-mcp/sodra)` as its user agent, never a browser's.
- **It is paced.** At most one request every half second, the first at once, so a call takes about a second. A call
  whose turn is more than five seconds off is refused, not queued.
- **It takes no for an answer.** A refusal (403, 429, 503, a server error, a bot check, anything but the answer) is
  reported once and never retried or worked around. A redirect is followed only on atvira.sodra.lt itself, at most 3
  times.
- **It keeps nothing.** No cookies, no cache: each open-data call is a fresh anonymous visit. The account tools sign
  in to the DataService with each call, through their own pace, and are never retried.
- **Pay is worked out here.** `sodra_payroll` and `sodra_deadlines` ask nothing of Sodra or VMI: the year's rates (MMA,
  VSD, PSD, II pillar, employer rates, GPM, NPD) are in the server, each from
  [Sodra's](https://sodra.lt/imoku-tarifai/imoku-tarifai-taikomi-uz-samdomus-darbuotojus) and
  [VMI's](https://www.vmi.lt/evmi/npd-pnpd-taikymas-20-str.-1) published pages, credited in the answer.
- **It leaves people alone.** It takes only a legal entity's 9-digit code, and answers only the rows Sodra lists
  under that code: a natural person, a sole trader on individual activity among them, has none, so is never
  answered, and a code that is not a company's is not repeated back.

robots.txt: atvira.sodra.lt has none (404), so nothing is disallowed. Terms: neither atvira.sodra.lt nor
sodra.lt has terms of use for this data.

Hosting it for other people? Set `LIETUVA_MCP_OPERATOR` to your name, such as `example.org`, and the user agent says
`operated by example.org`, so Sodra knows whose many requests come from your address.

---

## The data and its licence

The data is Sodra's: the figures the Law on State Social Insurance (article 15, part 3) makes public for every
employer, which Sodra publishes as "Atviri įmonių duomenys" (open company data). atvira.sodra.lt states no licence of
its own. The Law on the Right to Obtain Information and on the Re-use of Data (VIII-1524) lets anyone re-use it,
naming its source and the date it was obtained, and the datasets Sodra lists on
[data.gov.lt](https://data.gov.lt/datasets/1508/) are CC BY 4.0. Every answer ends with its attribution, the
employer's own page and the day it was read:
`_Source: Valstybinio socialinio draudimo fondo valdyba (Sodra), Atviri įmonių duomenys: https://atvira.sodra.lt/imones/detaliai/index.html?code=42307, public pages, read <date>._`
Pass it on with what you use; the months and the debt's "As of" date the figures.

---

## Develop

```sh
pnpm install
pnpm test        # node --test, against fakes of atvira.sodra.lt and the DataService on 127.0.0.1
pnpm typecheck
pnpm lint
pnpm build       # dist/main.js, the published bundle
```

Contributing needs Node 24, which runs the TypeScript sources directly. The fakes answer with Sodra's own answers,
saved in `fixtures/` (2026-11-28, and `fixtures/edas/` 2026-11-29 from a real employer's account, every id, session,
name and code made up) and trimmed to their last months.

Not affiliated with Sodra.

## License

The code is MIT. The data it reads is Sodra's (see above).
