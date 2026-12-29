import { openModal } from '../../utils/modal.js'
import { claimBook, claimWarn } from '../../utils/claimBook.js'
import { isManagerRole } from '../../utils/managerRole.js'
import { seedDemoData, getSalesData, updateDocData, listLive } from '../../core/db.js'
import { escHtml } from '../../utils/escape.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { financeQueue } from '../../utils/financeQueue.js'
import { navigate } from '../../core/router.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { mountCommOwed } from '../../utils/commOwedUi.js'
import { finPayWaiting, payoutSpeed, payoutLate, waitText, WAIT_WHY } from '../../utils/finPayDoc.js'
import { showToast, getState } from '../../core/store.js'

const QUICK_LINKS = [
  { icon:'↩️', label:'ยืนยันยอดโอน & คืนเงินจอง', sub:'งานจากเซลส์', path:'/finance/refund', color:'danger' },
  { icon:'📋', label:'ติดตามไฟแนนซ์', sub:'ยื่นที่ไหน ผลเป็นยังไง', path:'/finance/tracker', color:'accent' },
  { icon:'📊', label:'กำไรต่อคัน', sub:'ขายแต่ละคันเหลือเท่าไหร่', path:'/finance/margin', color:'success' },
  { icon:'🏆', label:'ค่าคอมเซลส์', sub:'ของทุกคนเดือนนี้', path:'/finance/commission', color:'accent' },
  { icon:'💎', label:'กำไรรวมและของแถม', sub:'หักของแถมแล้วเหลือเท่าไหร่', path:'/finance/gp-foc', color:'primary' },
  { icon:'🎯', label:'เป้าทั้งปี & งบแถม', sub:'ตั้งเป้าคัน/ยอดเงินรายเดือน', path:'/finance/sales-budget', color:'warning' },
  { icon:'📈', label:'เปรียบเทียบยอดจริง', sub:'เป้ากับที่ทำได้', path:'/finance/target-actual', color:'success' },
  { icon:'📉', label:'กำไร-ขาดทุน', sub:'รายได้หักค่าใช้จ่าย', path:'/finance/pl', color:'danger' },
  { icon:'💸', label:'กระแสเงินสด', sub:'เงินเข้าออกรายวัน', path:'/finance/cashflow', color:'primary' },
  { icon:'⚙️', label:'กฎคำนวณค่าคอม', sub:'เรตที่ร้านใช้', path:'/finance/commission-rules', color:'accent' },
  { icon:'💳', label:'เงินเดือนพนักงาน', sub:'คำนวณและจ่าย', path:'/finance/payroll', color:'primary' },
  { icon:'🧾', label:'ใบแจ้งหนี้', sub:'ออกบิลและตามเก็บ', path:'/finance/invoice', color:'warning' },
  { icon:'🏦', label:'ยื่นไฟแนนซ์', sub:'สินเชื่อรถยนต์', path:'/finance/application', color:'accent' },
  { icon:'📋', label:'วางแผนงบประมาณ', sub:'ตั้งงบรายหมวด', path:'/finance/budget', color:'success' },
  { icon:'🧾', label:'รายงานภาษี', sub:'ภาษีซื้อ ภาษีขาย', path:'/finance/tax', color:'danger' },
  { icon:'💵', label:'เงินสดย่อย', sub:'เงินในลิ้นชัก', path:'/finance/petty-cash', color:'warning' },
  { icon:'🏦', label:'กระทบยอดธนาคาร', sub:'เทียบกับสมุดบัญชี', path:'/finance/bank-recon', color:'primary' },
  { icon:'⚖️', label:'จุดคุ้มทุน', sub:'ต้องขายกี่คันถึงคุ้ม', path:'/finance/breakeven', color:'accent' },
]

