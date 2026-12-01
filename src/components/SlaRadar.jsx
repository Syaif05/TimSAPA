import React, { useId, useMemo, useState } from 'react'
import { Activity, ChevronLeft, ChevronRight, Copy, RefreshCw, Search } from 'lucide-react'
import { normalizeMonitoringHour } from '../utils/monitoringView'
import { getSlaRadarResults, groupRadarAc, radarHistory, SLA_RADAR_STAGES } from '../utils/slaRadar'
import { smartSheetEntries } from '../utils/smartSheet'
import './slaRadar.css'

const PAGE_SIZE = 12
const CENTER = 122
const display = value => String(value ?? '').trim() || '—'
const number = new Intl.NumberFormat('id-ID')
const time = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' })
const stageStyle = stage => ({ '--radar-stage': stage.color })

const TRACK_Y = [CENTER - 5, CENTER + 10, CENTER - 12, CENTER + 5, CENTER - 7]

function threadPath(stageIndex, lane) {
  let start = 48
  let path = `M ${start} ${TRACK_Y[0] + lane}`
  for (let index = 0; index <= stageIndex; index++) {
    const end = SLA_RADAR_STAGES[index].x
    const middle = (start + end) / 2
    path += ` C ${middle} ${TRACK_Y[index] + lane} ${middle} ${TRACK_Y[index + 1] + lane} ${end} ${TRACK_Y[index + 1] + lane}`
    start = end
  }
  return path
}

function ThreadChart({ groups, selected, onSelect }) {
  const glow = useId()
  return <div className="radar-chart-scroll" tabIndex={0} aria-label="Jalur benang AC, geser untuk melihat semua kategori SLA">
    <svg viewBox="0 0 840 248" className="radar-chart" aria-hidden="true">
      <defs><linearGradient id={glow}><stop stopColor="#99e9ae" stopOpacity=".07"/><stop offset=".5" stopColor="#99e9ae" stopOpacity=".18"/><stop offset="1" stopColor="#99e9ae" stopOpacity=".04"/></linearGradient></defs>
      <rect x="24" y={CENTER - 43} width="784" height="86" rx="43" fill={`url(#${glow})`}/>
      {SLA_RADAR_STAGES.map(stage => <g key={stage.id}>
        <line x1={stage.x} x2={stage.x} y1="44" y2="207" className="radar-axis"/>
        <text x={stage.x} y="232" fill={stage.color}>{stage.label}</text>
      </g>)}
      <path className="radar-spine" d={threadPath(SLA_RADAR_STAGES.length - 1, 0)}/>
      <text x="44" y="232" className="radar-start">SLA</text>
      {groups.map((group, index) => {
        const stage = SLA_RADAR_STAGES[group.stage]
        const lane = (index - (groups.length - 1) / 2) * 5.5
        const path = threadPath(group.stage, lane)
        return <g key={group.key} className={group.key === selected ? 'radar-thread is-selected' : 'radar-thread'}
          style={{ ...stageStyle(stage), '--radar-delay': `${-index * .47}s`, '--radar-duration': `${4.8 + (index % 5) * .54}s` }}
          data-stage={stage.id} onClick={() => onSelect(group.key)}>
          <title>{group.name} · {group.orders.length} shipment · {stage.label}</title>
          <path d={path} className="radar-thread-hit"/>
          <path d={path} className="radar-thread-line"/>
          <path d={path} pathLength="100" className="radar-thread-pulse"/>
          <circle cx={stage.x} cy={TRACK_Y[group.stage + 1] + lane} r={group.stage === 3 ? 3.8 : 2.8} className="radar-end"/>
        </g>
      })}
    </svg>
  </div>
}

