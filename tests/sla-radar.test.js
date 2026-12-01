import test from 'node:test'
import assert from 'node:assert/strict'
import { getSlaRadarResults, groupRadarAc, radarHistory } from '../src/utils/slaRadar.js'
import { smartSheetEntries } from '../src/utils/smartSheet.js'

const row = (shipment, sla, extra = {}) => ({ shipment, sla, source: 'REG', pic: 'PIC A', kodeToko: 'T001', jam: '10:00', sheetRow: 3, ...extra })

test('Radar counts each latest shipment once, omits DONE and SLA under an hour, and ranks critical orders first', () => {
  const entries = smartSheetEntries([
    row('rising', '4. > 1 Jam'),
    row('rising', '7. > 12 Jam', { jam: '11:00', sheetRow: 7 }),
    row('closed', '7. > 12 Jam'),
    row('closed', '7. > 12 Jam', { jam: '11:00', sheetRow: 8, sheetStatus: 'Done (Sudah dihubungi)' }),
    row('under', '3. > 45 Menit'),
    row('waiting', '6. > 6 Jam', { source: 'DS' }),
  ])
  const result = getSlaRadarResults(entries)
  assert.deepEqual(result.matches.map(entry => entry.row.shipment), ['rising', 'waiting'])
  assert.deepEqual(result.counts, [0, 0, 1, 1])
  assert.deepEqual(radarHistory(result.matches[0]).map(item => [item.hour, item.stage.id]), [['10.00', '1h'], ['11.00', '12h']])
})

test('Radar uses the chosen JAM and source for historical results without reading later updates', () => {
  const entries = smartSheetEntries([
    row('rising', '4. > 1 Jam'),
    row('rising', '7. > 12 Jam', { jam: '11:00', sheetRow: 7 }),
    row('other', '6. > 6 Jam', { source: 'DS' }),
  ])
  const result = getSlaRadarResults(entries, { hour: '10.00', source: 'REG', pic: 'PIC A', query: 'RISING' })
  assert.deepEqual(result.counts, [1, 0, 0, 0])
  assert.deepEqual(result.hours, ['11.00', '10.00'])
  assert.deepEqual(radarHistory(result.matches[0]).map(item => item.stage.id), ['1h'])
})

test('Radar renders one thread for an AC across REG and DS, colored by highest active SLA', () => {
  const entries = smartSheetEntries([
    row('one', '4. > 1 Jam', { namaAc: 'Nova AC', cabang: 'DC A' }),
    row('two', '7. > 12 Jam', { namaAc: ' NOVA  AC ', cabang: ' dc a ', source: 'DS' }),
    row('other', '5. > 2 Jam', { namaAc: 'Nova AC', cabang: 'DC B' }),
    row('done', '7. > 12 Jam', { namaAc: 'Nova AC', cabang: 'DC B', sheetStatus: 'DONE' }),
  ])
  const { matches } = getSlaRadarResults(entries)
  const groups = groupRadarAc(matches)
  assert.equal(groups.length, 2)
  assert.deepEqual(groups.map(group => [group.stage, group.orders.map(entry => entry.row.shipment)]), [
    [3, ['two', 'one']], [1, ['other']],
  ])
})