export default async function FinanceDashboard(container) {
  const myGen = container.__routerGen
  seedDemoData()

  container.innerHTML = `
    <div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact">
      <div class="page-header">
        <div>
          <div class="page-title">💰 ภาพรวมการเงิน</div>
          <div class="page-subtitle">ภาพรวมการเงิน กำไร และค่าคอม</div>
        </div>
      </div>
      </section>

      <!-- (v1.0.1010) งานที่รอการเงินอยู่ — ขึ้นบนสุดเฉพาะเมื่อมีค้าง -->
      <div id="fin-queue"></div>
      <div id="fin-pay"></div>
      <div id="fin-comm"></div>

      <!-- KPI skeleton -->
      <div class="kpi-grid" id="fin-kpis" style="margin-bottom:16px">
        ${[...Array(4)].map(() => `<div class="skeleton" style="height:88px;border-radius:var(--radius-lg)"></div>`).join('')}
      </div>

      <!-- Monthly summary (hidden until loaded) -->
      <div class="card" id="fin-monthly" style="padding:13px 16px;margin-bottom:20px;display:none"></div>

      <!-- Quick links -->
      <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:10px;text-transform:uppercase;letter-spacing:0.05em">เมนูหลัก การเงิน</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:12px">
        ${QUICK_LINKS.map(q => `
          <div class="card card-lift" data-nav="${q.path}" style="padding:15px 16px;cursor:pointer;border-top:3px solid var(--${q.color})">
            <div style="font-size:1.6rem;margin-bottom:6px">${q.icon}</div>
            <div style="font-weight:700;font-size:0.86rem">${q.label}</div>
            <div style="font-size:0.71rem;color:var(--text-muted)">${q.sub}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `

  container.addEventListener('click', e => {
    const nav = e.target.closest('[data-nav]')
    if (nav) navigate(nav.dataset.nav)
  })

  if (container.__routerGen !== myGen) return

  let sales = []
  let bookings = []
  ;[sales, bookings] = await Promise.all([
    getSalesData().catch(() => []),
    listLive('bookings', companyScopeFilters(), 'createdAt', 'desc', 3000).catch(() => []),
  ])
  const q = financeQueue(bookings, todayBangkok())
  const qEl = document.getElementById('fin-queue')
  if (qEl && q.total) {
    qEl.innerHTML = `<div class="card card-lift" data-nav="/finance/refund" style="padding:14px 16px;margin-bottom:16px;cursor:pointer;--tone:var(--danger);display:flex;gap:12px;align-items:center;flex-wrap:wrap">
      <div style="font-size:1.6rem">💸</div>
      <div style="flex:1 1 220px;min-width:0">
        <div style="font-weight:800">งานรอการเงิน ${q.total} เรื่อง</div>
        <div style="font-size:0.8rem;color:var(--text-muted);line-height:1.6">${[
          q.verify.length ? `รอยืนยันยอดโอน <b style="color:var(--warning)">${q.verify.length}</b> ใบ${q.oldestDays > 0 ? ` (นานสุด ${q.oldestDays} วัน)` : ''}` : '',
          q.refund.length ? `รอคืนเงินจอง <b style="color:var(--danger)">${q.refund.length}</b> ใบ${q.refundAmt ? ` · ${formatCurrency(q.refundAmt)}` : ''}` : '',
        ].filter(Boolean).join(' · ')}</div>
      </div>
      <span class="btn btn-primary btn-sm">จัดการ ›</span>
    </div>`
  }

  // (v1.0.3337) เงินที่ค่าย/ไฟแนนซ์ต้องคืนร้านตามแคมเปญ
  if (isManagerRole()) listLive('sales_programs', [], 'dateFrom', 'desc', 1000).then(ps => {
    const c = claimBook(ps, bookings, todayBangkok()), el = document.getElementById('fin-pay')
    if (c.cars && el && container.__routerGen === myGen) el.insertAdjacentHTML('beforebegin', `<div class="card card-lift" data-nav="/crm/programs" style="padding:14px 16px;margin-bottom:16px;cursor:pointer"><b>🏭 รอเงินคืนจากแคมเปญ ${formatCurrency(c.amount)}</b><div style="font-size:0.8rem;color:var(--text-muted)">${c.cars} คัน ค้างนานสุด ${c.oldest} วัน แตะดูรายคัน</div>${claimWarn(c) ? `<div style="font-size:0.8rem;color:var(--${c.late || c.soon ? 'danger' : 'warning'})">${claimWarn(c)}</div>` : ''}</div>`)
  }).catch(() => {})

  // (v1.0.2908) 💸 ส่งมอบแล้ว จัดไฟแนนซ์ แต่ยังไม่ได้ลงว่าไฟแนนซ์โอนค่ารถเข้าร้าน
  let lastPaid = null // กดผิดคัน → ยกเลิกได้ทันที
  const drawPay = () => {
    const el = document.getElementById('fin-pay')
    if (!el) return
    const today = todayBangkok(), speed = payoutSpeed(bookings), w = finPayWaiting(bookings, today), late = w.filter(x => payoutLate(x, speed)).length
    const undo = lastPaid ? `<div class="card" style="padding:10px 16px;margin-bottom:16px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:0.84rem"><span style="flex:1 1 200px;min-width:0">✅ ลงแล้ว: ${escHtml(lastPaid.custName || lastPaid.bookingNo || '')} ${formatCurrency(lastPaid.finPaidAmount)}</span><button class="btn btn-ghost btn-sm" data-finpaid-undo>↩️ ยกเลิก</button></div>` : ''
    el.innerHTML = undo + (!w.length ? '' : `<div class="card" style="padding:14px 16px;margin-bottom:16px">
      <div style="font-weight:800">💸 ส่งมอบแล้ว รอไฟแนนซ์โอนค่ารถ ${w.length} คัน · ${formatCurrency(w.reduce((t, x) => t + Number(x.b.financeAmount), 0))}${late ? ` · <span style="color:var(--danger)">ช้ากว่าปกติ ${late} คัน</span>` : ''}</div>
      <div style="font-size:0.78rem;color:var(--text-muted);margin:2px 0 8px;line-height:1.6">โยนใบแจ้งโอนของไฟแนนซ์ใน <a data-nav="/ai/doc-reader" style="cursor:pointer;color:var(--primary-light)">📥 โยนเอกสารให้ AI</a> ระบบลงให้ทุกคัน หรือกดเองทีละคัน</div>
      <div style="display:flex;flex-direction:column;gap:8px">${w.slice(0, 20).map(x => `
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <div style="flex:1 1 200px;min-width:0;overflow-wrap:anywhere"><b>${escHtml(x.b.custName || x.b.bookingNo || '-')}</b> · ${formatCurrency(x.b.financeAmount)}
            <div style="font-size:0.76rem;color:var(--${payoutLate(x, speed) ? 'danger' : 'text-muted'})">${escHtml([x.b.financeCo, x.b.model].filter(Boolean).join(' · '))} · ส่งมอบ ${formatDate(x.at)} (${x.days} วัน${speed[x.b.financeCo] == null ? '' : ` ธนาคารนี้ปกติ ${speed[x.b.financeCo]} วัน`})</div>
            ${x.b.finWaitWhy ? `<div style="font-size:0.76rem;color:var(--${x.b.finWaitNext && x.b.finWaitNext <= today ? 'warning' : 'text-muted'})">📌 ${escHtml(waitText(x.b, today))}</div>` : ''}</div>
          <button class="btn btn-ghost btn-sm" data-finwhy="${escHtml(x.b.id)}">📌 ${x.b.finWaitWhy ? 'แก้เหตุผล' : 'ติดอะไร'}</button>
          <button class="btn btn-secondary btn-sm" data-finpaid="${escHtml(x.b.id)}">✅ เงินเข้าแล้ว</button>
        </div>`).join('')}${w.length > 20 ? `<div style="font-size:0.78rem;color:var(--text-muted)">…อีก ${w.length - 20} คัน</div>` : ''}</div>
    </div>`)
  }
  drawPay()
  // (v1.0.3353) ค่าคอมที่กรอกไว้ แต่บริษัทยังไม่จ่าย
  if (isManagerRole() || getState('role') === 'finance') mountCommOwed(document.getElementById('fin-comm'), bookings, () => container.__routerGen === myGen).catch(() => {})
  document.getElementById('fin-pay')?.addEventListener('click', async e => {
    if (e.target.closest('[data-finpaid-undo]') && lastPaid) {
      const back = { finPaidAmount: 0, finPaidDate: '', finPaidRef: '' }, u = lastPaid
      try { await updateDocData('bookings', u.id, { ...back, __fromSheet: true }); Object.assign(u, back); lastPaid = null; drawPay() } catch { showToast('❌ ยกเลิกไม่สำเร็จ ลองใหม่', 'error') }
      return
    }
    const why = e.target.closest('[data-finwhy]'), wb = why && bookings.find(x => x.id === why.dataset.finwhy)
    if (wb) return openModal({
      title: '📌 เงินค่ารถติดเพราะอะไร', size: 'sm',
      body: `<div style="display:grid;gap:12px"><div style="font-size:0.85rem;overflow-wrap:anywhere"><b>${escHtml(wb.custName || '')}</b> · ${escHtml(wb.financeCo || '')} · ${formatCurrency(wb.financeAmount)}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">${WAIT_WHY.map(t => `<button type="button" class="btn btn-sm btn-secondary" data-w="${t}">${t}</button>`).join('')}</div>
        <div class="input-group" style="margin:0"><label class="input-label">เหตุผล</label><input class="input" id="fw-why" maxlength="120" value="${escHtml(wb.finWaitWhy || '')}"></div>
        <div class="input-group" style="margin:0"><label class="input-label">ตามอีกทีวันที่</label><input class="input" type="date" id="fw-next" min="${todayBangkok()}" value="${escHtml(wb.finWaitNext || '')}"></div></div>`,
      async onConfirm() {
        const v = id => document.getElementById(id).value.trim(), patch = { finWaitWhy: v('fw-why'), finWaitNext: v('fw-why') ? v('fw-next') : '' }
        try { await updateDocData('bookings', wb.id, { ...patch, __fromSheet: true }) } catch { showToast('❌ บันทึกไม่สำเร็จ ลองใหม่', 'error'); return false }
        Object.assign(wb, patch); drawPay(); showToast('📌 บันทึกแล้ว', 'success')
      },
    }), document.querySelectorAll('[data-w]').forEach(b => b.addEventListener('click', () => { document.getElementById('fw-why').value = b.dataset.w }))
    const btn = e.target.closest('[data-finpaid]')
    const b = btn && bookings.find(x => x.id === btn.dataset.finpaid)
    if (!b) return
    btn.disabled = true
    const patch = { finPaidAmount: Number(b.financeAmount), finPaidDate: todayBangkok(), finPaidRef: '' }
    try {
      await updateDocData('bookings', b.id, { ...patch, __fromSheet: true })
      Object.assign(b, patch); lastPaid = b; drawPay()
      showToast(`💸 ลงแล้วว่าไฟแนนซ์โอนค่ารถ ${b.custName || ''} ${formatCurrency(b.financeAmount)}`, 'success')
    } catch { btn.disabled = false; showToast('❌ บันทึกไม่สำเร็จ ลองใหม่', 'error') }
  })

  if (container.__routerGen !== myGen) return

  // เดิม new Date().toISOString().slice(0,7) คืนเดือนตาม UTC เสมอ ทำให้ "เดือนนี้" ผิดไปทุกครั้งที่
  // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
  const thisMonth = todayBangkok().slice(0, 7)
  // (v1.0.3248) "ขายได้เดือนนี้" = คันที่ส่งมอบ/ตัดตัวเลขในเดือนนี้ (ตามวันตัดตัวเลข) เหมือนแดชบอร์ด — เดิมปนใบจองที่ยังไม่ส่งมอบ (นับตามวันจอง)
  // (v1.0.3250) "รถขายรวม/ยอดขายรวม/กำไร" นับเฉพาะคันที่ส่งมอบ/ตัดตัวเลขแล้ว — เดิมรวมใบจองที่ยังรอรถด้วย
  sales = sales.filter(s => s.delivered)
  const thisMonthSales = sales.filter(s => (s.soldDate || '').startsWith(thisMonth))
  const revenue = sales.reduce((t, s) => t + (s.salePrice || 0), 0)
  // กำไรนับเฉพาะคันที่กรอกต้นทุนแล้ว — คันที่ยังไม่มีต้นทุนเคยถูกนับเป็นกำไรเต็มราคา ทำให้ Margin ขึ้น 100%
  const costed = sales.filter(s => (s.cost || 0) > 0)
  const costedRevenue = costed.reduce((t, s) => t + (s.salePrice || 0), 0)
  const net = costed.reduce((t, s) => {
    const g = (s.salePrice || 0) - (s.cost || 0)
    return t + g + (s.finance || 0) + (s.insurance || 0) + (s.accessory || 0) - (s.discount || 0)
  }, 0)
  const avgMargin = costedRevenue ? (net / costedRevenue * 100).toFixed(1) + '%' : '—'
  const costNote = costed.length === sales.length ? '' : costed.length ? `นับ ${costed.length}/${sales.length} คันที่กรอกต้นทุน` : 'ยังไม่ได้กรอกต้นทุนรถ'
  const thisMonthRevenue = thisMonthSales.reduce((t, s) => t + (s.salePrice || 0), 0)

  const kpiEl = document.getElementById('fin-kpis')
  if (kpiEl) kpiEl.innerHTML = `
    ${kCard('🚗', 'รถขายรวม', `${sales.length} คัน`, 'primary', '/finance/margin')}
    ${kCard('💵', 'ยอดขายรวม', formatCurrency(revenue), 'accent', '/finance/margin')}
    ${kCard('📈', 'กำไรสุทธิรวม', costed.length ? formatCurrency(net) : '—', 'success', '/finance/margin', costNote)}
    ${kCard('📊', 'กำไรเฉลี่ย (%)', avgMargin, 'warning', '/finance/margin')}
  `

  const moEl = document.getElementById('fin-monthly')
  if (moEl && thisMonthSales.length > 0) {
    moEl.style.display = 'block'
    moEl.innerHTML = `
      <div style="font-size:0.77rem;font-weight:700;color:var(--text-muted);margin-bottom:8px">📅 เดือนนี้ (${thisMonth})</div>
      <div class="fin-mini" style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">
        ${mini('🚗 ขายได้', thisMonthSales.length + ' คัน')}
        ${mini('💵 ยอดขาย', formatCurrency(thisMonthRevenue))}
        ${mini('📈 เฉลี่ยต่อคัน', thisMonthSales.length > 0 ? formatCurrency(Math.round(thisMonthRevenue / thisMonthSales.length)) : '—')}
      </div>
    `
  }
}

function kCard(icon, label, value, color, nav, note = '') {
  return `
    <div class="card card-lift" data-nav="${nav}" style="padding:16px 18px;cursor:pointer;--tone:var(--${color})">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
        <span style="font-size:1.3rem">${icon}</span>
        <span style="font-size:${value.length > 10 ? '0.85rem' : '1.5rem'};font-weight:800;color:var(--${color})">${value}</span>
      </div>
      <div style="font-size:0.8rem;color:var(--text-muted)">${label}</div>
      ${note ? `<div style="font-size:0.68rem;color:var(--warning);margin-top:2px">${note}</div>` : ''}
    </div>
  `
}

function mini(l, v) {
  return `<div style="background:var(--surface-2);padding:8px 10px;border-radius:var(--radius-sm)"><div style="color:var(--text-muted);font-size:0.68rem">${l}</div><div style="font-weight:700;font-size:0.88rem">${v}</div></div>`
}
