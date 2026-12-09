import { LINKED_SHEET_DATE } from '../utils/sheetsConfig'
import { acPhoneIdentity } from '../utils/acPhoneOverrides'
import { OrderProgress } from './OrderProgress'
import { isDoneOrder, orderSetKey } from '../utils/orderState'
import { filterMonitoringGroups, monitoringHourOptions, latestMonitoringHour, urgentOrderCount } from '../utils/monitoringView'
import { usePicProfile } from '../profiles/ProfileContext'
import React, { useState, useMemo, lazy, Suspense, useDeferredValue, useEffect, useRef } from 'react'
import { Plus, FileSpreadsheet, LayoutGrid, Columns, Search, RotateCcw, Palette, Calendar, Trash2, CheckCircle2, Clock3, Flame, Activity } from 'lucide-react'
import { WhatsAppConnection } from './WhatsAppConnection'
import { AcDetailPanel } from './AcDetailPanel'
import { AcListItem } from './AcListItem'
import { AcCard } from './AcCard'
const PasteInputModal = lazy(() => import('./PasteInputModal').then(m => ({ default: m.PasteInputModal })))
const ImagePreviewModal = lazy(() => import('./ImagePreviewModal').then(m => ({ default: m.ImagePreviewModal })))
import { HasilKerjaView } from './HasilKerjaView'
const SmartMonitoringSheet = lazy(() => import('./SmartMonitoringSheet').then(m => ({ default: m.SmartMonitoringSheet })))
const SlaRadar = lazy(() => import('./SlaRadar').then(m => ({ default: m.SlaRadar })))
import { MonitoringTools } from './MonitoringTools'
import { SheetsConnection } from './SheetsConnection'
import {
  formatDateDisplay,
  getTodayDateString,
  getYesterdayDateString
} from '../utils/sessionManager'
import { DEFAULT_STATUSES, getStatusById } from '../utils/statusConfig'

