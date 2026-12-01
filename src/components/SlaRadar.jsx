import React, { useMemo, useState } from 'react'
import { Activity, ChevronLeft, ChevronRight, Copy, RefreshCw, Search } from 'lucide-react'
import { normalizeMonitoringHour } from '../utils/monitoringView'
import { getSlaRadarResults, radarHistory, SLA_RADAR_STAGES } from '../utils/slaRadar'
import { smartSheetEntries } from '../utils/smartSheet'
import './slaRadar.css'

const PAGE_SIZE = 12
const CENTER = 142
const display = value => String(value ?? '').trim() || '—'
const number = new Intl.NumberFormat('id-ID')
const time = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' })
const stageStyle = stage => ({ '--radar-stage': stage.color })

function BranchChart({ orders, selected, onSelect }) {
  const lanes = [0, 0, 0, 0]
  return <div className="radar-chart-scroll" tabIndex={0} aria-label="Grafik SLA, geser untuk melihat semua kategori">
    <svg viewBox="0 0 840 286" className="radar-chart" aria-hidden="true">
      {SLA_RADAR_STAGES.map(stage => <g key={stage.id}>
        <line x1={stage.x} x2={stage.x} y1="25" y2="250" className="radar-axis"/>
        <text x={stage.x} y="272" fill={stage.color}>{stage.label}</text>
      </g>)}
      <path className="radar-spine" d={`M 28 ${CENTER} H 807`}/>
      <circle cx="28" cy={CENTER} r="4" className="radar-origin"/>
      <text x="33" y="272" className="radar-start">Ambang SLA</text>
      {orders.map(entry => {
        const stage = SLA_RADAR_STAGES[entry.stage]
        const lane = lanes[entry.stage]++
        const y = CENTER + (lane % 2 === 0 ? -1 : 1) * (stage.spread - Math.floor(lane / 2) * 5)
        const start = 46 + lane * 11
        const path = `M ${start} ${CENTER} C ${stage.x * 0.55} ${CENTER} ${stage.x * 0.76} ${y} ${stage.x} ${y}`
        return <g key={entry.key} className={entry.key === selected ? 'radar-branch is-selected' : 'radar-branch'}
          data-stage={stage.id} style={stageStyle(stage)} onClick={() => onSelect(entry.key)}>
          <title>{entry.row.shipment} · {stage.label} · {display(entry.row.namaToko)}</title>
          <path d={path} className="radar-branch-hit"/>
          <path d={path} className="radar-branch-line"/>
          <circle cx={stage.x} cy={y} r={entry.stage === 3 ? 4 : 3} className="radar-end"/>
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
  const entries = useMemo(() => smartSheetEntries(rows), [rows])
  const pics = useMemo(() => [...new Set(entries.map(({ row }) => String(row.pic || '').trim().toUpperCase()).filter(Boolean))].sort(), [entries])
  const { matches, counts, hours } = useMemo(() => getSlaRadarResults(entries, { pic, source, hour, query }), [entries, pic, source, hour, query])
  const scoped = tier === null ? matches : matches.filter(entry => entry.stage === tier)
  const pageCount = Math.max(1, Math.ceil(scoped.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)
  const orders = scoped.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)
  const selected = orders.find(entry => entry.key === selectedKey) || orders[0]
  const selectedRow = selected?.effective
  const selectedStage = selected && SLA_RADAR_STAGES[selected.stage]
  const history = selected ? radarHistory(selected) : []
  const loading = connection && !connection.snapshot && connection.phase !== 'error'
  const error = connection?.error
  const checkedAt = new Date(connection?.checkedAt || '')
  const displayTime = Number.isNaN(checkedAt.getTime()) ? '' : time.format(checkedAt)
  const resetPage = setter => value => { setter(value); setPage(0); setSelectedKey('') }
  const copyShipment = async () => {
    try { await navigator.clipboard.writeText(selectedRow.shipment); showToast?.('Nomor shipment disalin.', 'success') }
    catch { showToast?.('Nomor shipment gagal disalin.', 'error') }
  }

  return <section className="sla-radar" aria-labelledby="radar-title">
    <header className="radar-heading">
      <div className="radar-title-group">
        <div className="radar-title-icon"><Activity size={28}/></div>
        <div><h2 id="radar-title">Radar SLA</h2><p>Pesanan aktif yang melewati ambang satu jam.</p></div>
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
        <span>Semua &gt; 1 jam</span><strong>{number.format(matches.length)}</strong>
      </button>
      {SLA_RADAR_STAGES.map((stage, index) => <button type="button" className="radar-stage-card" key={stage.id} style={stageStyle(stage)}
        aria-pressed={tier === index} onClick={() => resetPage(setTier)(tier === index ? null : index)}>
        <span><i/>{stage.label}{index === 3 && <em>Kritis</em>}</span><strong>{number.format(counts[index])}</strong>
      </button>)}
    </div>
    <div className="radar-console">
      <section className="radar-screen" aria-labelledby="radar-plot-title">
        <div className="radar-panel-heading"><h3 id="radar-plot-title">Peta cabang SLA</h3><span>{orders.length} cabang ditampilkan</span></div>
        <BranchChart orders={orders} selected={selected?.key} onSelect={setSelectedKey}/>
        {!orders.length && <p className="radar-empty" role="status">{loading ? 'Menunggu data Monitoring…' : error && !connection?.snapshot ? 'Data Monitoring belum tersedia.' : 'Tidak ada pesanan aktif yang cocok.'}</p>}
        <p className="radar-chart-note">Satu cabang per shipment dalam sumber, toko, dan PIC yang sama. Panjang cabang mengikuti kategori SLA.</p>
      </section>
      <aside className="radar-inspector" aria-label="Detail shipment terpilih" aria-live="polite">
        <div className="radar-panel-heading"><h3>Detail shipment</h3>{selectedStage && <span className="radar-tag" style={stageStyle(selectedStage)}>{selectedStage.label}</span>}</div>
        {selectedRow ? <>
          <div className="radar-shipment"><strong>{selectedRow.shipment}</strong><button type="button" onClick={copyShipment} aria-label="Salin nomor shipment" title="Salin nomor shipment"><Copy size={16}/></button></div>
          <dl>
            <div><dt>Toko</dt><dd>{display(selectedRow.kodeToko)} · {display(selectedRow.namaToko)}</dd></div>
            <div><dt>Cabang</dt><dd>{display(selectedRow.cabang)}</dd></div>
            <div><dt>AC / PIC</dt><dd>{display(selectedRow.namaAc)} / {display(selectedRow.pic)}</dd></div>
            <div><dt>Sumber / JAM</dt><dd>{display(selectedRow.source)} / {display(normalizeMonitoringHour(selectedRow.jam))}</dd></div>
            <div><dt>Status / kendala</dt><dd>{selectedRow.sheetStatus || 'Belum diisi'}{selectedRow.kendala && ` · ${selectedRow.kendala}`}</dd></div>
          </dl>
          {history.length > 1 && <div className="radar-history"><h4>Riwayat SLA tercatat</h4><ul>{history.slice(-5).map(({ hour, stage }, index) => <li key={`${hour}:${stage.id}:${index}`} style={stageStyle(stage)}>{hour} <span>{stage.label}</span></li>)}</ul></div>}
        </> : <p className="radar-chart-note">Pilih cabang atau shipment untuk melihat detail.</p>}
      </aside>
    </div>
    <div className="radar-priority">
      <div className="radar-panel-heading"><h3>Daftar prioritas</h3><span>SLA terberat lebih dulu</span></div>
      {orders.length > 0 && <ul>{orders.map(entry => {
        const stage = SLA_RADAR_STAGES[entry.stage]
        return <li key={entry.key}><button type="button" style={stageStyle(stage)} aria-pressed={selected?.key === entry.key} onClick={() => setSelectedKey(entry.key)}>
          <strong>{entry.row.shipment}</strong><span>{display(entry.row.kodeToko)} · {display(entry.row.namaToko)}</span><small>{entry.row.source} · {display(entry.row.pic)}</small><span className="radar-tag">{stage.label}</span>
        </button></li>
      })}</ul>}
      <footer><span role="status">{scoped.length ? currentPage * PAGE_SIZE + 1 : 0}–{Math.min((currentPage + 1) * PAGE_SIZE, scoped.length)} dari {number.format(scoped.length)} shipment</span>
        <div><button type="button" aria-label="Halaman Radar sebelumnya" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={17}/></button><span>{currentPage + 1} / {pageCount}</span><button type="button" aria-label="Halaman Radar berikutnya" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}><ChevronRight size={17}/></button></div>
      </footer>
    </div>
  </section>
}
