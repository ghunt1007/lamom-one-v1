import { deletedToast } from '../../utils/undoDelete.js'
import { needNum } from '../../utils/numInput.js'
import { programRates, bestProgramRate } from '../../utils/liveRates.js'
import { shortDateTh } from '../../utils/salesPrograms.js'
import { keepOpt } from '../../utils/keepOpt.js'
import { mineRows, sellerView } from '../../utils/sellerView.js'
import { syncFinBooking } from '../../utils/finBookingSync.js'
import { saveOrAsk, ASKED_TEXT } from '../../utils/askManager.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState, setState } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { getBanks } from '../../data/masterData.js'
import { listDocs, listLive, listAllDocs, createDoc, updateDocData, softDelete, seedDemoData, readDoc } from '../../core/db.js'
import { readFresh } from '../../utils/freshEdit.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { OCCUPATIONS, rankFinanceMatches } from '../../utils/financeMatch.js'
import { recommendFinance, isAiEnabled } from '../../utils/ai.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { renderKeepFocus } from '../../utils/keepFocus.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { notifyTeam } from '../../utils/teamNotify.js'
import { callLink } from '../../utils/callLink.js'
import { finNextBanks, finRetryPrefill, docsFor, docsProgress, finDocsCustomerText, finDocsMissingText, finDocsPending, matchBankOption, finApprovedText, finRejectedText, finWaitDays, finWaitingLong, FIN_WAIT_DAYS, finApprovedNoBooking, matchDocNames, idExpiryLine, idExpired } from '../../utils/finDocList.js'
import { copyText } from '../../utils/copyText.js'
import { openTrash } from '../../utils/trash.js'

const APP_STATUS = {
  draft:     { label: 'ฉบับร่าง', color: 'primary' },
  submitted: { label: 'ส่งแล้ว', color: 'primary' },
  pending:   { label: 'รออนุมัติ', color: 'warning' },
  approved:  { label: 'อนุมัติ', color: 'success' },
  rejected:  { label: 'ไม่อนุมัติ', color: 'danger' },
  cancelled: { label: 'ยกเลิก', color: 'danger' },
}

// (v1.0.2378) สถานะที่ไม่รู้จัก/ว่าง (บันทึกจากช่องทางอื่น) ไม่ทำให้หน้าพัง
function appStatus(s) {
  return APP_STATUS[s] || { label: s ? escHtml(String(s)) : 'ฉบับร่าง', color: 'secondary' }
}

// ดอกเบี้ยคงที่ (flat rate) — สูตรเดียวกับที่ใช้ทั่วทั้งระบบ (Bookings.js, LoanCalculator.js)
// เพื่อให้ยอดผ่อน/เดือนตรงกันไม่ว่าจะคำนวณจากหน้าไหน (เดิมหน้านี้ใช้สูตร reducing-balance
// ซึ่งให้ตัวเลขต่ำกว่าจริงเมื่อเทียบกับที่ไฟแนนซ์รถยนต์ในไทยคิดจริง)
function calcMonthly(amount, rate, months) {
  if (!amount || !months) return 0
  const years = months / 12
  const total = amount * (1 + (rate / 100) * years)
  return Math.round(total / months)
}

// (v1.0.461) หน้าใบจอง (Bookings.js) เขียน sessionStorage key นี้เป็น JSON
// {bookingId, customerId, custName, phone, vehicle, vehiclePrice, downPayment} แล้ว navigate('/finance/application')
// มา — หน้านี้จะอ่านค่า, ลบ key ทิ้งทันที, แล้วเปิดฟอร์ม "ยื่นไฟแนนซ์ใหม่" อัตโนมัติพร้อมข้อมูลจากใบจอง
// (แพทเทิร์นเดียวกับ lamom_quote_prefill ใน QuotationBuilder.js) — เดิมใบจองกับใบสมัครไฟแนนซ์จริงเป็นคนละ
// ระบบแยกกันสนิท ไม่มีรหัสเชื่อมกันเลย ต้องพิมพ์ชื่อลูกค้า/รุ่นรถซ้ำเอง
const PREFILL_KEY = 'lamom_finance_prefill'

