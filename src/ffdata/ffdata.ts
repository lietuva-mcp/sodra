import { escaped } from '#edas/soap'

/**
 * FFDATA, the XML Sodra's notices are written in (ABBYY eFormFiller's format; Sodra's structure descriptions, part
 * I): the form it fills, how its pages group, and every page's every field. One file is one notice.
 */

/** A field and its value, written as Sodra's forms write values: text, YYYY-MM-DD, 1234,56, or 0 and 1. */
export type Field = readonly [name: string, value: string]

/** One page: the page definition it fills (SAM, SAM3SD…) and every field that definition has. */
export type Page = { definition: string; fields: readonly Field[] }

/** A group of pages, as DocumentPages lists them: its name, its own pages, and the groups within it. */
export type Group = { name: string; pages: readonly string[]; groups: readonly Group[] }

/** Who made the file, and when, as its root element says. */
export type Made = { app: string; login: string; on: string }

export type Notice = { formDefId: string; group: Group; pages: readonly Page[]; made: Made }

function group(of: Group): string {
  const pages = of.pages.map((page) => `<ListPage>${escaped(page)}</ListPage>`).join('')
  return `<Group Name="${escaped(of.name)}"><ListPages>${pages}</ListPages>${of.groups.map(group).join('')}</Group>`
}

function page(of: Page, number: number): string {
  const fields = of.fields
    .map(([name, value]) => `<Field Name="${escaped(name)}">${escaped(value)}</Field>`)
    .join('')
  return (
    `<Page PageDefName="${escaped(of.definition)}" PageNumber="${number}">` +
    `<Fields Count="${of.fields.length}">${fields}</Fields></Page>`
  )
}

/** The notice as an FFDATA file, UTF-8 without a BOM, as the DataService takes it. */
export function ffdata(notice: Notice): string {
  const { made } = notice
  const pages = notice.pages.map((p, at) => page(p, at + 1)).join('')
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    `<FFData Version="1" CreatedByApp="${escaped(made.app)}" CreatedByLogin="${escaped(made.login)}" ` +
    `CreatedOn="${escaped(made.on)}">` +
    `<Form FormDefId="${escaped(notice.formDefId)}" FormLocation="">` +
    `<DocumentPages>${group(notice.group)}</DocumentPages>` +
    `<Pages Count="${notice.pages.length}">${pages}</Pages>` +
    '</Form></FFData>'
  )
}
