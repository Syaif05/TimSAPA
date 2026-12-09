import { SPREADSHEET_ID } from '../../supabase/functions/pic-profiles/monitoringSource.js'
export { SPREADSHEET_ID, LINKED_SHEET_DATE, SHEET_SOURCES } from '../../supabase/functions/pic-profiles/monitoringSource.js'
export const monitoringCacheKey = (mode, date) => `monitoring:${SPREADSHEET_ID}:${mode}:${date}`
export const spreadsheetLink = gid => `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/edit#gid=${gid}`
export function jakartaDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}
export function dailySheetTitle(source, date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Tanggal sumber tidak valid.')
  const [year, month, day] = date.split('-').map(Number)
  const parsed = new Date(Date.UTC(year, month - 1, day))
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) throw new Error('Tanggal sumber tidak valid.')
  return `${source} ${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`
}

// Prefer an exact title. If only whitespace differs, require an unambiguous match.
export function findDailySheet(sheets, title) {
  const exact = sheets.find(sheet => sheet.properties.title === title)
  if (exact) return exact.properties
  const matches = sheets.filter(sheet => sheet.properties.title.trim() === title)
  return matches.length === 1 ? matches[0].properties : undefined
}

export const CONTACTS_SOURCE = {
  id: '1tMhnC9DDu9q4N1IMoR-DbaRiDbEH_bCS',
  gid: '641664316',
  sheet: 'STRUKTUR NOV 2026',
  url: 'https://docs.google.com/spreadsheets/d/1tMhnC9DDu9q4N1IMoR-DbaRiDbEH_bCS/edit?gid=641664316#gid=641664316',
}
