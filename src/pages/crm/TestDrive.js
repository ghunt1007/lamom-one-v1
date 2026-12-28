import { mineRows } from '../../utils/sellerView.js'
import { dayRows, driveClash } from '../../utils/testDriveDay.js'
import { clashWho } from '../../utils/tradeInOwner.js'
import { tapToOpen } from '../../utils/tapCard.js'
import { reviveIfLost } from '../../utils/bookingSync.js'
import { REVIVED_LINE } from '../../utils/reviveCustomer.js'
import { carOf } from '../../utils/carLabel.js'
import { calButton } from '../../utils/calLink.js'
import { listDocs, listLive, listAllDocs, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { showToast, getState } from '../../core/store.js'
import { formatDate, timeAgo, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { getVehicles } from '../../data/vehicleDatabase.js'
import { getSalesStaff } from '../../data/masterData.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { isProgramOwner } from '../../core/hierarchy.js'
import { scheduleTestDriveFollowup } from '../../utils/testDriveFollowup.js'
import { testDriveThanks } from '../../utils/bookingNotify.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { copyText } from '../../utils/copyText.js'
import { loadContactPrefs } from '../../utils/marketingOptOut.js'
import { sendToCustomer, lineUidFor } from '../../utils/customerSend.js'
import { testDriveApptText, addDaysYmd } from '../../utils/apptConfirmText.js'
import { tdShareUrl, tdLinkLine, tdReplyBadge } from '../../utils/tdShare.js'
import { newShareToken } from '../../utils/quoteShare.js'
import { escHtml } from '../../utils/escape.js'
import { attachCustomerPicker } from '../../utils/customerPickUi.js'
import { uniqueByPhone } from '../../utils/customerPick.js'
import { callLink } from '../../utils/callLink.js'
import { buildCallQueue, openCallQueue } from '../../utils/callQueue.js'
import { testDriveConversion } from '../../utils/testDriveConversion.js'
import { salesOptionsHtml } from '../../utils/defaultSalesperson.js'
import { quotesByCustomer } from '../../utils/customerSalesLines.js'
import { navigate } from '../../core/router.js'
import { customerPrograms, promoLines } from '../../utils/campaignLeads.js'
import { normalizeProgram } from '../../utils/salesPrograms.js'

// (v1.0.523) เดิมหน้านี้เขียน collection แยก 'test_drive_records' ของตัวเอง ในขณะที่ TestDriveScheduler.js
// (/dms/testdrive-schedule) เขียน collection 'test_drives' คนละตัวโดยสิ้นเชิง — ทำระบบเดียวกัน (นัด→ทดลองขับ→
// บันทึกผล) ซ้ำซ้อนกัน 2 ระบบไม่เชื่อมกันเลย ไม่มี companyId ผูกกับบริษัท และดู conversion rate จาก Test Drive
// ไปสู่การจองจริงไม่ได้เพราะข้อมูลกระจัดกระจาย — รวมให้ใช้ 'test_drives' เดียวกัน (เลือกเพราะ Scheduler มี
// company-scoping + real-time + กันจองซ้อนอยู่แล้ว) แมป field เดิม custName→customerName, vehicle→model,
// note→notes และเก็บ result/km/duration ที่หน้านี้เก็บอยู่แล้วไว้ในสคีมาร่วมด้วย (Scheduler ไม่ได้ใช้แต่ไม่กระทบ)
function toShared(old) {
  const statusMap = { inprogress: 'in_progress', noshow: 'no_show' }
  return {
    customerName: old.custName || '', phone: old.phone || '', model: old.vehicle || '',
    date: old.date || '', time: old.time || '', staff: old.staff || '',
    status: statusMap[old.status] || old.status || 'scheduled',
    result: old.result || null, notes: old.note || '', km: old.km || 0, duration: old.duration || 30,
  }
}

const TD_STATUS = {
  scheduled:   { label: '📅 นัดแล้ว', badge: 'primary' },
  confirmed:   { label: '✔️ ยืนยันแล้ว', badge: 'success' },
  in_progress: { label: '🚗 กำลังขับ', badge: 'warning' },
  done:        { label: '✅ เสร็จแล้ว', badge: 'success' },
  cancelled:   { label: '❌ ยกเลิก', badge: 'danger' },
  no_show:     { label: '👻 ไม่มา', badge: 'primary' },
}

// สถานะที่ไม่อยู่ในรายการ (ข้อมูลเก่า/นำเข้า เช่น completed) ไม่ให้ขึ้นป้าย "undefined"
const tdStatus = s => TD_STATUS[s] || (s === 'completed' ? TD_STATUS.done : { label: s || 'ไม่ระบุ', badge: 'secondary' })

const TD_RESULT = {
  interested:  { label: '🔥 สนใจมาก', badge: 'danger' },
  maybe:       { label: '🤔 อาจจะ', badge: 'warning' },
  notinterested:{ label: '😐 ไม่สนใจ', badge: 'primary' },
  booked:      { label: '📝 จองแล้ว!', badge: 'success' },
}

export default async function TestDrivePage(container) {
  const myGen = container.__routerGen
  seedDemoData()
  const canMigrate = isProgramOwner()

  let testdrives = []
  let allDrives = [] // ของทุกคน ใช้เช็กคิวชนเท่านั้น
  let conv = null
  // (v1.0.1957) ใบเสนอราคาของลูกค้าแต่ละคัน (id/เบอร์) — มีใบที่ออกหลังวันขับแล้ว → ปุ่มเปิดใบนั้นแทนทำใหม่
  let quotesOf = () => []
  let filterStatus = new URLSearchParams(window.location.search).get('filter') === 'nores' ? 'nores' : 'all' // (v1.0.1880) ?filter=nores จากศูนย์สั่งการ
  const dayView = window.location.pathname === '/dms/testdrive-schedule' // (v1.0.3304) แท็บ "ตารางเวลา" = หน้านี้ มุมมองรายวัน เห็นนัดของทั้งร้าน
  let day = todayBangkok()
  let loading = true
  let legacyCount = 0
  let migrating = false

  async function loadData() {
    loading = true
    try { allDrives = await listLive('test_drives', companyScopeFilters(), 'date', 'desc', 500); testdrives = await mineRows(allDrives, 'staff') } catch (e) { testdrives = []; allDrives = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
    // (v1.0.1431) ขับแล้วจองจริง — ดูจากใบจองของลูกค้าคนเดียวกัน (อ่านไม่ได้ = ไม่แสดง ใช้ตัวเลขจากช่องผลแทน)
    Promise.all([listLive('bookings', companyScopeFilters(), 'createdAt', 'desc', 2000), /* ต้องรู้ว่าใครถูกลบ */ listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 1500).catch(() => [])])
      .then(([bookings, customers]) => { conv = testDriveConversion({ testDrives: testdrives, bookings, customers, today: todayBangkok() }); if (container.__routerGen === myGen) renderPage() })
      .catch(() => {})
    listLive('quotations', companyScopeFilters(), 'createdDate', 'desc', 500)
      .then(rows => { quotesOf = quotesByCustomer(rows || []); if (container.__routerGen === myGen) renderPage() })
      .catch(() => {})
    if (canMigrate) checkLegacy()
  }
  const tdQuote = t => quotesOf({ id: t.customerId, phone: t.phone }).find(q => q.status !== 'cancelled' && String(q.createdDate || '').slice(0, 10) >= String(t.date || '').slice(0, 10))

  async function checkLegacy() {
    try {
      const legacy = await listAllDocs('test_drive_records', [], 'date', 'desc', 500)
      legacyCount = legacy.filter(d => !d._migrated && !d.deleted).length
    } catch { legacyCount = 0 }
    if (container.__routerGen === myGen) renderPage()
  }

  async function runMigration() {
    migrating = true
    renderPage()
    let migrated = 0, errors = 0
    try {
      const legacy = await listAllDocs('test_drive_records', [], 'date', 'desc', 500)
      for (const doc of legacy.filter(d => !d._migrated && !d.deleted)) {
        try {
          await createDoc('test_drives', { ...toShared(doc), companyId: myEffectiveCompanyId() })
          await updateDocData('test_drive_records', doc.id, { _migrated: true })
          migrated++
        } catch { errors++ }
      }
    } catch { showToast('อ่านข้อมูลเก่าไม่สำเร็จ', 'error') }
    migrating = false
    showToast(`✅ ย้ายข้อมูลเก่าแล้ว ${migrated} รายการ${errors ? ` (พลาด ${errors} รายการ)` : ''}`, errors ? 'warning' : 'success')
    await loadData()
  }

  // การ์ด: อัตราจองจริง + ต่อรุ่น + รายชื่อขับแล้วยังไม่จอง (โทรได้ทันที)
  function convHtml() {
    if (!conv) return ''
    const pct = v => Math.round(v * 100) + '%'
    const head = conv.rate != null ? `<div style="font-size:0.85rem">🎯 ขับแล้ว<b>จองจริง</b> <b style="color:var(--${conv.rate >= 0.3 ? 'success' : 'warning'})">${pct(conv.rate)}</b> <span style="color:var(--text-muted);font-size:0.76rem">(${conv.booked} จาก ${conv.n} ครั้ง · นับใบจองภายใน ${conv.windowDays} วันหลังขับ)</span></div>`
      + (conv.byModel.length > 1 ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">${conv.byModel.slice(0, 6).map(m => `<span class="badge" style="font-size:0.72rem">${escHtml(m.model)} ${pct(m.rate)} <span style="opacity:.7">(${m.n})</span></span>`).join('')}</div>` : '') : ''
    const MAX = 8
    const list = conv.chase.length ? `<div style="margin-top:${head ? 10 : 0}px;font-weight:600;font-size:0.82rem">📞 ขับแล้วยังไม่จอง ${conv.chase.length} ราย (2–30 วันล่าสุด) — โทรตามก่อนลูกค้าเย็นลง</div>
      <div style="display:flex;flex-direction:column;gap:4px;margin-top:6px">${conv.chase.slice(0, MAX).map(({ td, days }) => `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;font-size:0.8rem;min-width:0"><span style="min-width:0;overflow-wrap:anywhere"><b>${escHtml(td.customerName || 'ลูกค้า')}</b> · ${td.model ? escHtml(td.model) + ' · ' : ''}ขับเมื่อ ${days} วันก่อน${td.staff ? ' · 👤 ' + escHtml(td.staff) : ''}</span>${callLink(td.phone, td.customerName, { cid: td.customerId || '' })}</div>`).join('')}${conv.chase.length > MAX ? `<div style="font-size:0.74rem;color:var(--text-muted)">…และอีก ${conv.chase.length - MAX} ราย</div>` : ''}</div>` : ''
    const nq = tdQueue().length
    const qbtn = nq >= 2 ? `<button type="button" class="btn btn-primary btn-sm" id="td-callq" style="width:100%;margin-top:10px">📞 โทรไล่ทีละคน · ${nq} คน</button>` : ''
    return head || list ? `<div class="card" id="td-conv" style="padding:12px 14px;margin-bottom:14px">${head}${list}${qbtn}</div>` : ''
  }

  // (v1.0.2221) ขับแล้วยังไม่จอง (ผูกลูกค้าแล้ว + มีเบอร์) → คิวโทร
  function tdQueue() {
    const seen = new Set()
    return (conv?.chase || []).filter(({ td }) => td.customerId && String(td.phone || '').replace(/\D/g, '').length >= 9 && !seen.has(td.customerId) && seen.add(td.customerId))
  }

  function getStats() {
    const done = testdrives.filter(t => t.status === 'done' || t.status === 'completed').length
    const booked = testdrives.filter(t => t.result === 'booked').length
    return {
      total: testdrives.length,
      done,
      scheduled: testdrives.filter(t => t.status === 'scheduled').length,
      booked,
      // เดิมกันแค่ testdrives.length===0 แต่ตัวหารจริงคือ "done" — ถ้ามี testdrive แต่ยังไม่มีรายการไหน
      // เสร็จเลย (done===0) ยังโชว์ NaN% อยู่ดี กันตัวหารเป็น 0 ตรงๆ
      convRate: done > 0 ? Math.round(booked / done * 100) : 0,
    }
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const s = getStats()
    // (v1.0.1880) ตัวกรอง "📝 ยังไม่บันทึกผล" = วันนัดผ่านไปแล้วแต่ยังเป็นนัด/กำลังขับ และไม่มีผล
    const noRes = t => !t.result && ['scheduled', 'confirmed', 'in_progress'].includes(t.status || 'scheduled') && String(t.date || '').slice(0, 10) < todayBangkok() && !t.deleted
    const nNoRes = testdrives.filter(noRes).length
    const filtered = filterStatus === 'all' ? testdrives : filterStatus === 'nores' ? testdrives.filter(noRes) : testdrives.filter(t => (t.status === 'completed' ? 'done' : t.status) === filterStatus)
    // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
    // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
    const today = todayBangkok()
    const todayTDs = testdrives.filter(t => t.date === today && ['scheduled','confirmed'].includes(t.status))
    if (dayView) {
      container.innerHTML = `<div class="page-content animate-slide fx-page"><section class="fx-hero fx-compact"><div class="page-header">
        <div><div class="page-title">🗓 ตารางทดลองขับ</div><div class="page-subtitle">นัดของทั้งร้านในแต่ละวัน แตะช่องว่างเพื่อนัดได้เลย</div></div>
        <div class="page-actions"><button class="btn btn-primary" id="new-td-btn">+ นัดทดลองขับ</button></div></div></section>${dayHtml()}</div>`
      document.getElementById('new-td-btn').addEventListener('click', () => openNewForm({ date: day }))
      return bindDay()
    }

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🚗 ทดลองขับ</div>
            <div class="page-subtitle">นัดหมาย · ติดตาม · บันทึกผล</div>
          </div>
          <div class="page-actions">
            ${todayTDs.length > 0 ? `<span class="badge badge-primary">📅 วันนี้ ${todayTDs.length} นัด</span>` : ''}
            <button class="btn btn-primary" id="new-td-btn">+ นัดทดลองขับ</button>
          </div>
        </div>
        </section>

        ${canMigrate && legacyCount > 0 ? `
        <div class="card" style="padding:10px 14px;margin-bottom:14px;border:1px solid var(--warning);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <span style="font-size:0.8rem;color:var(--warning)">⚠️ พบข้อมูล Test Drive เก่า ${legacyCount} รายการจากระบบเดิม (test_drive_records) ที่ยังไม่ได้ย้ายมารวม</span>
          <button class="btn btn-warning btn-sm" id="migrate-legacy-btn" ${migrating ? 'disabled' : ''}>${migrating ? '⏳ กำลังย้าย...' : '🔧 ย้ายข้อมูลเก่ามารวม'}</button>
        </div>` : ''}

        <!-- ผลลัพธ์สั้น ๆ บรรทัดเดียว (ตัวเลขแต่ละสถานะอยู่บนปุ่มกรองด้านล่างแล้ว) -->
        ${conv?.rate != null ? '' : s.done ? `<div style="font-size:0.82rem;color:var(--text-2);margin-bottom:14px">🎯 ขับแล้วจอง <b style="color:var(--${s.convRate >= 30 ? 'success' : 'warning'})">${s.convRate}%</b> <span style="color:var(--text-muted)">(จองต่อ ${s.booked} จากที่ขับเสร็จ ${s.done} ครั้ง)</span></div>` : ''}

        <!-- Today's schedule -->
        ${todayTDs.length > 0 ? `
          <div class="card" style="padding:16px;margin-bottom:16px;border:1px solid var(--primary)">
            <div class="dash-h" style="font-weight:700;color:var(--primary);margin-bottom:12px"><span class="fx-chip fx-chip-sm">📅</span> นัดทดลองขับวันนี้ (${todayTDs.length} รายการ)</div>
            <div style="display:flex;flex-direction:column;gap:8px">
              ${todayTDs.map(t => `
                <div style="display:flex;align-items:center;gap:10px;padding:10px;background:var(--primary-dim);border-radius:var(--radius-md)">
                  <div style="font-size:1.3rem;flex-shrink:0">🚗</div>
                  <div style="flex:1">
                    <div style="font-weight:600">${escHtml(t.customerName)} · ${escHtml(t.time)}${t.licenseOk === true ? ' <span title="เช็คใบขับขี่แล้ว (AI อ่านจากรูปใบขับขี่)" style="font-size:0.66rem;font-weight:600;color:var(--success)">🪪✓</span>' : t.licenseOk === false ? ' <span title="ใบขับขี่หมดอายุ" style="font-size:0.66rem;font-weight:600;color:var(--danger)">🪪 หมดอายุ</span>' : ''}${t.formSigned ? ' <span title="มีใบขอทดลองขับที่ลูกค้าเซ็นแล้ว (AI อ่านจากรูป)" style="font-size:0.66rem;font-weight:600;color:var(--success)">📝✓</span>' : ''}${t.via === 'line' ? ' <span title="ลงนัดทาง LINE" style="font-size:0.66rem;font-weight:600;color:#06c755">📱LINE</span>' : ''}${t.rescheduledVia === 'line' ? ' <span title="เลื่อนนัดทาง LINE" style="font-size:0.66rem;color:var(--text-muted)">↻เลื่อนแล้ว</span>' : ''}</div>
                    <div style="font-size:0.78rem;color:var(--text-muted)">${escHtml(t.model)} · ${escHtml(t.staff)}</div>
                  </div>
                  <button class="btn btn-primary btn-sm start-td-btn" data-id="${t.id}">✅ บันทึกผล</button>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${convHtml()}

        <!-- Filter -->
        <div class="chip-scroll" style="overflow-x:auto;display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
          <button class="btn btn-sm ${filterStatus==='all'?'btn-primary':'btn-secondary'} fs-btn" data-s="all">ทั้งหมด ${s.total}</button>
          ${Object.entries(TD_STATUS).map(([k,v]) => [k, v, testdrives.filter(t => (t.status === 'completed' ? 'done' : t.status) === k).length])
            .filter(([k, , n]) => n || filterStatus === k)
            .map(([k, v, n]) => `<button class="btn btn-sm ${filterStatus===k?'btn-primary':'btn-secondary'} fs-btn" data-s="${k}">${v.label} ${n}</button>`).join('')}
          ${nNoRes || filterStatus === 'nores' ? `<button class="btn btn-sm ${filterStatus==='nores'?'btn-primary':'btn-warning'} fs-btn" data-s="nores" title="วันนัดผ่านไปแล้วแต่ยังไม่บันทึกผล — บันทึกแล้วระบบนัดโทรตามให้">📝 ยังไม่บันทึกผล ${nNoRes}</button>` : ''}
        </div>

        <!-- Table -->
        <div class="card tbl-cards-wrap" style="padding:0;overflow:hidden">
          <div class="table-wrap"><table class="table tbl-cards">
            <thead><tr><th>ลูกค้า</th><th>รุ่นที่ขับ</th><th>วันที่/เวลา</th><th>เซลส์</th><th>สถานะ</th><th>ผลลัพธ์</th><th></th></tr></thead>
            <tbody>
              ${filtered.length ? filtered.map(t => {
                const st = tdStatus(t.status)
                const rs = TD_RESULT[t.result]
                return `<tr>
                  <td>
                    <div style="font-weight:600">${escHtml(t.customerName)}${t.licenseOk === true ? ' <span title="เช็คใบขับขี่แล้ว" style="font-size:0.66rem;font-weight:600;color:var(--success)">🪪✓</span>' : t.licenseOk === false ? ' <span title="ใบขับขี่หมดอายุ" style="font-size:0.66rem;font-weight:600;color:var(--danger)">🪪 หมดอายุ</span>' : ''}${t.formSigned ? ' <span title="มีใบขอทดลองขับที่ลูกค้าเซ็นแล้ว (AI อ่านจากรูป)" style="font-size:0.66rem;font-weight:600;color:var(--success)">📝✓</span>' : ''}${t.via === 'line' ? ' <span title="ลงนัดทาง LINE" style="font-size:0.66rem;font-weight:600;color:#06c755">📱LINE</span>' : ''}${t.rescheduledVia === 'line' ? ' <span title="เลื่อนนัดทาง LINE" style="font-size:0.66rem;color:var(--text-muted)">↻เลื่อนแล้ว</span>' : ''}</div>
                    <div style="font-size:0.73rem;color:var(--text-muted)">${callLink(t.phone, t.customerName, { cid: t.customerId || '' })}</div>
                    ${(rb => rb ? `<div class="td-reply" style="font-size:0.72rem;font-weight:600;color:${rb.startsWith('✅') ? 'var(--success,#15803d)' : rb.startsWith('👀') ? 'var(--text-muted)' : 'var(--warning-text,#b45309)'};overflow-wrap:anywhere">${escHtml(rb)}</div>` : '')(tdReplyBadge(t, todayBangkok()))}
                  </td>
                  <td style="font-size:0.83rem">${escHtml(t.model)}</td>
                  <td style="font-size:0.82rem;white-space:nowrap">📅 ${t.date ? formatDate(t.date) : '-'} ${escHtml(t.time)}</td>
                  <td style="font-size:0.83rem;color:var(--text-muted)">${escHtml(t.staff)}</td>
                  <td><span class="badge badge-${st?.badge}">${st?.label ?? '-'}</span></td>
                  <td>${rs ? `<span class="badge badge-${rs.badge}">${rs.label}</span>${t.resultVia === 'line' ? ' <span title="บันทึกผลทาง LINE" style="font-size:0.66rem;font-weight:600;color:#06c755">📱</span>' : ''}` : '<span class="tbl-empty">-</span>'}</td>
                  <td>
                    <div style="display:flex;gap:3px">
                      <button class="btn btn-ghost btn-sm td-view-btn" data-id="${t.id}" title="ดูรายละเอียด">📋 ดู</button>
                      ${['scheduled','confirmed','in_progress'].includes(t.status) ? `<button class="btn btn-primary btn-sm td-result-btn" data-id="${t.id}">✅ บันทึกผล</button>` : ''}
                      ${['interested', 'maybe'].includes(t.result) || (['scheduled', 'confirmed', 'in_progress'].includes(t.status) && String(t.date || '').slice(0, 10) === todayBangkok()) ? (tq => tq ? `<button class="btn btn-secondary btn-sm td-quote-open" data-q="${escHtml(tq.id)}" title="ออกใบเสนอให้ลูกค้าคนนี้แล้ว — เปิดดู">📄 ใบเสนอ: ${escHtml(({ draft: 'ร่าง', sent: 'ส่งแล้ว', accepted: 'ตกลง', rejected: 'ไม่เอา' })[tq.status] || tq.status || '')}</button>` : `<button class="btn btn-secondary btn-sm td-quote-btn" data-id="${t.id}" title="ทำใบเสนอราคาให้ลูกค้าคนนี้ (กรอกชื่อ/รุ่นให้)">📄 ใบเสนอ</button>`)(tdQuote(t)) : ''}
                    </div>
                  </td>
                </tr>`
              }).join('') : `<tr><td colspan="7"><div class="empty-state" style="padding:32px"><div class="empty-icon">🚗</div><div class="empty-title">ไม่มีรายการ</div></div></td></tr>`}
            </tbody>
          </table></div>
        </div>
      </div>
    `

    document.getElementById('new-td-btn')?.addEventListener('click', () => openNewForm())
    document.getElementById('td-callq')?.addEventListener('click', () => {
      const rows = tdQueue()
      const pseudo = rows.map(({ td, days }) => ({ _pseudo: true, id: td.customerId, name: td.customerName || 'ลูกค้า', phone: td.phone, interestedModel: td.model || '', notes: `🚙 ทดลองขับเมื่อ ${days} วันก่อน${td.staff ? ' · ' + td.staff : ''}` }))
      openCallQueue(buildCallQueue(rows.map(({ td }) => ({ cid: td.customerId, why: '🚙 ขับแล้วยังไม่จอง' })), pseudo), {
        onOpen: c => navigate('/crm/customers?id=' + encodeURIComponent(c.id)),
      })
    })
    document.querySelectorAll('.fs-btn').forEach(b => b.addEventListener('click', () => { filterStatus = b.dataset.s; renderPage() }))
    // (v1.0.1921) ทดลองขับแล้วสนใจ → ทำใบเสนอราคาต่อทันที (ฟอร์มกรอกชื่อ/เบอร์/รุ่นให้ · ส่วนลดที่อนุมัติแล้วมีปุ่มใส่ให้)
    document.querySelectorAll('.td-quote-open').forEach(b => b.addEventListener('click', () => navigate('/crm/quotation?open=' + encodeURIComponent(b.dataset.q))))
    document.querySelectorAll('.td-quote-btn').forEach(b => b.addEventListener('click', () => quoteFor(testdrives.find(x => x.id === b.dataset.id))))
    tapToOpen(document.querySelector('.tbl-cards'), 'tbody tr', '.td-view-btn') // (v1.0.2357) แตะทั้งแถว/การ์ด = ดูรายละเอียด
    document.querySelectorAll('.td-view-btn').forEach(b => {
      b.addEventListener('click', () => { const t = testdrives.find(x => x.id === b.dataset.id); if (t) openDetail(t) })
    })
    document.querySelectorAll('.td-result-btn, .start-td-btn').forEach(b => {
      b.addEventListener('click', () => { const t = testdrives.find(x => x.id === b.dataset.id); if (t) openResultForm(t) })
    })
    document.getElementById('migrate-legacy-btn')?.addEventListener('click', runMigration)
  }

  // มุมมองรายวัน: ทุกนัดของร้านในวันนั้น รวมเวลาที่ไม่ลงชั่วโมงเต็มและนัดที่ตรงกัน
  function dayHtml() {
    const today = todayBangkok(), list = allDrives.filter(t => String(t.date || '').slice(0, 10) === day), n = k => list.filter(t => k.includes(t.status)).length
    const name = { [today]: 'วันนี้', [addDaysYmd(today, 1)]: 'พรุ่งนี้', [addDaysYmd(today, -1)]: 'เมื่อวาน' }[day]
    return `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px">
        <button class="btn btn-secondary btn-sm" id="tdd-prev" aria-label="วันก่อนหน้า">◀</button><input type="date" class="input" id="tdd-day" value="${day}" aria-label="เลือกวัน" style="width:auto"><button class="btn btn-secondary btn-sm" id="tdd-next" aria-label="วันถัดไป">▶</button>
        ${day === today ? '' : '<button class="btn btn-ghost btn-sm" id="tdd-today">กลับมาวันนี้</button>'}
        <span style="font-size:0.84rem;color:var(--text-muted)">${name ? `<b style="color:var(--text)">${name}</b> ` : ''}${list.length ? `${list.length} นัด${n(['done', 'completed']) ? ` · ขับแล้ว ${n(['done', 'completed'])}` : ''}${n(['no_show']) ? ` · ไม่มา ${n(['no_show'])}` : ''}` : 'ยังไม่มีนัด'}</span></div>
      <div class="card" style="padding:4px 14px">${dayRows(allDrives, day).map(r => `<div style="display:flex;gap:12px;padding:9px 0;border-bottom:1px solid var(--border);align-items:flex-start">
        <div style="flex:0 0 46px;font-size:0.82rem;font-weight:700;color:var(--text-muted);padding-top:9px">${r.time || 'ไม่ระบุ'}</div>
        <div style="flex:1;min-width:0;display:grid;gap:7px">${r.list.map(t => { const st = tdStatus(t.status), mine = testdrives.some(x => x.id === t.id), rs = mine && TD_RESULT[t.result]; return `<div ${mine ? `class="tdd-item" data-id="${escHtml(t.id)}" role="button" tabindex="0"` : ''} style="display:flex;flex-wrap:wrap;gap:6px 10px;justify-content:space-between;align-items:center;padding:9px 12px;background:var(--surface-2);border-radius:var(--radius-sm);cursor:${mine ? 'pointer' : 'default'}">
          <span style="min-width:0;overflow-wrap:anywhere;font-size:0.86rem"><b>${escHtml(t.time || '')} ${escHtml(clashWho(t, mine) || 'ลูกค้า')}</b><br><span style="font-size:0.76rem;color:var(--text-muted)">${[t.model, t.staff].filter(Boolean).map(escHtml).join(' · ')}</span></span>
          <span style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><span class="badge badge-${st?.badge}">${st?.label ?? '-'}</span>${rs ? `<span class="badge badge-${rs.badge}">${rs.label}</span>` : ''}${mine && t.status === 'scheduled' && day >= today ? `<button class="btn btn-secondary btn-xs tdd-ok" data-id="${escHtml(t.id)}">✓ ลูกค้ายืนยัน</button>` : ''}${mine && ['scheduled', 'confirmed', 'in_progress'].includes(t.status) && day <= today ? `<button class="btn btn-primary btn-xs tdd-res" data-id="${escHtml(t.id)}">บันทึกผล</button>` : ''}</span></div>` }).join('')}
          ${!r.list.length ? day < today ? '<div style="font-size:0.78rem;color:var(--text-muted);padding:9px 0">ไม่มีนัด</div>' : `<button type="button" class="tdd-free" data-t="${r.time}" style="text-align:left;padding:9px 12px;border:1px dashed var(--border);border-radius:var(--radius-sm);background:none;color:var(--text-muted);font:inherit;font-size:0.78rem;cursor:pointer">+ ว่าง แตะเพื่อนัด</button>` : ''}</div></div>`).join('')}</div>`
  }
  function bindDay() {
    const $ = s => container.querySelector(s), go = d => { if (d) { day = d; renderPage() } }, of = b => allDrives.find(x => x.id === b.dataset.id)
    $('#tdd-prev').addEventListener('click', () => go(addDaysYmd(day, -1)))
    $('#tdd-next').addEventListener('click', () => go(addDaysYmd(day, 1)))
    $('#tdd-today')?.addEventListener('click', () => go(todayBangkok()))
    $('#tdd-day').addEventListener('change', e => go(e.target.value))
    container.querySelectorAll('.tdd-free').forEach(b => b.addEventListener('click', () => openNewForm({ date: day, time: b.dataset.t })))
    container.querySelectorAll('.tdd-item').forEach(b => { b.addEventListener('click', () => openDetail(of(b))); b.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === b) openDetail(of(b)) }) })
    container.querySelectorAll('.tdd-res').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openResultForm(of(b)) }))
    container.querySelectorAll('.tdd-ok').forEach(b => b.addEventListener('click', async e => {
      e.stopPropagation(); b.disabled = true
      try { await updateDocData('test_drives', b.dataset.id, { status: 'confirmed' }); showToast('✅ บันทึกว่าลูกค้ายืนยันแล้ว', 'success'); await loadData() } catch { b.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
  }

  function openDetail(t) {
    const st = tdStatus(t.status)
    const rs = TD_RESULT[t.result]
    openModal({
      title: '🚗 ' + escHtml(t.customerName) + ' — ทดลองขับ', size:'md',
      body: `<div style="display:flex;flex-direction:column;gap:10px">
        <div style="display:flex;gap:6px">${rs ? `<span class="badge badge-${rs.badge}">${rs.label}</span>` : ''}<span class="badge badge-${st?.badge}">${st?.label ?? '-'}</span></div>
        ${dr('🚗','รถ',t.model)}${dr('📅','วันที่',t.date+' '+t.time)}
        ${dr('👤','เซลส์',t.staff)}<div style="font-size:0.83rem;display:flex;gap:6px"><span>📞</span><span style="color:var(--text-muted);min-width:70px">โทร</span><span>${callLink(t.phone, t.customerName, { icon: '', cid: t.customerId || '' })}</span></div>
        ${t.km ? dr('📏','ระยะทาง',t.km+' กม.') : ''}
        ${t.duration ? dr('⏱','ระยะเวลา',t.duration+' นาที') : ''}
        ${t.notes ? `<div style="background:var(--surface-2);padding:10px;border-radius:var(--radius-md);font-size:0.85rem">${escHtml(t.notes)}</div>` : ''}
      </div>`,
      footer: `<button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">ปิด</button>${['scheduled', 'confirmed'].includes(t.status) && String(t.date || '') >= todayBangkok() ? calButton({ title: `ทดลองขับ ${t.model || ''} — ${t.customerName || ''}`, date: t.date, time: t.time, details: t.phone ? 'โทร ' + t.phone : '' }, '📅 ลงปฏิทิน') : ''}${t.phone && !['done', 'completed', 'cancelled', 'no_show', 'in_progress'].includes(t.status) && String(t.date || '') >= todayBangkok() ? `<button class="btn btn-success" id="td-confirm">💬 ส่งยืนยันนัด${t.confirmSentAt ? ' (ส่งแล้ว)' : ''}</button>` : ''}`
    })
    // (v1.0.1374) ส่งยืนยันนัดทดลองขับให้ลูกค้า — ผูก LINE = LINE · ไม่ผูก = SMS · นัดพรุ่งนี้ = จด lineRemindFor (ระบบเตือน 17:00 ไม่ส่งซ้ำ)
    document.getElementById('td-confirm')?.addEventListener('click', async e => {
      const btn = e.currentTarget
      btn.disabled = true
      const today = todayBangkok()
      let prefs = null
      try { prefs = await loadContactPrefs() } catch { prefs = null }
      const via = lineUidFor(t.phone, prefs) ? 'LINE' : 'SMS'
      // (v1.0.2616) แนบลิงก์ให้ลูกค้ากดยืนยัน/ขอเลื่อนเอง (เซลส์ได้แจ้งเตือน LINE ทันที)
      const tok = t.shareToken || newShareToken()
      const text = testDriveApptText(t, today) + tdLinkLine(tdShareUrl(tok))
      const ok = await confirmDialog({ title: '💬 ส่งยืนยันนัดทดลองขับ', message: `ส่งทาง ${via} ถึง ${t.customerName || t.phone}:\n\n${text}`, confirmText: `ส่ง ${via}` })
      if (!ok) { btn.disabled = false; return }
      try {
        // (v1.0.2803) เก็บรหัสลิงก์ก่อนส่ง — เดิมส่งก่อน ถ้าเก็บไม่เข้า ลูกค้าได้ลิงก์ที่เปิดไม่ได้
        if (!t.shareToken) { const s = { shareToken: tok, shareAt: new Date().toISOString() }; await updateDocData('test_drives', t.id, s); Object.assign(t, s) }
        const used = await sendToCustomer(t.phone, text, prefs)
        const patch = { confirmSentAt: new Date().toISOString(), confirmSentVia: used }
        if (String(t.date || '').slice(0, 10) === addDaysYmd(today, 1)) patch.lineRemindFor = String(t.date).slice(0, 10)
        await updateDocData('test_drives', t.id, patch).catch(() => {})
        Object.assign(t, patch)
        btn.textContent = '✔ ส่งแล้ว'
        showToast(`✅ ส่งยืนยันนัดทาง ${used} แล้ว`, 'success')
      } catch (err) { btn.disabled = false; showToast('❌ ส่งไม่สำเร็จ: ' + (err?.message || err), 'error') }
    })
  }

  function openResultForm(t, preset = {}) {
    const { el, close } = openModal({
      title: '✅ บันทึกผลทดลองขับ — ' + escHtml(t.customerName), size:'md',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div style="font-size:0.85rem;color:var(--text-muted)">${escHtml(t.model)} · ${formatDate(t.date)} ${escHtml(t.time)}</div>
        <div class="input-group"><label class="input-label">สถานะ</label>
          <select class="input" id="tr-status">
            <option value="done">✅ เสร็จแล้ว</option>
            <option value="no_show">👻 ไม่มา</option>
            <option value="cancelled">❌ ยกเลิก</option>
          </select>
        </div>
        <div class="input-group"><label class="input-label">ผลลัพธ์</label>
          <select class="input" id="tr-result">
            <option value="">— ยังไม่ระบุ —</option>
            ${Object.entries(TD_RESULT).map(([k,v]) => `<option value="${__escA(k)}">${v.label}</option>`).join('')}
          </select>
        </div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">ระยะทาง (กม.)</label><input class="input" type="number" id="tr-km" value="${__escA(t.km || 0)}"></div>
          <div class="input-group"><label class="input-label">ระยะเวลา (นาที)</label><input class="input" type="number" id="tr-dur" value="${__escA(t.duration || 30)}"></div>
        </div>
        <div class="input-group"><label class="input-label">หมายเหตุ/Feedback</label><textarea class="input" id="tr-note" rows="2">${escHtml(t.notes||'')}</textarea></div>
      </div>`,
      footer: `<button class="btn btn-secondary" id="trc">ยกเลิก</button><button class="btn btn-primary" id="trs">💾 บันทึก</button>`
    })
    if (['done', 'no_show', 'cancelled'].includes(preset.status)) el.querySelector('#tr-status').value = preset.status
    if (preset.result && TD_RESULT[preset.result]) el.querySelector('#tr-result').value = preset.result
    if (preset.note) el.querySelector('#tr-note').value = [t.notes || '', preset.note].filter(Boolean).join('\n')
    el.querySelector('#trc').addEventListener('click', close)
    el.querySelector('#trs').addEventListener('click', async () => {
      const fields = {
        status: el.querySelector('#tr-status').value,
        result: el.querySelector('#tr-result').value || null,
        km: +el.querySelector('#tr-km').value,
        duration: +el.querySelector('#tr-dur').value,
        notes: el.querySelector('#tr-note').value.trim(),
      }
      try {
        await updateDocData('test_drives', t.id, fields)
        const fu = await scheduleTestDriveFollowup(t, fields)
        showToast(`✅ บันทึกผลทดลองขับแล้ว${fu ? ' · นัดโทรตามพรุ่งนี้ให้แล้ว' : ''}`, 'success'); close()
        await loadData()
        if (fields.status === 'done') offerThanks({ ...t, ...fields })
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function quoteFor(t) {
    if (!t) return
    try { sessionStorage.setItem('lamom_quote_prefill', JSON.stringify({ customerId: t.customerId || '', customerName: t.customerName || '', phone: t.phone || '', interestedModel: t.model || '', salesperson: t.staff || '' })) } catch { /* เปิดฟอร์มเปล่า */ }
    navigate('/crm/quotation')
  }

  // (v1.0.2477) โปรของรุ่นที่ลูกค้าขับ (โหลดครั้งเดียวตอนเปิดหน้า) → ต่อท้ายข้อความขอบคุณ
  let tdPrograms = []
  listLive('sales_programs', [], 'dateFrom', 'desc', 1000).then(rows => { tdPrograms = rows.filter(r => !r.deleted).map(r => ({ ...normalizeProgram(r), id: r.id })) }).catch(() => {})
  function tdPromo(t) {
    try {
      const v = getVehicles().find(x => String(x.model || '').toLowerCase() === String(t.model || '').toLowerCase())
      const list = customerPrograms(tdPrograms, t.model, { brand: v?.brand || '', today: todayBangkok() })
      if (!list.length) return null
      return { lines: promoLines(list), until: list.map(p => p.dateTo).filter(Boolean).sort()[0] || '' }
    } catch { return null }
  }
  // ทดลองขับเสร็จ → เสนอข้อความขอบคุณให้คัดลอกไปส่ง LINE (ลูกค้าที่ได้รับข้อความวันเดียวกันมักตอบกลับและคุยต่อ)
  function offerThanks(t) {
    const { el, close } = openModal({
      title: '💌 ส่งข้อความขอบคุณ ' + escHtml(t.customerName), size: 'sm',
      body: `<div style="font-size:0.74rem;color:var(--text-muted);margin-bottom:6px">แก้ข้อความได้ก่อนคัดลอกไปส่งทาง LINE</div><textarea class="input" id="td-thanks" data-no-mic rows="5" style="width:100%;font-size:16px">${escHtml(testDriveThanks(t, t.result, tdPromo(t)) + (['interested', 'maybe'].includes(t.result) && t.shareToken ? `\n\n📄 อยากได้ใบเสนอราคา กดขอได้ที่ลิงก์นี้ 👉 ${tdShareUrl(t.shareToken)}` : ''))}</textarea>`,
      footer: `<button class="btn btn-secondary" id="tdt-skip">ไม่ต้อง</button>${['interested', 'maybe'].includes(t.result) ? '<button class="btn btn-secondary" id="tdt-quote">📄 ทำใบเสนอต่อ</button>' : ''}<button class="btn btn-primary" id="tdt-copy">📋 คัดลอกไปส่ง</button>`,
    })
    el.querySelector('#tdt-skip').addEventListener('click', close)
    el.querySelector('#tdt-quote')?.addEventListener('click', () => { close(); quoteFor(t) })
    el.querySelector('#tdt-copy').addEventListener('click', async () => {
      if (await copyText(el.querySelector('#td-thanks').value, '📋 คัดลอกแล้ว', 'คัดลอกไม่สำเร็จ — กดค้างที่ข้อความแล้วคัดลอกเอง')) close()
    })
    // (v1.0.1366) ลูกค้าผูก LINE กับร้านแล้ว (ตามเบอร์) = ปุ่ม 💚 ส่ง LINE ส่งเข้าแชตให้เลย (พนักงานกดเองเท่านั้น)
    if (t.phone) loadContactPrefs().then(prefs => {
      if (!lineUidFor(t.phone, prefs) || !el.isConnected) return
      const copyBtn = el.querySelector('#tdt-copy')
      if (!copyBtn) return
      copyBtn.className = 'btn btn-secondary'
      copyBtn.insertAdjacentHTML('afterend', '<button class="btn btn-primary" id="tdt-line">💚 ส่ง LINE</button>')
      el.querySelector('#tdt-line').addEventListener('click', async e => {
        const btn = e.currentTarget
        btn.disabled = true
        try { await sendToCustomer(t.phone, el.querySelector('#td-thanks').value, prefs) } catch (err) { btn.disabled = false; showToast('❌ ส่ง LINE ไม่สำเร็จ: ' + (err?.message || err), 'error'); return }
        close()
        showToast(`💚 ส่งข้อความขอบคุณเข้า LINE ของ ${t.customerName || 'ลูกค้า'} แล้ว`, 'success')
      })
    }).catch(() => {})
  }

  function openNewForm(pre = null) {
    const today = todayBangkok()
    const { el, close } = openModal({
      title: '➕ นัดทดลองขับใหม่', size:'md',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div class="grid-2">
          <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="nf-name" placeholder="ชื่อ-นามสกุล"></div>
          <div class="input-group"><label class="input-label">โทรศัพท์</label><input class="input" id="nf-phone" placeholder="08x-xxx-xxxx"></div>
        </div>
        <div id="nf-cust-sug" class="cp-box"></div>
        <div class="input-group"><label class="input-label">รถที่ทดลองขับ</label>
          <select class="input" id="nf-vehicle">${tdVehicleOptions()}</select>
        </div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">วันที่</label><input class="input" type="date" id="nf-date" value="${__escA(today)}"></div>
          <div class="input-group"><label class="input-label">เวลา</label><input class="input" type="time" id="nf-time" value="10:00"></div>
        </div>
        <div class="input-group"><label class="input-label">Sales ที่รับผิดชอบ</label>
          <select class="input" id="nf-staff">${salesOptionsHtml(getSalesStaff(), { me: getState('user')?.displayName || '', isSales: getState('user')?.role === 'sales' })}</select>
        </div>
      </div>`,
      footer: `<button class="btn btn-secondary" id="nfc">ยกเลิก</button><button class="btn btn-primary" id="nfs">📅 นัดหมาย</button>`
    })
    el.querySelector('#nfc').addEventListener('click', close)
    // (v1.0.1990) พิมพ์ชื่อ/เบอร์ → แนะนำลูกค้าเดิม กดเลือกแล้วผูกนัดกับลูกค้า + เลือกรุ่นที่สนใจให้
    const picker = pre?.customerId ? null : attachCustomerPicker({ nameEl: el.querySelector('#nf-name'), phoneEl: el.querySelector('#nf-phone'), box: el.querySelector('#nf-cust-sug'),
      load: () => mineRows(listLive('customers', companyScopeFilters(), 'createdAt', 'desc', 3000), 'assignedTo'),
      onPick: c => { const k = x => String(x || '').toLowerCase().replace(/\s+/g, ''); const opt = c.interestedModel && [...el.querySelectorAll('#nf-vehicle option')].find(o => k(o.value).includes(k(c.interestedModel)) || k(c.interestedModel).includes(k(o.value))); if (opt) el.querySelector('#nf-vehicle').value = opt.value } })
    // (v1.0.1927) มาจากหน้า Walk-in (ลูกค้าอยู่ที่โชว์รูม) → ใส่ชื่อ/เบอร์/รุ่น/เซลส์ + เวลาตอนนี้ให้
    if (pre) {
      if (pre.name) el.querySelector('#nf-name').value = pre.name
      if (pre.phone) el.querySelector('#nf-phone').value = pre.phone
      const k = x => String(x || '').toLowerCase().replace(/\s+/g, '')
      const opt = pre.model && [...el.querySelectorAll('#nf-vehicle option')].find(o => k(o.value).includes(k(pre.model)) || k(pre.model).includes(k(o.value)))
      if (opt) el.querySelector('#nf-vehicle').value = opt.value
      const st = pre.staff && [...el.querySelectorAll('#nf-staff option')].find(o => o.value === pre.staff)
      if (st) el.querySelector('#nf-staff').value = st.value
      if (pre.now) { const t = new Date(Date.now() + 7 * 3600e3); el.querySelector('#nf-time').value = t.toISOString().slice(11, 16) }
      // (v1.0.2680) วัน/เวลาที่ลูกค้าบอกในแชต/เสียงคุย (AI อ่าน)
      if (/^\d{4}-\d{2}-\d{2}$/.test(pre.date || '') && el.querySelector('#nf-date')) el.querySelector('#nf-date').value = pre.date
      if (/^\d{2}:\d{2}$/.test(pre.time || '') && el.querySelector('#nf-time')) el.querySelector('#nf-time').value = pre.time
      if (pre.result) el.querySelector('#nfs').textContent = '🚙 ลงทดลองขับ แล้วบันทึกผล'
    }
    el.querySelector('#nfs').addEventListener('click', async (e) => {
      const name = el.querySelector('#nf-name').value.trim()
      if (!name) { showToast('ใส่ชื่อลูกค้าก่อน', 'warning'); el.querySelector('#nf-name').focus(); return } // (v1.0.2384) เดิมกดแล้วเงียบ ไม่รู้ว่าทำไมไม่บันทึก
      const date = el.querySelector('#nf-date').value
      const time = el.querySelector('#nf-time').value
      // (v1.0.523) รวมเข้า collection เดียวกับ TestDriveScheduler.js แล้ว — เพิ่มเช็คจองซ้อนเหมือนกัน
      // (เดิมหน้านี้ไม่เคยเช็คเลย ต่างจาก Scheduler ที่กันไว้แล้ว ตอนนี้ใช้ข้อมูลร่วมกันต้องกันให้ตรงกันทั้ง 2 ทาง)
      // (v1.0.3304) คนละรุ่นคนละเซลส์นัดเวลาเดียวกันได้ · รุ่นหรือเซลส์ซ้ำ = ถามก่อน (ร้านอาจมีรถทดลองขับรุ่นเดียวกันหลายคัน)
      const clash = pre?.result ? null : driveClash(allDrives, { date, time, model: el.querySelector('#nf-vehicle').value, staff: el.querySelector('#nf-staff').value })
      if (clash && !await confirmDialog({ title: 'เวลานี้มีนัดอยู่แล้ว', message: `${formatDate(date)} ${escHtml(clash.t.time)} มีนัดของ ${escHtml(clashWho(clash.t, testdrives.some(x => x.id === clash.t.id)))} ใช้${clash.same === 'car' ? 'รถรุ่นเดียวกัน' : 'เซลส์คนเดียวกัน'} นัดซ้อนเลยไหม`, confirmText: 'นัดซ้อน' })) return
      // เดิมปุ่มนี้ไม่ disable ระหว่างรอบันทึก กดซ้ำเร็วๆจะสร้างนัด Test Drive ซ้ำ 2 รายการ
      const btn = el.querySelector('#nfs')
      btn.disabled = true
      const cid = pre?.customerId || picker?.id || uniqueByPhone(picker?.list() || [], el.querySelector('#nf-phone').value)?.id || ''
      try {
        const rec = {
          customerName: name,
          phone: el.querySelector('#nf-phone').value,
          model: el.querySelector('#nf-vehicle').value,
          date, time,
          staff: el.querySelector('#nf-staff').value,
          status: 'scheduled', result: null, notes: '',
          km: 0, duration: 30,
          ...(cid ? { customerId: cid } : {}),
          companyId: myEffectiveCompanyId(),
        }
        const newId = await createDoc('test_drives', rec)
        const back = await reviveIfLost(cid)
        showToast((pre?.result ? '🚙 ลงทดลองขับแล้ว — บันทึกผลต่อได้เลย' : '📅 นัดทดลองขับแล้ว') + (back ? ' ' + REVIVED_LINE : ''), 'success'); close()
        await loadData()
        // (v1.0.2055) มาจาก LAMI "วิภาทดลองขับแล้ว ชอบมาก" (ไม่ได้นัดไว้) → เปิดฟอร์มบันทึกผลของคันที่เพิ่งลงต่อทันที
        if (pre?.result) { const t = testdrives.find(x => x.id === newId) || { id: newId, ...rec }; openResultForm(t, { result: pre.result, status: 'done', note: pre.note || '' }) }
      } catch (e) { btn.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  await loadData()
  // ?new=1 (คำสั่งจากช่องค้นหารวม) = เปิดฟอร์มเพิ่มใหม่ทันที
  if (container.__routerGen === myGen && new URLSearchParams(window.location.search).get('new') === '1') {
    window.history.replaceState({}, '', window.location.pathname)
    let pre = null
    try { pre = JSON.parse(sessionStorage.getItem('lamom_td_prefill') || 'null'); sessionStorage.removeItem('lamom_td_prefill') } catch { pre = null }
    openNewForm(pre)
  }
  // (v1.0.1868) ?result=<id> (จากงานของฉันวันนี้) → เปิดฟอร์มบันทึกผลของคันนั้นทันที
  const qp = new URLSearchParams(window.location.search), resId = qp.get('result')
  // (v1.0.1882) &r=ผล &s=สถานะ &n=หมายเหตุ (จาก LAMI "ผลทดลองขับ วิภา สนใจมาก") → เลือกไว้ให้ในฟอร์ม
  if (container.__routerGen === myGen && resId) { window.history.replaceState({}, '', window.location.pathname); const t = testdrives.find(x => x.id === resId); if (t) openResultForm(t, { result: qp.get('r') || '', status: qp.get('s') || '', note: qp.get('n') || '' }) }
}

// รุ่นที่โชว์รูมขาย (Deepal) ขึ้นก่อน — เดิมเรียงตามฐานข้อมูลรถทั้งตลาด ค่าเริ่มต้นจึงเป็น Toyota Camry
function tdVehicleOptions() {
  const name = v => carOf(v, true)
  const list = getVehicles()
  const own = list.filter(v => v.brand === 'Deepal'), rest = list.filter(v => v.brand !== 'Deepal')
  const opts = l => l.map(v => `<option>${name(v)}</option>`).join('')
  return own.length ? `<optgroup label="รุ่นที่โชว์รูมขาย">${opts(own)}</optgroup><optgroup label="รุ่นอื่น">${opts(rest)}</optgroup>` : opts(rest)
}

function dr(icon, label, val) {
  return `<div style="font-size:0.83rem;display:flex;gap:6px"><span>${icon}</span><span style="color:var(--text-muted);min-width:70px">${label}</span><span>${escHtml(String(val ?? ''))}</span></div>`
}