export function SlaRadar({ rows, connection, date, defaultPic = 'ALL', defaultSource = 'ALL', showToast }) {
  const [pic, setPic] = useState(defaultPic.trim().toUpperCase() || 'ALL')
  const [source, setSource] = useState(defaultSource)
  const [hour, setHour] = useState('ALL')
  const [query, setQuery] = useState('')
  const [tier, setTier] = useState(null)
  const [page, setPage] = useState(0)
  const [selectedKey, setSelectedKey] = useState('')
  const [shipmentKey, setShipmentKey] = useState('')
  const entries = useMemo(() => smartSheetEntries(rows), [rows])
  const pics = useMemo(() => [...new Set(entries.map(({ row }) => String(row.pic || '').trim().toUpperCase()).filter(Boolean))].sort(), [entries])
  const { matches, hours } = useMemo(() => getSlaRadarResults(entries, { pic, source, hour, query }), [entries, pic, source, hour, query])
  const groups = useMemo(() => groupRadarAc(matches), [matches])
  const counts = [0, 0, 0, 0]
  for (const group of groups) counts[group.stage]++
  const scoped = tier === null ? groups : groups.filter(group => group.stage === tier)
  const pageCount = Math.max(1, Math.ceil(scoped.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)
  const shown = scoped.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)
  const selectedAc = shown.find(group => group.key === selectedKey) || shown[0]
  const selected = selectedAc?.orders.find(entry => entry.key === shipmentKey) || selectedAc?.orders[0]
  const selectAc = key => { setSelectedKey(key); setShipmentKey('') }
  const selectedRow = selected?.effective
  const selectedStage = selected && SLA_RADAR_STAGES[selected.stage]
  const history = selected ? radarHistory(selected) : []
  const loading = connection && !connection.snapshot && connection.phase !== 'error'
  const error = connection?.error
  const checkedAt = new Date(connection?.checkedAt || '')
  const displayTime = Number.isNaN(checkedAt.getTime()) ? '' : time.format(checkedAt)
  const resetPage = setter => value => { setter(value); setPage(0); selectAc('') }
  const copyShipment = async () => {
    try { await navigator.clipboard.writeText(selectedRow.shipment); showToast?.('Nomor shipment disalin.', 'success') }
    catch { showToast?.('Nomor shipment gagal disalin.', 'error') }
  }

  return <section className="sla-radar" aria-labelledby="radar-title">
    <header className="radar-heading">
      <div className="radar-title-group">
        <div className="radar-title-icon"><Activity size={28}/></div>
        <div><h2 id="radar-title">Radar SLA</h2><p>Pantau AC dengan pesanan aktif lewat satu jam.</p></div>
      </div>
      <div className="radar-feed">
        <span className={`radar-feed-dot ${error ? 'is-delayed' : ''}`}/>
        <span>{error ? 'Sinkronisasi tertunda' : loading ? 'Memuat sumber' : connection ? 'Google Sheets' : 'Data manual'}<small>{date}{displayTime && ` · ${displayTime} WIB`}</small></span>
        {connection && <button type="button" title="Perbarui data Radar SLA" aria-label="Perbarui data Radar SLA" onClick={connection.refresh} disabled={loading || connection.phase === 'syncing'}><RefreshCw size={16}/></button>}
      </div>
    </header>
    <div className="radar-controls">
      <label className="radar-query"><Search size={16}/><input aria-label="Cari pesanan Radar SLA" placeholder="Cari shipment, toko, AC, atau cabang…" value={query} onChange={e => resetPage(setQuery)(e.target.value)}/></label>
      <label>PIC<select value={pic} onChange={e => { setHour('ALL'); resetPage(setPic)(e.target.value) }}><option value="ALL">Semua PIC</option>{[...new Set([pic, ...pics])].filter(item => item !== 'ALL').map(item => <option key={item}>{item}</option>)}</select></label>
      <label>Sumber<select value={source} onChange={e => { setHour('ALL'); resetPage(setSource)(e.target.value) }}><option value="ALL">DS + REG</option><option>REG</option><option>DS</option></select></label>
      <label>JAM<select value={hour} onChange={e => resetPage(setHour)(e.target.value)}><option value="ALL">Terakhir per shipment</option>{hours.map(item => <option key={item}>{item}</option>)}{hour !== 'ALL' && !hours.includes(hour) && <option>{hour}</option>}</select></label>
    </div>
    {error && <p className="radar-warning" role="status">{error} {connection.snapshot && 'Radar memakai data terakhir yang tersedia.'}</p>}
    <div className="radar-stages" role="group" aria-label="Filter kategori SLA">
      <button type="button" className="radar-stage-card" aria-pressed={tier === null} onClick={() => resetPage(setTier)(null)}>
        <span>Semua &gt; 1 jam</span><strong>{number.format(groups.length)} <small>AC</small></strong>
      </button>
      {SLA_RADAR_STAGES.map((stage, index) => <button type="button" className="radar-stage-card" key={stage.id} style={stageStyle(stage)}
        aria-pressed={tier === index} onClick={() => resetPage(setTier)(tier === index ? null : index)}>
        <span><i/>{stage.label}{index === 3 && <em>Kritis</em>}</span><strong>{number.format(counts[index])} <small>AC</small></strong>
      </button>)}
    </div>
    <div className="radar-console">
      <section className="radar-screen" aria-labelledby="radar-plot-title">
        <div className="radar-panel-heading"><h3 id="radar-plot-title">Jalur benang AC</h3><span>{shown.length} AC ditampilkan</span></div>
        <ThreadChart groups={shown} selected={selectedAc?.key} onSelect={selectAc}/>
        {!shown.length && <p className="radar-empty" role="status">{loading ? 'Menunggu data Monitoring…' : error && !connection?.snapshot ? 'Data Monitoring belum tersedia.' : 'Tidak ada AC dengan pesanan yang cocok.'}</p>}
        <p className="radar-chart-note">Satu benang per AC. Warna dan panjang mengikuti SLA tertinggi dari pesanan yang tampil.</p>
      </section>
      <aside className="radar-inspector" aria-label="Detail AC terpilih">
        <div className="radar-panel-heading"><h3>Detail AC</h3>{selectedAc && <span className="radar-tag" style={stageStyle(SLA_RADAR_STAGES[selectedAc.stage])}>{SLA_RADAR_STAGES[selectedAc.stage].label}</span>}</div>
        {selectedRow ? <>
          <div className="radar-ac-name"><strong>{selectedAc.name}</strong><small>{display(selectedAc.cabang)} · {number.format(selectedAc.orders.length)} shipment</small></div>
          {selectedAc.orders.length > 1 && <label className="radar-order-picker">Lihat shipment<select value={selected.key} onChange={event => setShipmentKey(event.target.value)}>
            {selectedAc.orders.map(entry => <option key={entry.key} value={entry.key}>{entry.row.shipment} · {entry.row.source} · {SLA_RADAR_STAGES[entry.stage].label}</option>)}
          </select></label>}
          <div className="radar-shipment"><strong>{selectedRow.shipment}</strong><button type="button" onClick={copyShipment} aria-label="Salin nomor shipment" title="Salin nomor shipment"><Copy size={16}/></button></div>
          <dl>
            <div><dt>Toko</dt><dd>{display(selectedRow.kodeToko)} · {display(selectedRow.namaToko)}</dd></div>
            <div><dt>PIC / SLA shipment</dt><dd>{display(selectedRow.pic)} · {selectedStage.label}</dd></div>
            <div><dt>Sumber / JAM</dt><dd>{display(selectedRow.source)} / {display(normalizeMonitoringHour(selectedRow.jam))}</dd></div>
            <div><dt>Status / kendala</dt><dd>{selectedRow.sheetStatus || 'Belum diisi'}{selectedRow.kendala && ` · ${selectedRow.kendala}`}</dd></div>
          </dl>
          {history.length > 1 && <div className="radar-history"><h4>Riwayat SLA tercatat</h4><ul>{history.slice(-5).map(({ hour, stage }, index) => <li key={`${hour}:${stage.id}:${index}`} style={stageStyle(stage)}>{hour} <span>{stage.label}</span></li>)}</ul></div>}
        </> : <p className="radar-chart-note">Pilih AC untuk melihat daftar shipment.</p>}
      </aside>
    </div>
    <div className="radar-priority">
      <div className="radar-panel-heading"><h3>Prioritas AC</h3><span>SLA terberat lebih dulu</span></div>
      {shown.length > 0 && <ul>{shown.map(group => {
        const stage = SLA_RADAR_STAGES[group.stage]
        return <li key={group.key}><button type="button" style={stageStyle(stage)} aria-pressed={selectedAc?.key === group.key} onClick={() => selectAc(group.key)}>
          <strong>{group.name}</strong><span>{display(group.cabang)}</span><small>{number.format(group.orders.length)} shipment</small><span className="radar-tag">{stage.label}</span>
        </button></li>
      })}</ul>}
      <footer><span role="status">{scoped.length ? currentPage * PAGE_SIZE + 1 : 0}–{Math.min((currentPage + 1) * PAGE_SIZE, scoped.length)} dari {number.format(scoped.length)} AC</span>
        <div><button type="button" aria-label="Halaman Radar sebelumnya" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={17}/></button><span>{currentPage + 1} / {pageCount}</span><button type="button" aria-label="Halaman Radar berikutnya" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}><ChevronRight size={17}/></button></div>
      </footer>
    </div>
  </section>
}