export function MonitoringWorkspace({
  acGroups,
  orderSummary,
  dataConnection,
  sheetPreferences,
  onSheetPreferencesChange,
  rawRows = [],
  sheetRows = [],
  contactsConnection,
  activeTemplateKey,
  onSelectTemplateKey,
  templates,
  onImportData,
  onStatusChange,
  onPhoneChange,
  sentStatusMap,
  showToast,
  isPasteModalOpen: externalPasteOpen,
  setIsPasteModalOpen: externalSetPasteOpen,
  tableSettings,
  onNavigateToSettings,
  onNavigateToTemplates,
  selectedDate,
  onSelectDate,
  onResetDayData,
  savedDates = [],
  statuses = DEFAULT_STATUSES,
}) {
  const [internalPasteOpen, setInternalPasteOpen] = useState(false)
  const isPasteModalOpen = externalPasteOpen !== undefined ? externalPasteOpen : internalPasteOpen
  const setIsPasteModalOpen = externalSetPasteOpen || setInternalPasteOpen
  const { storage } = usePicProfile()
  const [viewMode, setViewMode] = useState(() => { try { const saved = storage.getItem('sapa_monitoring_view'); return ['split','grid','smart','radar','work'].includes(saved) ? saved : 'split' } catch { return 'split' } })
  useEffect(() => { try { storage.setItem('sapa_monitoring_view', viewMode) } catch {} }, [viewMode, storage])
  const [selectedAcKey, setSelectedAcKey] = useState(null)
  const [selectedAcIdentity, setSelectedAcIdentity] = useState(null)
  const queueRef = useRef(null)
  const detailRef = useRef(null)

  const [templateNow, setTemplateNow] = useState(() => new Date())
  useEffect(() => { const timer = setInterval(() => setTemplateNow(new Date()), 60000); return () => clearInterval(timer) }, [])

  const todayDate = getTodayDateString()
  const yesterdayDate = getYesterdayDateString()
  const isArchiveMode = selectedDate && selectedDate !== todayDate

  const [previewModalData, setPreviewModalData] = useState({
    isOpen: false,
    dataUrl: '',
    acName: '',
  })

  useEffect(() => { setPreviewModalData(prev => prev.isOpen ? { ...prev, isOpen: false, dataUrl: '' } : prev) }, [rawRows])

  // Filter State
  const [filters, setFilters] = useState({
    search: '',
    pic: 'ALL',
    jam: 'ALL',
    sla: 'ALL',
    status: 'ALL', // 'ALL' atau statusId
  })

  const deferredSearch = useDeferredValue(filters.search)

  const isLive = Boolean(dataConnection?.enabled)
  const sourcePics = [...new Set((dataConnection?.snapshot?.rows || []).map(row => row.pic).filter(Boolean))].sort()
  const sourceStatuses = [...new Set((dataConnection?.snapshot?.rows || []).filter(row => !isDoneOrder(row)).map(row => row.sheetStatus).filter(Boolean))].sort()

  // Unique PICs & Jams
  const availablePics = useMemo(() => {
    const set = new Set()
    sheetRows.forEach(row => { if (row.pic && row.pic !== '-') set.add(row.pic) })
    acGroups.forEach((g) => {
      if (g.pic && g.pic !== '-') set.add(g.pic)
      g.rows.forEach((r) => {
        if (r.pic && r.pic !== '-') set.add(r.pic)
      })
    })
    return Array.from(set).sort()
  }, [acGroups, sheetRows])

  const availableJams = useMemo(() => monitoringHourOptions(acGroups), [acGroups])
  const latestJam = latestMonitoringHour(availableJams)
  const selectedJamExists = ['ALL', 'LATEST'].includes(filters.jam) || availableJams.some(option => option.value === filters.jam)

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
    setSelectedAcKey(null)
  }

  // Hitung jumlah AC per status
  const statusCounts = useMemo(() => {
    const matching = filterMonitoringGroups(acGroups, { ...filters, status: 'ALL' }, deferredSearch, sentStatusMap)
    const counts = { ALL: matching.length }
    statuses.forEach((s) => {
      counts[s.id] = 0
    })
    matching.forEach((g) => {
      const sId = sentStatusMap[g.acKey] || g.status || 'belum_dikerjakan'
      counts[sId] = (counts[sId] || 0) + 1
    })
    return counts
  }, [acGroups, filters, deferredSearch, sentStatusMap, statuses])

  // Both views operate on the same matching orders and regenerate group totals.
  const filteredAcGroups = useMemo(() => filterMonitoringGroups(acGroups, filters, deferredSearch, sentStatusMap), [acGroups, filters, deferredSearch, sentStatusMap])
  useEffect(() => {
    const queue = queueRef.current
    if (!queue || viewMode !== 'split') return
    let frame = null
    const measure = () => {
      frame = null
      if (window.innerWidth <= 800) { queue.style.removeProperty('--queue-available-height'); return }
      const top = Math.max(16, queue.getBoundingClientRect().top)
      const height = Math.max(220, window.innerHeight - top - 16)
      queue.style.setProperty('--queue-available-height', `${height}px`)
    }
    const schedule = () => { if (frame === null) frame = requestAnimationFrame(measure) }
    const observer = new ResizeObserver(schedule)
    observer.observe(queue.parentElement)
    window.addEventListener('scroll', schedule, {passive:true})
    window.addEventListener('resize', schedule)
    measure()
    return () => { observer.disconnect();window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);if(frame!==null)cancelAnimationFrame(frame) }
  }, [viewMode, filteredAcGroups.length])
  const urgentCount = filteredAcGroups.reduce((total, group) => total + urgentOrderCount(group.rows), 0)
  const visibleOrderCount = filteredAcGroups.reduce((total, group) => total + group.rows.length, 0)
  const contactedCount = filteredAcGroups.filter(group => getStatusById(group.status, statuses).countsAsCompleted).length
  const contactProgress = filteredAcGroups.length ? Math.round(contactedCount / filteredAcGroups.length * 100) : 0

  const totalStoresCount = useMemo(() => {
    const stores = new Set()
    acGroups.forEach((g) => {
      g.rows.forEach((r) => {
        if (r.kodeToko) stores.add(r.kodeToko)
      })
    })
    return stores.size
  }, [acGroups])


  // Selected AC for Master-Detail view
  const selectedIndex = filteredAcGroups.findIndex(group => group.acKey === selectedAcKey)
  const visibleAcIndex = selectedIndex >= 0 ? selectedIndex : Math.max(0, filteredAcGroups.findIndex(group => acPhoneIdentity(group.acName, group.cabang) === selectedAcIdentity))
  const currentAc = filteredAcGroups[visibleAcIndex]
  useEffect(() => {
    if (currentAc && currentAc.acKey !== selectedAcKey) setSelectedAcKey(currentAc.acKey)
    if (currentAc) setSelectedAcIdentity(acPhoneIdentity(currentAc.acName, currentAc.cabang))
  }, [currentAc, selectedAcKey])

  const selectAc = group => {
    if (!group) return
    setSelectedAcKey(group.acKey)
    setSelectedAcIdentity(acPhoneIdentity(group.acName, group.cabang))
    const top = detailRef.current?.getBoundingClientRect().top
    if (window.innerWidth > 800 && top < 16) window.scrollBy({top:top-16,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})
  }

  // Handler Reset Data Hari Ini
  const handleConfirmResetDate = () => {
    const formatted = formatDateDisplay(selectedDate)
    if (window.confirm(`⚠️ PERINGATAN:\nApakah Anda yakin ingin MENGHAPUS SEMUA data kendala pesanan untuk tanggal ${formatted}?\n\nData antrean dan status pada tanggal ini akan dikosongkan bersih.`)) {
      onResetDayData(selectedDate)
      showToast?.(`Data monitoring untuk ${formatted} berhasil direset bersih.`, 'info')
    }
  }

  return (
    <div className="monitoring-page">
      <h1 className="sr-only">Monitoring</h1>
      <div className="monitoring-compact-bar">
        <MonitoringTools showToast={showToast} contactsConnection={contactsConnection}/>
        <div className="monitoring-status-controls">
          <WhatsAppConnection compact />
          {dataConnection && <SheetsConnection compact connection={dataConnection} contactsConnection={contactsConnection} preferences={sheetPreferences} onPreferencesChange={onSheetPreferencesChange}/>}
        </div>
      </div>
      <OrderProgress summary={!isLive && filters.pic !== 'ALL' ? {...orderSummary, ...(orderSummary.byPic.find(item => item.pic === filters.pic) || {total:0,done:0,pending:0}), pic:filters.pic} : orderSummary} acCount={new Set(acGroups.map(group => group.acName)).size} storeCount={totalStoresCount} live={isLive} ready={!isLive || Boolean(dataConnection?.snapshot)} phase={dataConnection?.phase} checkedAt={dataConnection?.checkedAt}/>


      <section className="workspace-panel">
        <div className="workspace-toolbar">
          <div className="workspace-date-views">
            <div className="flex items-center gap-2 min-w-0"><Calendar size={16} className="text-zinc-400 shrink-0" />
            {isLive ? <span className="text-xs text-zinc-500">{dataConnection.snapshot?.date || (dataConnection.mode === 'daily' ? todayDate : LINKED_SHEET_DATE)} · DS + REG</span> : <>
            <select className="clean-select date-select" aria-label="Tanggal monitoring" value={selectedDate} onChange={e => onSelectDate(e.target.value)}>
              {Array.from(new Set([todayDate, yesterdayDate, ...savedDates, selectedDate])).filter(Boolean).sort().reverse().map(d => <option key={d} value={d}>{d === todayDate ? 'Hari ini' : d === yesterdayDate ? 'Kemarin' : formatDateDisplay(d)}</option>)}
            </select>
            {isArchiveMode && <span className="tiny-badge">Arsip</span>}</>}</div>
            <div className="monitoring-view-toggle" role="group" aria-label="Pilihan tampilan monitoring">
              <button className={['split','grid'].includes(viewMode) ? 'active' : ''} aria-pressed={['split','grid'].includes(viewMode)} onClick={() => setViewMode('split')}><Columns size={14}/>Antrean</button>
              <button className={viewMode === 'smart' ? 'active' : ''} aria-pressed={viewMode === 'smart'} onClick={() => setViewMode('smart')}><FileSpreadsheet size={14}/>Spreadsheet Pintar</button>
              <button className={viewMode === 'radar' ? 'active' : ''} aria-pressed={viewMode === 'radar'} onClick={() => setViewMode('radar')}><Activity size={14}/>Radar SLA</button>
              <button className={viewMode === 'work' ? 'active' : ''} aria-pressed={viewMode === 'work'} onClick={() => setViewMode('work')}><CheckCircle2 size={14}/>Hasil Kerja</button>
            </div>
          </div>
          <div className="flex items-center gap-1 min-w-0">
            <button className="icon-button" aria-label="Pengaturan desain" title="Pengaturan desain" onClick={onNavigateToSettings}><Palette size={16}/></button>
            <span className="toolbar-divider" />
            {['split','grid'].includes(viewMode) && <button className={`icon-button ${viewMode === 'grid' ? 'is-active' : ''}`} aria-pressed={viewMode === 'grid'} aria-label="Tampilan kartu" title={viewMode === 'grid' ? 'Kembali ke daftar antrean' : 'Tampilan kartu'} onClick={() => setViewMode(viewMode === 'grid' ? 'split' : 'grid')}><LayoutGrid size={16}/></button>}
            <button className="icon-button danger-icon" title="Reset data tanggal ini" aria-label="Reset data tanggal ini" onClick={handleConfirmResetDate} disabled={isLive || !acGroups.length}><Trash2 size={16}/></button>
          </div>
        </div>

        {['split','grid'].includes(viewMode) && <div className="filter-bar">
          <label className="search-field"><Search size={16}/><input aria-label="Cari AC, toko, atau shipment" placeholder="Cari AC, toko, shipment…" value={filters.search} onChange={e => handleFilterChange('search', e.target.value)}/></label>
          <div className="filter-selects">
            {isLive && <>
              <select className="clean-select" aria-label="Filter sumber" value={sheetPreferences.source} onChange={e => {onSheetPreferencesChange(prev => ({...prev, source: e.target.value})); setSelectedAcKey(null)}}><option value="ALL">DS + REG</option><option value="DS">DS</option><option value="REG">REG</option></select>
              <select className="clean-select" aria-label="Filter PIC monitoring" value={sheetPreferences.pic} onChange={e => {onSheetPreferencesChange(prev => ({...prev, pic: e.target.value})); setSelectedAcKey(null)}}><option value="ALL">Semua PIC</option>{[...new Set([sheetPreferences.pic, ...sourcePics])].filter(p => p && p !== 'ALL').map(pic => <option key={pic}>{pic}</option>)}</select>
              <select className="clean-select" aria-label="Status pesanan di sheet" value={sheetPreferences.orderStatus} onChange={e => {onSheetPreferencesChange(prev => ({...prev, orderStatus: e.target.value})); setSelectedAcKey(null)}}><option value="ACTIVE">Belum DONE</option><option value="ALL">Semua yang belum DONE</option><option value="EMPTY">Belum diisi</option>{sourceStatuses.map(status => <option key={status}>{status}</option>)}</select>
            </>}
            <select className="clean-select" aria-label="Filter status" value={filters.status} onChange={e => handleFilterChange('status', e.target.value)}><option value="ALL">Status chat</option>{statuses.map(s => <option key={s.id} value={s.id}>{s.shortLabel || s.label} ({statusCounts[s.id] || 0})</option>)}</select>
            {!isLive && <select className="clean-select" aria-label="Filter PIC" value={filters.pic} onChange={e => handleFilterChange('pic', e.target.value)}><option value="ALL">PIC</option>{availablePics.map(p => <option key={p}>{p}</option>)}</select>}
            <select className="clean-select" aria-label="Filter SLA" value={filters.sla} onChange={e => handleFilterChange('sla', e.target.value)}><option value="ALL">SLA</option><option value="CRITICAL">Kritis</option><option value="OVER_1_2">&gt; 1–2 jam</option><option value="12_JAM">&gt; 12 jam</option><option value="6_JAM">&gt; 6 jam</option><option value="2_JAM">&gt; 2 jam</option><option value="1_JAM">&gt; 1 jam</option></select>
            {(Object.values(filters).some(v => v !== 'ALL' && v !== '')) && <button className="icon-button" aria-label="Hapus filter" title="Hapus filter" onClick={() => { setFilters({search: '', pic: 'ALL', jam: 'ALL', sla: 'ALL', status: 'ALL'}); setSelectedAcKey(null) }}><RotateCcw size={14}/></button>}
          </div>
        </div>}

        {['split','grid'].includes(viewMode) && <div className="queue-hour-toolbar">
          <label className="queue-hour-filter"><Clock3 size={17}/><span>JAM monitoring <small>Kolom A spreadsheet</small></span><select aria-label="Filter jam" value={filters.jam} onChange={e => handleFilterChange('jam', e.target.value)}><option value="ALL">Semua JAM</option><option value="LATEST" disabled={!latestJam}>JAM terbaru{latestJam ? ` (${latestJam})` : ''}</option>{availableJams.map(option => <option key={option.value} value={option.value}>{option.label} · {option.count} pesanan</option>)}{!selectedJamExists && <option value={filters.jam}>{filters.jam} · tidak ada pesanan aktif</option>}</select></label>
          <span className="queue-hour-summary" role="status">{visibleOrderCount} pesanan · {filteredAcGroups.length} AC{filters.jam === 'LATEST' && latestJam ? ` · JAM ${latestJam}` : ''}</span>
          {urgentCount > 0 && <button type="button" className="queue-urgent-shortcut" onClick={() => handleFilterChange('sla', '12_JAM')}><Flame size={18} className="sla-flame"/>{urgentCount} pesanan &gt; 12 Jam · prioritaskan</button>}
          {filters.jam === 'LATEST' && <p>Pilihan JAM terbaru mengikuti jam paling akhir yang tersedia saat data diperbarui.</p>}
        </div>}

        {viewMode === 'radar' ? <Suspense fallback={<div className="empty-panel">Memuat Radar SLA…</div>}>
          <SlaRadar key={`${isLive ? dataConnection.mode : 'manual'}:${dataConnection?.snapshot?.date || selectedDate}`} rows={sheetRows}
            date={dataConnection?.snapshot?.date || selectedDate} connection={isLive ? dataConnection : undefined}
            defaultPic={isLive ? sheetPreferences?.pic : 'ALL'} defaultSource={isLive ? sheetPreferences?.source : 'ALL'} showToast={showToast}/>
        </Suspense> : viewMode === 'smart' ? <Suspense fallback={<div className="empty-panel">Memuat Spreadsheet Pintar…</div>}><SmartMonitoringSheet key={`${isLive ? dataConnection?.mode : 'manual'}:${dataConnection?.snapshot?.date || selectedDate}`} rows={sheetRows} connection={isLive ? dataConnection : undefined} date={dataConnection?.snapshot?.date || selectedDate} defaultSource={sheetPreferences?.source || 'ALL'} showToast={showToast}/></Suspense> : viewMode === 'work' ? <HasilKerjaView key={`${isLive ? dataConnection?.mode : 'manual'}:${isLive ? dataConnection?.snapshot?.date || todayDate : selectedDate}`} rows={sheetRows} date={isLive ? dataConnection?.snapshot?.date || todayDate : selectedDate} scope={isLive ? dataConnection?.mode || 'daily' : 'manual'} storage={storage} defaultPic={isLive ? sheetPreferences?.pic : filters.pic} defaultSource={isLive ? sheetPreferences?.source : 'ALL'} showToast={showToast} connection={isLive ? dataConnection : undefined}/> : acGroups.length === 0 ? <div className="empty-panel"><FileSpreadsheet size={30} strokeWidth={1}/><h2>{isLive ? (dataConnection.snapshot ? 'Tidak ada pesanan untuk filter ini' : dataConnection.phase === 'error' ? 'Sumber belum bisa dibaca' : 'Menghubungkan Google Sheets…') : 'Belum ada data'}</h2>{isLive ? <span className="text-xs text-zinc-400">{dataConnection.snapshot ? 'Ubah PIC, sumber, atau status pesanan.' : 'Data manual tetap tersimpan terpisah.'}</span> : <div className="flex gap-2 flex-wrap justify-center"><button className="primary-button" onClick={() => setIsPasteModalOpen(true)}><Plus size={15}/>Input data</button></div>}</div> : filteredAcGroups.length === 0 ? <div className="empty-panel"><Search size={28}/><h2>Tidak ada hasil</h2><span className="text-xs text-zinc-400">{filters.jam !== 'ALL' ? 'Tidak ada pesanan aktif yang cocok dengan JAM ini. Pilih JAM terbaru atau Semua JAM.' : 'Sesuaikan pencarian atau filter.'}</span></div> : viewMode === 'split' ? (
          <div className="workspace-split">
            <section ref={queueRef} className="queue-panel" aria-label="Antrean AC">
              <div className="queue-heading"><div><span className="queue-eyebrow">PROGRES FOLLOW UP</span><h2>Antrean AC</h2></div><span className="queue-total">{filteredAcGroups.length} AC</span></div>
              <div className="queue-overview">
                <div className="queue-overview-stats"><span><i className="queue-dot complete"/><strong>{contactedCount}</strong> dihubungi</span><span><strong>{filteredAcGroups.length - contactedCount}</strong> tindak lanjut</span></div>
                <div className="queue-progress" role="progressbar" aria-label="Progres status chat antrean yang ditampilkan" aria-valuenow={contactProgress} aria-valuemin={0} aria-valuemax={100}><span style={{width:`${contactProgress}%`}}/></div>
                <p>Status chat lokal · {contactProgress}% ditandai dihubungi</p>
              </div>
              <div className="queue-list">{filteredAcGroups.map((group) => <AcListItem key={group.acKey} acGroup={group} isSelected={currentAc?.acKey === group.acKey} statuses={statuses} onClick={() => selectAc(group)}/>)}</div>
            </section>
            <div ref={detailRef} className="detail-wrapper">{currentAc && <AcDetailPanel key={`${acPhoneIdentity(currentAc.acName,currentAc.cabang)}:${orderSetKey(currentAc.rows)}`} acGroup={currentAc} contactsReady={contactsConnection?.ready ?? true} templates={templates} activeTemplateKey={activeTemplateKey} onSelectTemplateKey={onSelectTemplateKey} onManageTemplates={onNavigateToTemplates} templateNow={templateNow} statuses={statuses} onStatusChange={onStatusChange} onPhoneChange={onPhoneChange} onPreviewImage={(url, name) => setPreviewModalData({isOpen: true, dataUrl: url, acName: name})} showToast={showToast} onPrevAc={() => selectAc(filteredAcGroups[Math.max(0, visibleAcIndex - 1)])} onNextAc={() => selectAc(filteredAcGroups[Math.min(filteredAcGroups.length - 1, visibleAcIndex + 1)])} hasPrev={visibleAcIndex > 0} hasNext={visibleAcIndex < filteredAcGroups.length - 1} currentIndex={visibleAcIndex} totalCount={filteredAcGroups.length} tableSettings={tableSettings} onNavigateToSettings={onNavigateToSettings}/>}</div>
          </div>
        ) : <div className="workspace-grid">{filteredAcGroups.map(group => <AcCard key={`${group.acKey}:${orderSetKey(group.rows)}`} acGroup={group} contactsReady={contactsConnection?.ready ?? true} templates={templates} activeTemplateKey={activeTemplateKey} onSelectTemplateKey={onSelectTemplateKey} onManageTemplates={onNavigateToTemplates} templateNow={templateNow} statuses={statuses} onStatusChange={onStatusChange} onPhoneChange={onPhoneChange} onPreviewImage={(url, name) => setPreviewModalData({isOpen: true, dataUrl: url, acName: name})} showToast={showToast} tableSettings={tableSettings}/>)}</div>}
      </section>
      <Suspense fallback={null}>
        {isPasteModalOpen && <PasteInputModal isOpen onClose={() => setIsPasteModalOpen(false)} onImportData={onImportData} existingRows={rawRows} showToast={showToast}/>}
        {previewModalData.isOpen && <ImagePreviewModal isOpen dataUrl={previewModalData.dataUrl} acName={previewModalData.acName} onClose={() => setPreviewModalData({isOpen: false, dataUrl: '', acName: ''})} showToast={showToast}/>}
      </Suspense>
    </div>
  )
}