export default async function FinanceApplicationPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let prefillData = null
  try {
    const raw = sessionStorage.getItem(PREFILL_KEY)
    if (raw) { sessionStorage.removeItem(PREFILL_KEY); prefillData = JSON.parse(raw) }
  } catch { prefillData = null }

  let apps = []
  let statusFilter = 'all'
  let search = ''
  let loading = true

  async function loadData() {
    loading = true
    try { apps = (await mineRows(listDocs('finance_applications', companyScopeFilters(), 'submittedDate', 'desc', 300), 'salesperson')).filter(a => !a.deleted) } catch (e) { apps = [] }
    try { __recalcOk() } catch {}
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  // (v1.0.2138) ผ่านแล้วยังไม่ทำใบจอง — ต้องรู้ใบจอง/ลูกค้า (โหลดเบื้องหลัง ชิปขึ้นเมื่อพร้อม)
  let seeApp = () => false
  sellerView().then(f => { seeApp = f })
  let okNoBook = new Set()
  let __recalcOk = () => {}
  Promise.all([listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc').catch(() => []), listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 2000).catch(() => [])]).then(([bks, custs]) => {
    if (container.__routerGen !== myGen) return
    const calc = () => { okNoBook = new Set(finApprovedNoBooking(apps, { bookings: bks, customers: custs, today: todayBangkok() }).map(x => x.a.id)) }
    calc(); __recalcOk = calc
    if (okNoBook.size) renderPage()
  })

  function getFiltered() {
    let list = apps
    if (statusFilter === 'okbook') { __recalcOk(); list = list.filter(a => okNoBook.has(a.id)) }
    else if (statusFilter === 'docs') list = finDocsPending(list).map(x => x.a)
    else if (statusFilter === 'wait') list = finWaitingLong(list, todayBangkok()).sort((x, y) => String(x.submittedDate || '').localeCompare(String(y.submittedDate || '')))
    else if (statusFilter !== 'all') list = list.filter(a => a.status === statusFilter)
    if (search) list = list.filter(a => (a.custName || '').includes(search) || (a.vehicle || '').includes(search))
    return list
  }

  function getSummary() {
    return {
      total: apps.length,
      pending: apps.filter(a => ['submitted','pending'].includes(a.status)).length,
      approved: apps.filter(a => a.status === 'approved').length,
      totalLoan: apps.filter(a => a.status === 'approved').reduce((a, x) => a + (x.loanAmount || 0), 0),
    }
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const s = getSummary()
    const filtered = getFiltered()

    renderKeepFocus(container, `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🏦 Finance Application</div>
            <div class="page-subtitle">ยื่นขอสินเชื่อและติดตามสถานะ</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-ghost btn-sm" id="fa-trash-btn" title="ดูรายการที่ลบไป และกดกู้คืน">♻️ รายการที่ลบ</button>
            <button class="btn btn-secondary" id="fa-export">📥 ส่งออก</button>
            <button class="btn btn-primary" id="new-app-btn">+ ยื่นไฟแนนซ์ใหม่</button>
          </div>
        </div>
        </section>

        <!-- KPI -->
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:20px">
          ${kpi('📋 ทั้งหมด', s.total, 'primary')}
          ${kpi('⏳ รอผล', s.pending, 'warning')}
          ${kpi('✅ อนุมัติแล้ว', s.approved, 'success')}
          ${kpi('💰 ยอดสินเชื่อรวม', formatCurrency(s.totalLoan), 'success')}
        </div>

        <!-- Filters -->
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px;align-items:center">
          <input class="input" id="fa-search" placeholder="🔍 ค้นหาลูกค้า..." value="${escHtml(search)}" style="width:200px">
          <div class="fa-chips" style="display:flex;gap:4px;margin-left:auto;flex-wrap:wrap;justify-content:flex-end;min-width:0">
            <button class="btn btn-sm ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
            ${Object.entries(APP_STATUS).map(([k,v]) => `<button class="btn btn-sm ${statusFilter===k?'btn-primary':'btn-secondary'} sf-btn" data-s="${k}">${v.label}</button>`).join('')}
            ${okNoBook.size ? `<button class="btn btn-sm ${statusFilter==='okbook'?'btn-primary':'btn-secondary'} sf-btn" data-s="okbook" title="ไฟแนนซ์อนุมัติแล้ว แต่ลูกค้ายังไม่มีใบจอง — โทรนัดเซ็นจอง">✅ ผ่านแล้วยังไม่จอง (${okNoBook.size})</button>` : ''}
            ${(() => { const n = finWaitingLong(apps, todayBangkok()).length; return n ? `<button class="btn btn-sm ${statusFilter==='wait'?'btn-primary':'btn-secondary'} sf-btn" data-s="wait" title="ส่งแล้วแต่ยังไม่มีผลเกิน ${FIN_WAIT_DAYS} วัน — โทรตามแบงก์">⏳ รอผลนาน (${n})</button>` : '' })()}
            ${(() => { const n = finDocsPending(apps).length; return n ? `<button class="btn btn-sm ${statusFilter==='docs'?'btn-primary':'btn-secondary'} sf-btn" data-s="docs" title="ใบที่ยังรอผลแต่เอกสารยังไม่ครบ">📄 เอกสารไม่ครบ (${n})</button>` : '' })()}
          </div>
        </div>

        <!-- Cards -->
        <div style="display:flex;flex-direction:column;gap:12px">
          ${filtered.map(a => renderAppCard(a)).join('')}
          ${!filtered.length ? (search || statusFilter !== 'all'
            ? `<div class="empty-state"><div class="empty-icon">🔍</div><div class="empty-title">ไม่พบรายการที่ตรงกับตัวกรอง</div><div class="empty-desc">ลองล้างคำค้นหรือเลือก "ทั้งหมด"</div></div>`
            : `<div class="empty-state"><div class="empty-icon">🏦</div><div class="empty-title">ยังไม่มีการยื่นไฟแนนซ์</div><div class="empty-desc">ยื่นให้ลูกค้าแล้วติดตามผลอนุมัติจากแต่ละธนาคารได้ที่นี่</div><button class="btn btn-primary" id="new-app-empty" style="margin-top:12px">+ ยื่นไฟแนนซ์ใหม่</button></div>`) : ''}
        </div>
      </div>
    `)

    document.getElementById('fa-search')?.addEventListener('input', e => { search = e.target.value; renderPage() })
    document.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    document.getElementById('new-app-btn')?.addEventListener('click', () => openAppForm())
    document.getElementById('new-app-empty')?.addEventListener('click', () => openAppForm()) // (v1.0.2341)
    if (prefillData) { openAppForm(prefillData); prefillData = null }
    document.getElementById('fa-trash-btn')?.addEventListener('click', () => openTrash('finance_applications', { canSee: a => seeApp(a.salesperson, a), onDone: () => loadData() }))
    document.getElementById('fa-export')?.addEventListener('click', () => exportToExcel(filtered.map(a => ({ ลูกค้า:a.custName, รถ:a.vehicle, วงเงิน:a.loanAmount, งวด:a.tenure, ธนาคาร:a.bank, ผ่อน:a.monthlyPayment, สถานะ:(APP_STATUS[a.status]?.label || a.status || "") })), 'FinanceApps'))
    document.querySelectorAll('.app-card').forEach(card => {
      card.addEventListener('click', () => { const a = apps.find(x => x.id === card.dataset.id); if (a) openAppDetail(a) })
    })
    document.querySelectorAll('.app-status-btn').forEach(btn => {
      btn.addEventListener('click', async e => {
        e.stopPropagation()
        const a = apps.find(x => x.id === btn.dataset.id)
        if (!a) return
        const newStatus = btn.dataset.s
        const patch = { status: newStatus }
        // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
        // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
        if (newStatus === 'approved') patch.approvedDate = todayBangkok()
        if (newStatus === 'submitted' && a.status === 'draft') patch.submittedDate = todayBangkok() // (v1.0.2961) นับวันรอผลจากวันที่ส่งจริง ไม่ใช่วันที่ร่าง
        // (v1.0.2753) เซลส์กดอนุมัติ/ไม่ผ่าน → ส่งผู้จัดการยืนยัน (เดิมบันทึกไม่ผ่านแล้วเงียบ)
        btn.disabled = true
        try {
          const how = await saveOrAsk('finance_applications', a.id, patch, { label: `ผลไฟแนนซ์ ${a.custName || '-'}${a.bank ? ` (${a.bank})` : ''} → ${APP_STATUS[newStatus]?.label || newStatus}`, before: { status: a.status || '' } })
          if (how === 'asked') { showToast(ASKED_TEXT, 'success'); return }
        } catch { btn.disabled = false; showToast('บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง', 'error'); return }
        try {
          // (v1.0.1006) ถึงเซลส์ที่ยื่นเรื่องนี้จริง
          await notifyTeam({ type: 'finance', title: newStatus === 'approved' ? 'ไฟแนนซ์อนุมัติแล้ว' : 'ไฟแนนซ์ไม่อนุมัติ', body: `${a.custName} — ${a.vehicle} (${a.bank})`, link: '/finance/application', uids: [a.createdByUid], names: [a.salesperson] })
        } catch { /* แจ้งเตือนพลาดได้ ไม่กระทบสถานะที่บันทึกไปแล้ว */ }
        showToast('✅ อัพเดตสถานะแล้ว', 'success')
        await loadData()
      })
    })
    // (v1.0.2663) เอกสารลูกค้า/ผลพิจารณาของใบนี้ → หน้าโยนเอกสารให้ AI ผูกลูกค้าคนนี้ไว้แล้ว
    document.querySelectorAll('.app-doc-btn').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation()
      const a = apps.find(x => x.id === btn.dataset.id)
      if (!a) return
      import('../../core/router.js').then(m => m.navigate(a.customerId ? `/ai/doc-reader?customer=${encodeURIComponent(a.customerId)}` : `/ai/doc-reader?phone=${encodeURIComponent(String(a.phone || '').replace(/\D/g, ''))}`))
    }))
    document.querySelectorAll('.app-del-btn').forEach(btn => {
      btn.addEventListener('click', async e => {
        e.stopPropagation()
        const a = apps.find(x => x.id === btn.dataset.id)
        if (!a) return
        const ok = await confirmDialog({ title: '🗑️ ลบรายการยื่นไฟแนนซ์', message: `ยืนยันลบรายการของ "${escHtml(a.custName)}" — ${escHtml(a.vehicle)}? (กู้คืนได้ที่ ♻️ รายการที่ลบ)`, confirmText: 'ลบ', danger: true })
        if (!ok) return
        try {
          await softDelete('finance_applications', a.id)
          deletedToast('finance_applications', a.id, loadData, '🗑️ ลบรายการแล้ว')
          await loadData()
        } catch (e) { showToast('ลบไม่สำเร็จ', 'error') }
      })
    })
  }

  function renderAppCard(a) {
    const st = appStatus(a.status)
    return `<div class="app-card" data-id="${a.id}" style="
      padding:16px;background:var(--surface);border:1px solid var(--border);
      border-radius:var(--radius-md);cursor:pointer;
    ">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:10px">
        <div>
          <div style="font-weight:700;font-size:0.9rem">${escHtml(a.custName)}</div>
          <div style="font-size:0.78rem;color:var(--text-muted)">${callLink(a.phone, a.custName || '', { icon: '', cid: a.customerId || '' })}</div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px"><span class="badge badge-${st.color}">${st.label}</span>${(() => { const w = finWaitDays(a, todayBangkok()); return w != null && w >= FIN_WAIT_DAYS ? `<span style="font-size:0.7rem;font-weight:700;color:var(--warning)">⏳ รอผล ${w} วัน</span>` : '' })()}</div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:10px">
        ${metric('🚗 รถ', escHtml(a.vehicle))}
        ${metric('💰 วงเงิน', formatCurrency(a.loanAmount))}
        ${metric('🏦 ธนาคาร', escHtml(a.bank))}
        ${metric('📅 ผ่อน', a.tenure ? formatCurrency(a.monthlyPayment) + ' x ' + escHtml(String(a.tenure)) + ' งวด' : '-')}
      </div>
      <!-- Documents checklist mini -->
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
        ${(() => { const pg = docsProgress(a.documents, a.occupation); return `<span style="font-size:0.7rem;font-weight:700;color:${pg.missing.length ? 'var(--warning)' : 'var(--success)'}">📄 ${pg.have.length}/${pg.need.length}</span>` })()}
        ${docsFor(a.occupation).map(doc => `<span style="font-size:0.7rem;padding:2px 6px;border-radius:99px;background:${(a.documents||[]).includes(doc)?'var(--success-dim)':'var(--surface-3)'};color:${(a.documents||[]).includes(doc)?'var(--success)':'var(--text-muted)'}">${(a.documents||[]).includes(doc)?'✅':''} ${doc}</span>`).join('')}
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;padding-top:10px;border-top:1px solid var(--border)" onclick="event.stopPropagation()">
        ${['submitted','pending'].includes(a.status) ? `
          <button class="btn btn-xs btn-success app-status-btn" data-id="${a.id}" data-s="approved">✅ อนุมัติ</button>
          <button class="btn btn-xs btn-danger app-status-btn" data-id="${a.id}" data-s="rejected">❌ ไม่อนุมัติ</button>
        ` : ''}
        ${a.status === 'draft' ? `<button class="btn btn-xs btn-primary app-status-btn" data-id="${a.id}" data-s="submitted">📤 ส่งธนาคาร</button>` : ''}
        ${['draft', 'submitted', 'pending'].includes(a.status) && (a.customerId || String(a.phone || '').replace(/\D/g, '').length >= 9) ? `<button class="btn btn-xs btn-secondary app-doc-btn" data-id="${a.id}" title="ถ่ายรูป/โยนเอกสารลูกค้าหรือใบแจ้งผลจากธนาคาร AI อ่านแล้วติ๊กเอกสาร/อัปเดตผลให้">📎 ให้ AI อ่านเอกสาร</button>` : ''}
        <button class="btn btn-xs btn-secondary app-del-btn" data-id="${a.id}" style="margin-left:auto">🗑️ ลบ</button>
      </div>
    </div>`
  }

  function metric(label, value) {
    return `<div><div style="font-size:0.7rem;color:var(--text-muted)">${label}</div><div style="font-size:0.82rem;font-weight:600">${value}</div></div>`
  }

  function openAppForm(prefill = null) {
    const { el, close } = openModal({
      title: '🏦 ยื่นไฟแนนซ์ใหม่', size: 'md',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        ${prefill?.bookingId ? `<div style="font-size:0.76rem;color:var(--primary);background:var(--primary-dim);padding:6px 10px;border-radius:8px">🔗 เชื่อมกับใบจอง: ${escHtml(prefill.custName||'')} — ${escHtml(prefill.vehicle||'')}</div>` : ''}
        <div class="grid-2">
          <div class="input-group"><label class="input-label">ลูกค้า *</label><input class="input" id="fa-cust" placeholder="ชื่อ-นามสกุล" value="${escHtml(prefill?.custName||'')}"></div>
          <div class="input-group"><label class="input-label">เบอร์โทร</label><input class="input" id="fa-phone" placeholder="08x-xxx-xxxx" value="${escHtml(prefill?.phone||'')}"></div>
        </div>
        <div class="input-group"><label class="input-label">อาชีพลูกค้า (ใช้บอกเอกสารที่ต้องเตรียม)</label>
          <select class="input" id="fa-occ"><option value="">— ไม่ระบุ —</option>${keepOpt(prefill?.occupation, OCCUPATIONS)}${OCCUPATIONS.map(o => `<option ${prefill?.occupation === o ? 'selected' : ''}>${escHtml(o)}</option>`).join('')}</select>
          <div id="fa-occ-docs" style="font-size:0.74rem;color:var(--text-muted);margin-top:4px"></div>
        </div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">รุ่นรถ *</label><input class="input" id="fa-vehicle" placeholder="เช่น DEEPAL S07" value="${escHtml(prefill?.vehicle||'')}"></div>
          <div class="input-group"><label class="input-label">ราคารถ (฿)</label><input class="input" type="number" id="fa-price" placeholder="0" value="${__escA(prefill?.vehiclePrice||'')}"></div>
        </div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">เงินดาวน์ (฿)</label><input class="input" type="number" id="fa-down" placeholder="0" value="${__escA(prefill?.downPayment||'')}" oninput="document.getElementById('fa-loan-calc').textContent='วงเงิน: ฿'+(+document.getElementById('fa-price').value - +this.value).toLocaleString()"></div>
          <div class="input-group"><label class="input-label">จำนวนงวด (เดือน)</label>
            <select class="input" id="fa-tenure">
              ${[24,36,48,60,72,84].map(t => `<option value="${__escA(t)}" ${t===60?'selected':''}>${t} เดือน</option>`).join('')}
            </select>
          </div>
        </div>
        <div id="fa-loan-calc" style="font-size:0.82rem;color:var(--primary)"></div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">ธนาคาร</label>
            <select class="input" id="fa-bank">
              ${getBanks().map(b => `<option>${b}</option>`).join('')}
            </select>
          </div>
          <div class="input-group"><label class="input-label">ดอกเบี้ย (%/ปี)</label><input class="input" type="number" id="fa-rate" placeholder="ดูจากใบเสนอของแบงก์" step="0.01"></div>
        </div>
        <div id="fa-rate-note" style="font-size:0.74rem;color:var(--success);margin-top:-6px"></div>
        <div id="fa-bank-rate" style="font-size:0.74rem;color:var(--text-muted);margin-top:-6px"></div>
        <button type="button" class="btn btn-secondary btn-sm" id="fa-recommend-btn" style="align-self:flex-start">🤖 แนะนำธนาคารที่เหมาะกับเคสนี้</button>
        <div class="input-group"><label class="input-label">หมายเหตุ</label><input class="input" id="fa-note" placeholder="หมายเหตุ (ถ้ามี)" value="${escHtml(prefill?.note||'')}"></div>
      </div>`,
      footer: `<button class="btn btn-secondary" id="fa-c">ยกเลิก</button><button class="btn btn-primary" id="fa-s">📤 ส่งขอสินเชื่อ</button>`
    })
    el.querySelector('#fa-recommend-btn').addEventListener('click', () => {
      const custName = el.querySelector('#fa-cust').value.trim()
      const price = +el.querySelector('#fa-price').value || 0
      const down = +el.querySelector('#fa-down').value || 0
      openFinanceRecommend(custName, price ? Math.round((down / price) * 100) : 0)
    })
    // (v1.0.2100) มาจาก LAMI "ยื่นไฟแนนซ์ วิภา กสิกร ดาวน์ 20% 60 งวด" → ตั้งงวด/ธนาคาร/ดาวน์ % ให้
    if (prefill?.tenure) { const ts = el.querySelector('#fa-tenure'); const v = String(prefill.tenure); if (![...ts.options].some(o => o.value === v)) ts.insertAdjacentHTML('beforeend', `<option value="${__escA(v)}">${escHtml(v)} เดือน</option>`); ts.value = v }
    if (prefill?.bank) { const bs = el.querySelector('#fa-bank'); const hit = matchBankOption(prefill.bank, [...bs.options].map(o => o.value)); if (hit) bs.value = hit; else { bs.insertAdjacentHTML('beforeend', `<option>${escHtml(prefill.bank)}</option>`); bs.value = prefill.bank } }
    if (prefill?.downPct != null) {
      const pr = el.querySelector('#fa-price'), dn = el.querySelector('#fa-down')
      const syncDown = () => { const p = +pr.value || 0; if (p) { dn.value = Math.round(p * prefill.downPct / 100); dn.dispatchEvent(new Event('input')) } }
      pr.addEventListener('input', syncDown); if (!dn.value) syncDown()
    }
    if (prefill?.vehiclePrice && prefill?.downPayment) el.querySelector('#fa-down').dispatchEvent(new Event('input'))
    // (v1.0.2132) อัตราผ่านของธนาคารที่เลือก จากใบยื่นในแอป 180 วัน (≥2 ใบที่รู้ผล)
    const bankSel = el.querySelector('#fa-bank'), bankRate = el.querySelector('#fa-bank-rate')
    const showBankRate = () => {
      const from = new Date(Date.now() - 180 * 864e5 + 7 * 3600e3).toISOString().slice(0, 10)
      const done = apps.filter(a => a && !a.deleted && ['approved', 'rejected'].includes(a.status) && String(a.approvedDate || a.rejectedDate || a.submittedDate || '').slice(0, 10) >= from && matchBankOption(a.bank || '', [bankSel.value]))
      const ok = done.filter(a => a.status === 'approved').length
      bankRate.textContent = done.length >= 2 ? `📊 ${bankSel.value}: ผ่าน ${Math.round(ok / done.length * 100)}% (${ok}/${done.length} ใบใน 180 วัน)` : ''
    }
    bankSel.addEventListener('change', showBankRate); showBankRate()
    // (v1.0.2940) ดอกเบี้ยเติมให้ตามธนาคาร/รุ่น/ดาวน์/งวด จากแคมเปญที่ใช้อยู่ (รวมตารางที่โยนให้ AI อ่าน) หรือเรทที่ตั้งเอง · พิมพ์เอง = ไม่แตะ
    Promise.all([listLive('finance_banks', [], 'name', 'asc', 50).catch(() => []), listLive('sales_programs', [], 'dateFrom', 'desc', 1000).catch(() => [])]).then(([own, programs]) => {
      const q = s => el.querySelector(s), rateEl = q('#fa-rate'), note = q('#fa-rate-note'); let typed = false
      if (!rateEl?.isConnected) return
      const fill = () => {
        if (typed) return
        const price = +q('#fa-price').value || 0, down = price ? (+q('#fa-down').value || 0) / price * 100 : 0, term = +q('#fa-tenure').value
        const same = r => !!matchBankOption(r.name || '', [bankSel.value])
        const p = bestProgramRate(programRates(programs, { car: q('#fa-vehicle').value, today: todayBangkok() }).filter(same), term, down)
        const o = own.filter(same).map(b => Number(b.rates?.[term])).filter(n => n > 0).sort((a, b) => a - b)[0]
        const best = p && (o == null || p.rate <= o) ? p.rate : o
        rateEl.value = best ?? ''
        note.textContent = best == null ? '' : best === p?.rate ? `🎁 ดอกเบี้ยแคมเปญ ${p.name}${p.down ? ` · ดาวน์ ${p.down}% ขึ้นไป` : ''}${p.until ? ` · ถึง ${shortDateTh(p.until)}` : ''}` : '🏦 ตามเรทที่ตั้งไว้'
      }
      rateEl.addEventListener('input', () => { typed = true; note.textContent = '' })
      for (const id of ['#fa-price', '#fa-down', '#fa-tenure', '#fa-vehicle', '#fa-bank']) q(id)?.addEventListener('change', fill)
      fill()
    })
    // (v1.0.2076) เลือกอาชีพ → โชว์เอกสารที่ต้องใช้ทันที
    const occSel = el.querySelector('#fa-occ'), occDocs = el.querySelector('#fa-occ-docs')
    // (v1.0.2685) ลูกค้าที่ส่งเอกสารให้ AI อ่านเข้าแฟ้มแล้ว → ติ๊กให้ตอนเปิดใบ (ไม่ต้องขอซ้ำ)
    let aiDocTexts = [], idDead = false
    const aiHave = () => (Array.isArray(prefill?.documents) ? prefill.documents : aiDocTexts.length ? matchDocNames(aiDocTexts.join(' '), docsFor(occSel.value)) : []).filter(d => !(idDead && /บัตรประชาชน/.test(d)))
    const showOccDocs = () => { const have = aiHave(); occDocs.textContent = '📄 ' + docsFor(occSel.value).map(d => have.includes(d) ? `✅ ${d}` : d).join(' · ') + (have.length && !Array.isArray(prefill?.documents) ? ' (✅ = ลูกค้าส่งให้ AI อ่านแล้ว)' : '') }
    occSel.addEventListener('change', showOccDocs); showOccDocs()
    if (prefill?.customerId && !Array.isArray(prefill?.documents)) listDocs('ai_documents', companyScopeFilters(), 'createdAt', 'desc', 300).then(list => {
      aiDocTexts = (list || []).filter(d => d && !d.deleted && d.category === 'customer_doc' && d.status === 'saved' && d.savedTo?.customerId === prefill.customerId && !d.savedTo?.other).map(d => `${d.title || ''} ${d.summary || ''}`)
      showOccDocs()
    }).catch(() => {})
    // (v1.0.2077) มาจากใบจองที่ผูกลูกค้าไว้ → ใช้อาชีพที่บันทึกในข้อมูลลูกค้า
    if (prefill?.customerId) readDoc('customers', prefill.customerId).then(c => {
      if (!prefill.occupation && c?.occupation && !occSel.value && OCCUPATIONS.includes(c.occupation)) { occSel.value = c.occupation; showOccDocs() }
      // (v1.0.2716) บัตรประชาชนหมดอายุ/ใกล้หมด (AI อ่านจากบัตรที่โยนเข้าแฟ้ม) → เตือนก่อนยื่น
      const line = idExpiryLine(c || {}, todayBangkok())
      if (line && occDocs.isConnected) { idDead = idExpired(c, todayBangkok()); showOccDocs(); occDocs.insertAdjacentHTML('afterend', `<div class="fa-idexp" style="margin-top:6px;padding:8px 10px;border-radius:8px;background:var(--warning-dim, #fff7ed);color:var(--text);font-size:0.82rem;overflow-wrap:anywhere">${escHtml(line)}</div>`) }
    }).catch(() => {})
    el.querySelector('#fa-c').addEventListener('click', close)
    el.querySelector('#fa-s').addEventListener('click', async (e) => {
      const custName = el.querySelector('#fa-cust').value.trim()
      const vehicle = el.querySelector('#fa-vehicle').value.trim()
      if (!custName || !vehicle) return showToast('❗ กรุณากรอกข้อมูลให้ครบ', 'warning')
      const price = +el.querySelector('#fa-price').value || 0
      const down = +el.querySelector('#fa-down').value || 0
      const loanAmount = price - down
      const tenure = +el.querySelector('#fa-tenure').value
      const rate = needNum('#fa-rate', 'ดอกเบี้ยต่อปี', { max: 50, root: el }); if (rate === null) return
      const monthly = calcMonthly(loanAmount, rate, tenure)
      // เดิมปุ่มนี้ไม่ disable ระหว่างรอบันทึกและไม่มี try/catch เลย กดซ้ำเร็วๆจะส่งคำขอสินเชื่อซ้ำ 2 ใบให้ธนาคาร
      const btn = e.currentTarget
      btn.disabled = true
      try {
        // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
        // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
        const newId = await createDoc('finance_applications', { custName, phone: el.querySelector('#fa-phone').value, vehicle, vehiclePrice:price, downPayment:down, loanAmount, tenure, bank: el.querySelector('#fa-bank').value, monthlyPayment:monthly, rate, occupation: el.querySelector('#fa-occ').value || null, status:'submitted', submittedDate:todayBangkok(), approvedDate:null, note: el.querySelector('#fa-note').value, documents: aiHave(), bookingId: prefill?.bookingId || null, customerId: prefill?.customerId || null, companyId: myEffectiveCompanyId() })
        syncFinBooking(newId, 'submitted') // (v1.0.2794) ใบจองขึ้น "รอผล" + วันส่งเคสให้เอง
        showToast('📤 ส่งขอสินเชื่อแล้ว', 'success'); close(); await loadData()
      } catch { btn.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function openAppDetail(a) {
    const st = appStatus(a.status)
    openModal({
      title: '🏦 ' + escHtml(a.custName) + ' — ' + escHtml(a.bank), size: 'md',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div><span class="badge badge-${st.color}">${st.label}</span></div>
        <div style="background:var(--primary-dim);padding:14px;border-radius:var(--radius-md);text-align:center">
          <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:4px">ค่างวดต่อเดือน</div>
          <div style="font-size:2rem;font-weight:900;color:var(--primary)">${formatCurrency(a.monthlyPayment)}</div>
          <div style="font-size:0.78rem;color:var(--text-muted)">${a.tenure} งวด · ดอกเบี้ย ${a.rate}%/ปี</div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:0.83rem">
          <div><div style="color:var(--text-muted);font-size:0.72rem">ราคารถ</div><div>${formatCurrency(a.vehiclePrice)}</div></div>
          <div><div style="color:var(--text-muted);font-size:0.72rem">เงินดาวน์</div><div>${formatCurrency(a.downPayment)}</div></div>
          <div><div style="color:var(--text-muted);font-size:0.72rem">วงเงินกู้</div><div style="font-weight:700;color:var(--primary)">${formatCurrency(a.loanAmount)}</div></div>
          <div><div style="color:var(--text-muted);font-size:0.72rem">ธนาคาร</div><div>${escHtml(a.bank || '-')}</div></div>
          <div><div style="color:var(--text-muted);font-size:0.72rem">ยื่นวันที่</div><div>${formatDate(a.submittedDate)}</div></div>
          ${a.approvedDate ? `<div><div style="color:var(--text-muted);font-size:0.72rem">อนุมัติวันที่</div><div style="color:var(--success)">${formatDate(a.approvedDate)}</div></div>` : ''}
        </div>
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
            <div style="font-size:0.8rem;font-weight:600">เอกสารที่มี (${docsProgress(a.documents, a.occupation).have.length}/${docsFor(a.occupation).length})</div>
            <select class="input" id="fa-d-occ" style="max-width:220px;padding:4px 8px;font-size:0.78rem"><option value="">อาชีพ: ไม่ระบุ</option>${keepOpt(a.occupation, OCCUPATIONS)}${OCCUPATIONS.map(o => `<option ${a.occupation === o ? 'selected' : ''}>${escHtml(o)}</option>`).join('')}</select>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            ${docsFor(a.occupation).map(doc => `<span style="font-size:0.75rem;padding:4px 10px;border-radius:99px;border:1px solid var(--border);background:${(a.documents||[]).includes(doc)?'var(--success-dim)':'transparent'};color:${(a.documents||[]).includes(doc)?'var(--success)':'var(--text-muted)'};cursor:pointer" class="doc-toggle" data-doc="${doc}">${(a.documents||[]).includes(doc)?'✅ ':''} ${doc}</span>`).join('')}
          </div>
        </div>
        ${a.note ? `<div style="background:var(--surface-2);padding:10px;border-radius:var(--radius-sm);font-size:0.82rem">📝 ${escHtml(a.note)}</div>` : ''}
        ${a.status === 'approved' ? '<button type="button" class="btn btn-success btn-sm" id="fa-result-msg" style="white-space:normal;height:auto;line-height:1.35">🎉 คัดลอกข้อความแจ้งลูกค้าว่าอนุมัติแล้ว</button>' : a.status === 'rejected' ? '<button type="button" class="btn btn-secondary btn-sm" id="fa-result-msg" style="white-space:normal;height:auto;line-height:1.35">💬 คัดลอกข้อความแจ้งลูกค้า (ไม่ผ่าน + ทางเลือก)</button>' : ''}
        ${a.status === 'rejected' ? '<button type="button" class="btn btn-primary btn-sm" id="fa-retry" style="white-space:normal;height:auto;line-height:1.35">🔁 ยื่นธนาคารอื่น (ใช้ข้อมูล+เอกสารเดิม)</button>' : ''}
        ${['approved', 'rejected'].includes(a.status) ? '' : '<button type="button" class="btn btn-secondary btn-sm" id="fa-docs-msg" style="white-space:normal;height:auto;line-height:1.35">📋 คัดลอกข้อความขอเอกสารส่งลูกค้า</button>'}
        <button type="button" class="btn btn-secondary btn-sm" id="fa-recommend-btn2" style="white-space:normal;height:auto;line-height:1.35">🤖 แนะนำธนาคารที่เหมาะกับเคสนี้</button>
      </div>`,
      footer: ''
    })
    // (v1.0.2076) ข้อความขอเอกสาร (เฉพาะที่ยังขาด ถ้าติ๊กไว้บ้างแล้ว)
    document.getElementById('fa-docs-msg')?.addEventListener('click', () => {
      const pg = docsProgress(a.documents, a.occupation)
      let msg = finDocsCustomerText(a.occupation, a.custName)
      if (pg.have.length && pg.missing.length) msg = finDocsMissingText(pg.missing, a.custName)
      copyText(msg, '📋 คัดลอกแล้ว — วางใน LINE ส่งลูกค้าได้เลย')
    })
    // (v1.0.2125) ไม่ผ่าน → เปิดฟอร์มใบใหม่ด้วยข้อมูลเดิม เลือกธนาคารอื่นให้ก่อน (เอกสารที่ได้แล้วติดไปด้วย)
    document.getElementById('fa-retry')?.addEventListener('click', () => {
      const other = finNextBanks(a.bank || '', getBanks(), apps, a)[0]?.n || ''
      document.querySelector('.modal-overlay')?.remove()
      openAppForm(finRetryPrefill(a, other))
    })
    // (v1.0.2104) แจ้งผลไฟแนนซ์ลูกค้า
    document.getElementById('fa-result-msg')?.addEventListener('click', () => copyText(a.status === 'approved' ? finApprovedText(a) : finRejectedText(a), '📋 คัดลอกแล้ว — วางใน LINE ส่งลูกค้าได้เลย'))
    document.getElementById('fa-d-occ')?.addEventListener('change', async (e) => {
      a.occupation = e.target.value || null
      try { await updateDocData('finance_applications', a.id, { occupation: a.occupation }) } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
      document.querySelector('.modal-overlay')?.remove(); openAppDetail(a)
    })
    document.getElementById('fa-recommend-btn2')?.addEventListener('click', () => {
      openFinanceRecommend(a.custName, a.vehiclePrice ? Math.round((a.downPayment / a.vehiclePrice) * 100) : 0)
    })
    let tickChain = Promise.resolve()
    document.querySelectorAll('.doc-toggle').forEach(tog => {
      tog.addEventListener('click', async () => {
        const doc = tog.dataset.doc
        const on = !(a.documents || []).includes(doc)
        // (v1.0.2766) LINE/เพื่อนร่วมทีมอาจติ๊กรายการอื่นไว้แล้ว → ติ๊กบนรายการล่าสุด และติ๊กรัวๆ บันทึกทีละอัน
        const save = async () => {
          const live = await readFresh(() => readDoc('finance_applications', a.id))
          const documents = (live?.documents || a.documents || []).filter(d => d !== doc)
          if (on) documents.push(doc)
          await updateDocData('finance_applications', a.id, { documents })
          a.documents = documents
        }
        tickChain = tickChain.catch(() => {}).then(save)
        await tickChain
        document.querySelector('.modal-overlay')?.remove(); openAppDetail(a)
      })
    })
  }

  // แนะนำธนาคารที่เหมาะกับเคสนี้ — จับคู่ชื่อกับ customers ถ้าเจอ pre-fill อาชีพ/รายได้ให้ ไม่เจอก็กรอกเองได้
  // คำนวณคะแนนทันทีแบบ rule-based (rankFinanceMatches ไม่ต้องเรียก AI) ส่วนความเห็น AI เพิ่มเติมกดแยกทีหลัง
  async function openFinanceRecommend(prefillName = '', prefillDownPct = 0) {
    let matchedCustomer = null
    try {
      const customers = await mineRows(listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 500), 'assignedTo')
      if (prefillName) {
        matchedCustomer = customers.find(c => `${c.firstName || ''} ${c.lastName || ''}`.trim() === prefillName) || null
      }
    } catch { /* หาไม่เจอก็กรอกเองได้ ไม่ critical */ }

    const { el, close } = openModal({
      title: '🤖 แนะนำธนาคาร' + (prefillName ? ' — ' + escHtml(prefillName) : ''),
      size: 'md',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        ${matchedCustomer ? `<div style="font-size:0.76rem;color:var(--success)">🔗 พบข้อมูลลูกค้า "${escHtml(prefillName)}" ในระบบ — ดึงอาชีพ/รายได้มาให้แล้ว (แก้ไขได้)</div>` : `<div style="font-size:0.76rem;color:var(--text-muted)">ไม่พบข้อมูลลูกค้านี้ในระบบ — กรอกอาชีพ/รายได้เองเพื่อคำนวณ</div>`}
        <div class="grid-2">
          <div class="input-group"><label class="input-label">อาชีพ</label><select class="input" id="fr-occ"><option value="">-</option>${keepOpt(matchedCustomer?.occupation, OCCUPATIONS)}${OCCUPATIONS.map(o => `<option value="${__escA(o)}" ${matchedCustomer?.occupation === o ? 'selected' : ''}>${o}</option>`).join('')}</select></div>
          <div class="input-group"><label class="input-label">รายได้ต่อเดือน (บาท)</label><input class="input" type="number" id="fr-income" value="${__escA(matchedCustomer?.monthlyIncome || '')}"></div>
        </div>
        <div class="input-group"><label class="input-label">เงินดาวน์ที่ตั้งใจจะลง (%)</label><input class="input" type="number" id="fr-down" value="${__escA(prefillDownPct || '')}"></div>
        <label style="display:flex;align-items:center;gap:8px;font-size:0.82rem;cursor:pointer"><input type="checkbox" id="fr-blacklist"> มีประวัติค้างชำระ/ติด Blacklist</label>
        <button type="button" class="btn btn-primary btn-sm" id="fr-calc-btn" style="align-self:flex-start">📊 คำนวณคะแนนความเหมาะสม</button>
        <div id="fr-results"></div>
      </div>`,
      footer: `<button class="btn btn-secondary" id="fr-close">ปิด</button>`
    })
    el.querySelector('#fr-close').addEventListener('click', close)

    el.querySelector('#fr-calc-btn').addEventListener('click', async () => {
      const profile = {
        occupation: el.querySelector('#fr-occ').value,
        monthlyIncome: Number(el.querySelector('#fr-income').value) || 0,
        downPct: Number(el.querySelector('#fr-down').value) || 0,
        hasBlacklistHistory: el.querySelector('#fr-blacklist').checked,
      }
      const results = el.querySelector('#fr-results')
      results.innerHTML = '<div style="text-align:center;padding:12px"><span class="spinner spinner-sm"></span></div>'
      let banks = []
      try { banks = (await listDocs('bank_partner_info', [], 'bankName', 'asc', 200)).filter(b => !b.deleted) } catch { banks = [] }
      if (!banks.length) {
        results.innerHTML = `<div style="font-size:0.8rem;color:var(--text-muted);text-align:center;padding:12px">ยังไม่มีข้อมูลธนาคารในระบบ — ไปตั้งค่าที่หน้า "Bank Finance Partners" ก่อน</div>`
        return
      }
      // (v1.0.3308) อัตราผ่านใช้ผลจริงของร้านถ้ามีมากพอ
      try { const { bankFacts, withRealRate } = await import('../../utils/bankFacts.js'), f = companyScopeFilters(); const [bookings, sent] = await Promise.all([listDocs('bookings', f, 'createdAt', 'desc', 3000), listDocs('finance_applications', f, 'submittedDate', 'desc', 3000)]); banks = withRealRate(banks, bankFacts({ bookings, apps: sent, names: banks.map(b => b.bankName), today: todayBangkok() })) } catch { /* ใช้ค่าที่ตั้งไว้ */ }
      const ranked = rankFinanceMatches(profile, banks).slice(0, 5)
      results.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:4px">
          ${ranked.map((b, i) => `<div class="card" style="padding:10px 12px;--tone:var(--${b.score >= 70 ? 'success' : b.score >= 40 ? 'warning' : 'danger'})">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <div style="font-weight:700;font-size:0.85rem">${i === 0 ? '👑 ' : ''}${escHtml(b.bankName)}</div>
              <span class="badge badge-${b.score >= 70 ? 'success' : b.score >= 40 ? 'warning' : 'danger'}">${b.score} คะแนน</span>
            </div>
            ${(b.reasons || []).length ? `<div style="font-size:0.72rem;color:var(--text-muted);margin-top:4px">${b.reasons.map(r => '• ' + escHtml(r)).join('<br>')}</div>` : ''}
          </div>`).join('')}
        </div>
        ${isAiEnabled() ? `<button type="button" class="btn btn-secondary btn-sm" id="fr-ai-btn" style="margin-top:10px">🤖 ขอความเห็น AI เพิ่มเติม</button><div id="fr-ai-result" style="margin-top:8px"></div>` : ''}
      `
      results.querySelector('#fr-ai-btn')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget
        btn.disabled = true; btn.innerHTML = '<span class="spinner spinner-sm"></span>'
        try {
          const reply = await recommendFinance(profile, ranked)
          results.querySelector('#fr-ai-result').innerHTML = reply
            ? `<div style="font-size:0.8rem;color:var(--text-2);background:var(--primary-dim);padding:10px 12px;border-radius:8px">🤖 ${escHtml(reply)}</div>`
            : `<div style="font-size:0.78rem;color:var(--danger)">AI วิเคราะห์ไม่สำเร็จ</div>`
        } catch { results.querySelector('#fr-ai-result').innerHTML = `<div style="font-size:0.78rem;color:var(--danger)">AI วิเคราะห์ไม่สำเร็จ</div>` }
        btn.remove()
      })
    })
  }

  await loadData()
}

