import { slaBucket, normalizeMonitoringHour } from './monitoringView.js'
import { isDoneOrder } from './orderState.js'
import { hourRank, smartSheetEntriesAtHour } from './smartSheet.js'

export const SLA_RADAR_STAGES = [
  { id: '1h', label: '> 1 jam', color: '#a9e4af', x: 240, spread: 38 },
  { id: '2h', label: '> 2 jam', color: '#f4d275', x: 418, spread: 62 },
  { id: '6h', label: '> 6 jam', color: '#ffaa68', x: 596, spread: 85 },
  { id: '12h', label: '> 12 jam', color: '#ff8179', x: 774, spread: 102 },
]

export function getSlaRadarResults(entries, { pic = 'ALL', source = 'ALL', hour = 'ALL', query = '' } = {}) {
  const text = query.trim().toLowerCase()
  const scope = entries.filter(({ row }) =>
    (pic === 'ALL' || String(row.pic || '').trim().toUpperCase() === pic) &&
    (source === 'ALL' || row.source === source))
  const hours = [...new Set(scope.flatMap(entry => entry.hours))].filter(hour => hourRank(hour) >= 0)
    .sort((a, b) => hourRank(b) - hourRank(a))
  const fromHour = hour === 'ALL' ? scope : smartSheetEntriesAtHour(scope, hour)
  const counts = [0, 0, 0, 0]
  const matches = []
  for (const entry of fromHour) {
    const row = entry.effective
    const stage = SLA_RADAR_STAGES.findIndex(stage => stage.id === slaBucket(row.sla))
    if (stage < 0 || isDoneOrder(row)) continue
    if (text && ![row.shipment, row.namaToko, row.kodeToko, row.namaAc, row.cabang].some(value =>
      String(value || '').toLowerCase().includes(text))) continue
    counts[stage]++
    matches.push({ ...entry, stage })
  }
  matches.sort((a, b) => b.stage - a.stage || hourRank(b.row.jam) - hourRank(a.row.jam) || a.key.localeCompare(b.key))
  return { matches, counts, hours }
}

export function radarHistory(entry) {
  return entry.history.filter(row => hourRank(row.jam) >= 0 && hourRank(row.jam) <= hourRank(entry.row.jam))
    .flatMap(row => {
      const stage = SLA_RADAR_STAGES.find(stage => stage.id === slaBucket(row.sla))
      return stage ? [{ hour: normalizeMonitoringHour(row.jam), stage }] : []
    }).filter((record, index, history) => index === 0 ||
      history[index - 1].hour !== record.hour || history[index - 1].stage.id !== record.stage.id)
}
