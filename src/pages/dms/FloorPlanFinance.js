/**
 * Floor Plan Finance — สินเชื่อสต็อกรถ (Stocking Loan)
 * Route: /dms/floorplan
 */
import { isFinanceRole } from '../../utils/managerRole.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, setDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'
import { carOf } from '../../utils/carLabel.js'
import { editBtn, bindEdit } from '../../utils/recordForm.js'
import { listAllDocs, softDelete } from '../../core/db.js'
import { toMoney } from '../../utils/money.js'
import { myName } from '../../utils/myName.js'
import { okToSpend } from '../../utils/moneyGuard.js'
import { splitFloorPlanDocs, floorRate, floorDays, floorInterest, floorIssues, bankDiff, totalAt, soldText } from '../../utils/floorPlan.js'

// วงเงิน ดอกเบี้ย และเงื่อนไขเก็บใน floor_plan/settings-<companyId> (kind:'settings', drawDate '9999-12-31' ให้อยู่แถวแรกของ query เสมอ)
// ยังไม่ตั้งวงเงิน = ไม่จำกัดตอนเบิก · ยังไม่ตั้งดอกเบี้ย = ไม่คิดให้ (v1.0.3270)
let CREDIT_LINE = 0

const DRAW_FORM = {
  icon: '🏦', editText: 'แก้รายการเบิกวงเงิน', col: 'floor_plan', nameOf: r => r.model,
  // วันที่เบิกอยู่บนรถในสต็อกด้วย — แก้หรือลบแล้วต้องตามกัน
  after: (r, data) => r.vehicleId && data?.drawDate && updateDocData('vehicles', r.vehicleId, { floorPlanCutDate: data.drawDate }),
  afterDelete: r => r.vehicleId && updateDocData('vehicles', r.vehicleId, { floorPlanCutDate: '' }),
  fields: [
    { key: 'model', label: 'รุ่นรถ', required: true },
    { key: 'vin', label: 'เลขตัวถัง' },
    { key: 'principal', label: 'ยอดที่เบิก (บาท)', type: 'number', required: true },
    { key: 'drawDate', label: 'วันที่เบิก', type: 'date', required: true },
  ],
}

export default async function FloorPlanFinancePage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let units = [], bookings = [], noBookings = false
  let cfg = null
  let loading = true

  async function loadData() {
    loading = true
    let docs = []
    await Promise.all([
      listDocs('floor_plan', companyScopeFilters(), 'drawDate', 'desc', 2000).then(r => { docs = r }).catch(() => {}),
      listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc').then(r => { bookings = r; noBookings = false }).catch(() => { noBookings = true }),
    ])
    const split = splitFloorPlanDocs(docs)
    units = split.units
    cfg = split.cfg
    CREDIT_LINE = Number(cfg?.creditLine) || 0
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  async function saveCfg(patch, ok) {
    const companyId = myEffectiveCompanyId(), keep = Object.fromEntries(['creditLine', 'rate', 'freeDays', 'payDays', 'bankBal', 'bankDate'].filter(k => cfg?.[k] != null).map(k => [k, cfg[k]]))
    try { await setDocData('floor_plan', cfg?.id || `settings-${companyId || 'none'}`, { ...keep, kind: 'settings', status: 'settings', drawDate: '9999-12-31', ...patch, companyId: cfg?.companyId ?? companyId }) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
    showToast(ok, 'success'); await loadData()
  }

  // (v1.0.3367) เก็บวันที่ปิดและดอกเบี้ยที่จ่ายจริง ดอกเบี้ยลงเป็นรายจ่ายของร้านให้ด้วย
  function askPayoff(u, sold) {
    const today = todayBangkok(), guess = d => { const v = floorInterest(u, cfg, d); return v == null ? '' : Math.round(v * 100) / 100 }
    openModal({
      title: '💵 ปิดยอด: ' + escHtml(u.model), size: 'sm', confirmText: '💵 ปิดยอด',
      body: `<div style="font-size:0.88rem;margin-bottom:10px">เงินต้น <b>${formatCurrency(u.principal)}</b> · เบิก ${formatDate(u.drawDate)}</div>
        <div style="display:grid;gap:10px"><div class="input-group"><label class="input-label" for="po-date">วันที่ปิดยอด</label><input class="input" type="date" id="po-date" min="${u.drawDate}" max="${today}" value="${today}"></div>
        <div class="input-group"><label class="input-label" for="po-int">ดอกเบี้ยที่จ่ายจริง (บาท)</label><input class="input" type="number" inputmode="decimal" step="any" min="0" id="po-int" value="${guess(today)}"><div style="font-size:0.75rem;color:var(--text-muted);margin-top:4px">${floorRate(cfg) == null ? 'ยังไม่ได้ตั้งดอกเบี้ย ใส่ตามใบแจ้งของแบงก์' : 'ระบบคิดให้ แก้ให้ตรงกับใบแจ้งของแบงก์ได้'}</div></div>
        <label style="display:flex;gap:8px;align-items:flex-start;font-size:0.85rem"><input type="checkbox" id="po-cash" checked style="margin-top:3px"><span>ลงดอกเบี้ยเป็นรายจ่ายของร้านให้ด้วย</span></label></div>`,
      async onConfirm() {
        const date = document.getElementById('po-date').value, raw = document.getElementById('po-int').value.trim(), interest = raw === '' ? 0 : toMoney(raw), desc = `ดอกเบี้ยสินเชื่อสต็อก ${u.model} ${String(u.vin || '').slice(-6)}`.trim()
        if (!date || date > today || date < String(u.drawDate).slice(0, 10)) { showToast('❗ ตรวจวันที่ปิดยอด', 'error'); return false }
        if (!(interest >= 0)) { showToast('❗ ใส่ดอกเบี้ยให้ถูกต้อง', 'error'); return false }
        const cash = interest > 0 && document.getElementById('po-cash').checked
        if (cash && !await okToSpend({ id: '', col: 'cash_flow', date, who: '', text: desc, amt: interest, cat: '' })) return false
        try {
          const cashId = cash ? await createDoc('cash_flow', { type: 'expense', cat: 'other_exp', date, desc, amount: interest, floorPlanId: u.id, companyId: myEffectiveCompanyId() }) : ''
          try { await updateDocData('floor_plan', u.id, { status: 'paid', sold: !!sold, paidDate: date, interestPaid: interest, paidBy: myName(), paidCashId: cashId || '' }) } catch (e) { if (cashId) await softDelete('cash_flow', cashId).catch(() => {}); throw e }
          showToast('✅ ปิดยอดแล้ว วงเงินคืนกลับ', 'success'); await loadData()
        } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      },
    })
    let mine = false
    document.getElementById('po-int').addEventListener('input', () => { mine = true })
    document.getElementById('po-date').addEventListener('change', e => { if (!mine && e.target.value) document.getElementById('po-int').value = guess(e.target.value) })
  }

  function renderPage() {
    // (v1.0.2755) กฎให้อ่านได้เฉพาะการเงิน/ผู้จัดการ — เดิมเซลส์เห็น "ยังไม่ได้ตั้งวงเงิน" ทั้งที่จริงคือไม่มีสิทธิ์ดู
    if (!isFinanceRole()) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">🔒</div><div class="empty-title">หน้านี้ดูได้เฉพาะการเงินหรือผู้จัดการ</div><div style="margin-top:12px"><a class="btn btn-primary" href="/dms/stock">🚗 ไปหน้าสต็อกรถ</a></div></div></div>`
      return
    }
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const today = todayBangkok(), rate = floorRate(cfg), free = Number(cfg?.freeDays) || 0
    const { active, soldOpen, twice, total: outstanding } = floorIssues(units, cfg, bookings, today), due = u => floorInterest(u, cfg, today)
    const totalInterest = active.reduce((a, u) => a + due(u), 0), dailyInterest = active.reduce((a, u) => a + (floorDays(u, today) >= free ? u.principal * rate / 100 / 365 : 0), 0)
    const available = CREDIT_LINE ? CREDIT_LINE - outstanding : Infinity
    const utilization = CREDIT_LINE ? Math.round(outstanding / CREDIT_LINE * 100) : 0
    const aging = active.filter(u => floorDays(u, today) > 120), diff = bankDiff(cfg, totalAt(units, cfg?.bankDate || today)), soldBy = new Map(soldOpen.map(x => [x.u.id, x]))
    const paid = units.filter(u => u.status !== 'active').sort((a, b) => String(b.paidDate || b.drawDate).localeCompare(String(a.paidDate || a.drawDate)))
    const note = (tone, html) => `<div class="card" style="padding:12px 14px;margin-bottom:12px;font-size:0.85rem;line-height:1.7;overflow-wrap:anywhere;--tone:var(--${tone})">${html}</div>`
    const money = v => formatCurrency(Math.round(v))
    const card = u => {
      const on = u.status === 'active', days = floorDays(u, on ? today : u.paidDate || today), x = soldBy.get(u.id), left = free - days
      return `<div class="card" style="padding:13px 14px;--tone:var(--${x ? (x.late ? 'danger' : 'warning') : on && days > 120 ? 'danger' : 'border'})">
        <div style="display:flex;gap:10px;justify-content:space-between;align-items:flex-start"><div style="min-width:0;overflow-wrap:anywhere"><b>${escHtml(u.model)}</b><div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px">${u.vin ? `${escHtml(u.vin)}<br>` : ''}เบิก ${formatDate(u.drawDate)}${on || u.paidDate ? ` · ${days} วัน` : ''}</div></div>
          <div style="text-align:right;flex:none"><b>${formatCurrency(u.principal)}</b>${on && rate != null ? `<div style="font-size:0.75rem;color:var(--${left > 0 ? 'success' : 'danger'})">${left > 0 ? `ปลอดดอกเบี้ยอีก ${left} วัน` : `ดอกเบี้ย ${money(due(u))}`}</div>` : ''}${!on && u.interestPaid != null ? `<div style="font-size:0.75rem;color:var(--text-muted)">ดอกเบี้ย ${formatCurrency(u.interestPaid)}</div>` : ''}</div></div>
        ${x ? `<div style="font-size:0.8rem;font-weight:600;margin-top:8px;color:var(--${x.late ? 'danger' : 'warning'})">🚗 ${soldText(x)}${x.who ? ` (${escHtml(x.who)})` : ''}</div>` : ''}
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">${on ? `<button class="btn btn-sm ${x ? 'btn-primary' : 'btn-secondary'} payoff-btn" data-id="${escHtml(u.id)}">💵 ปิดยอด</button>${editBtn(u.id)}`
          : `<span class="badge badge-success">✅ ปิดแล้ว${u.paidDate ? ` ${formatDate(u.paidDate)}` : ''}</span><button class="btn btn-xs btn-ghost unpay-btn" data-id="${escHtml(u.id)}">ยกเลิกการปิด</button>`}</div>
      </div>`
    }
    const cards = l => `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(330px,100%),1fr));gap:10px">${l.map(card).join('')}</div>`

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🏦 สินเชื่อสต็อก</div>
            <div class="page-subtitle">${CREDIT_LINE ? `วงเงิน ${formatCurrency(CREDIT_LINE)}` : 'ยังไม่ได้ตั้งวงเงิน'} · ${rate == null ? 'ยังไม่ได้ตั้งดอกเบี้ย' : `ดอกเบี้ย ${rate}% ต่อปี${free ? ` ปลอด ${free} วันแรก` : ''}`}</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="fp-cfg-btn">⚙️ ตั้งวงเงิน/ดอกเบี้ย</button>
            <button class="btn btn-secondary" id="fp-bank-btn">🏦 เทียบยอดกับแบงก์</button>
            <button class="btn btn-primary" id="draw-btn">+ เบิกวงเงิน (รถเข้าใหม่)</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="margin-bottom:16px">
          ${kpi('💰 ยอดเบิกคงค้าง', formatCurrency(outstanding), 'warning')}
          ${kpi('📊 ใช้วงเงิน', CREDIT_LINE ? utilization + '%' : '—', utilization >= 80 ? 'danger' : utilization >= 60 ? 'warning' : 'success')}
          ${kpi('💸 ดอกเบี้ยสะสม', rate == null ? '-' : money(totalInterest), 'danger')}
          ${kpi('🔥 ดอกเบี้ย/วัน', rate == null ? '-' : money(dailyInterest), 'secondary')}
        </div>

        <!-- Credit line bar -->
        ${CREDIT_LINE ? `<div style="margin-bottom:14px">
          <div style="display:flex;justify-content:space-between;font-size:0.73rem;margin-bottom:4px">
            <span style="color:var(--text-muted)">วงเงินคงเหลือ ${formatCurrency(available)}</span>
            <span>${formatCurrency(outstanding)} / ${formatCurrency(CREDIT_LINE)}</span>
          </div>
          <div style="background:var(--surface-2);border-radius:4px;height:12px">
            <div style="width:${Math.min(utilization, 100)}%;background:var(--${utilization>=80?'danger':utilization>=60?'warning':'primary'});height:12px;border-radius:4px"></div>
          </div>
        </div>` : ''}

        ${noBookings ? note('warning', '⚠️ อ่านใบจองไม่ได้ จึงยังบอกไม่ได้ว่าคันไหนขายแล้ว') : ''}
        ${soldOpen.length ? note(soldOpen[0].late ? 'danger' : 'warning', `<b>🚗 ขายแล้วแต่ยังไม่ปิดยอด ${soldOpen.length} คัน ${formatCurrency(soldOpen.reduce((a, x) => a + x.u.principal, 0))}</b><br>ดอกเบี้ยยังเดินทุกวันจนกว่าจะปิดยอดกับแบงก์`) : ''}
        ${twice.length ? note('warning', `⚠️ เลขตัวถังเดียวกันเบิกไว้ซ้ำ: ${twice.map(l => escHtml(l[0].vin)).join(', ')}`) : ''}
        ${diff == null ? '' : note(diff ? 'warning' : 'success', diff ? `⚠️ ณ ${formatDate(cfg.bankDate)} ยอดในระบบ${diff > 0 ? 'มากกว่า' : 'น้อยกว่า'}แบงก์ ${formatCurrency(Math.abs(diff))} <span style="color:var(--text-muted)">(แบงก์ ${formatCurrency(cfg.bankBal)})</span><br>${diff > 0 ? 'อาจมีคันที่ปิดยอดแล้วแต่ยังไม่ได้กดในระบบ' : 'อาจมีคันที่เบิกแล้วแต่ยังไม่ได้ลงในระบบ'}` : `✅ ยอดตรงกับแบงก์ ณ ${formatDate(cfg.bankDate)}`)}
        ${aging.length ? note('danger', `🔥 <b>ค้างเกิน 120 วัน ${aging.length} คัน</b><br>${aging.map(u => `${escHtml(u.model)} ${floorDays(u, today)} วัน${rate == null ? '' : ` ดอกเบี้ย ${money(due(u))}`}`).join('<br>')}`) : ''}

        ${active.length ? cards([...soldOpen.map(x => x.u), ...active.filter(u => !soldBy.has(u.id)).sort((a, b) => String(a.drawDate).localeCompare(String(b.drawDate)))]) : '<div class="empty-state" style="padding:28px"><div class="empty-icon">🏦</div><div class="empty-title">ไม่มีรถที่ติดยอดอยู่</div><div class="empty-desc">รถเข้าสต็อกแล้วกด “+ เบิกวงเงิน”</div></div>'}
        ${paid.length ? `<details style="margin-top:16px"><summary style="cursor:pointer;font-weight:700;margin-bottom:10px">✅ ปิดยอดแล้ว (${paid.length})</summary>${cards(paid.slice(0, 100))}</details>` : ''}
      </div>
    `

    bindEdit(container, DRAW_FORM, units, loadData)
    container.querySelectorAll('.payoff-btn').forEach(b => b.addEventListener('click', () => { const u = units.find(x => x.id === b.dataset.id); if (u) askPayoff(u, soldBy.get(u.id)) }))
    container.querySelectorAll('.unpay-btn').forEach(b => b.addEventListener('click', async () => {
      const u = units.find(x => x.id === b.dataset.id)
      if (!u || !await confirmDialog({ title: 'ยกเลิกการปิดยอด', message: `${escHtml(u.model)} จะกลับไปติดยอด${u.paidCashId ? ' และเอารายการดอกเบี้ยในกระแสเงินสดออก' : ''}`, confirmText: 'ยกเลิกการปิด' })) return
      try {
        await updateDocData('floor_plan', u.id, { status: 'active', sold: false, paidDate: '', interestPaid: null, paidBy: '', paidCashId: '' })
        if (u.paidCashId) await softDelete('cash_flow', u.paidCashId)
        showToast('กลับไปติดยอดแล้ว', 'success')
      } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
      await loadData()
    }))
    document.getElementById('fp-bank-btn')?.addEventListener('click', () => openModal({
      title: '🏦 เทียบยอดกับแบงก์', size: 'sm', confirmText: '💾 เทียบยอด',
      body: `<div style="font-size:0.85rem;margin-bottom:10px">เงินต้นในระบบตอนนี้ <b>${formatCurrency(outstanding)}</b> จาก ${active.length} คัน</div>
        <div class="input-group"><label class="input-label" for="fp-bank-bal">เงินต้นคงเหลือตามใบแจ้งยอดของแบงก์ (บาท)</label><input class="input" type="number" inputmode="decimal" step="any" min="0" id="fp-bank-bal" value=""></div>
        <div class="input-group" style="margin-top:10px"><label class="input-label" for="fp-bank-date">ยอด ณ วันที่</label><input class="input" type="date" id="fp-bank-date" max="${today}" value="${today}"></div>`,
      async onConfirm() {
        const raw = document.getElementById('fp-bank-bal').value.trim(), bal = toMoney(raw), at = document.getElementById('fp-bank-date').value
        if (raw === '' || !(bal >= 0) || !at || at > today) { showToast('❗ ใส่ยอดและวันที่จากใบแจ้งยอด', 'error'); return false }
        return saveCfg({ bankBal: bal, bankDate: at }, bankDiff({ bankBal: bal }, totalAt(units, at)) ? 'ยอดยังไม่ตรง ดูรายละเอียดบนหน้านี้' : '✅ ยอดตรงกัน')
      },
    }))
    document.getElementById('fp-cfg-btn')?.addEventListener('click', () => {
      openModal({
        title: '⚙️ วงเงินสินเชื่อสต็อก',
        size: 'sm',
        body: `<div style="display:grid;gap:10px">
          <div class="input-group"><label class="input-label">วงเงินรวม (บาท)</label><input class="input" type="number" inputmode="numeric" id="fp-cfg-line" value="${CREDIT_LINE || ''}" placeholder="เช่น 50000000"></div>
          <div class="input-group"><label class="input-label" for="fp-cfg-rate">ดอกเบี้ย (% ต่อปี)</label><input class="input" type="number" inputmode="decimal" step="0.01" id="fp-cfg-rate" value="${rate ?? ''}" placeholder="ดูจากสัญญากับแบงก์"></div>
          <div class="input-group"><label class="input-label" for="fp-cfg-free">ปลอดดอกเบี้ยกี่วันแรก (ถ้ามี)</label><input class="input" type="number" inputmode="numeric" min="0" id="fp-cfg-free" value="${cfg?.freeDays || ''}"></div>
          <div class="input-group"><label class="input-label" for="fp-cfg-pay">ขายแล้วต้องปิดยอดภายในกี่วัน</label><input class="input" type="number" inputmode="numeric" min="0" id="fp-cfg-pay" value="${cfg?.payDays ?? ''}" placeholder="ดูจากสัญญา"></div>
        </div>`,
        confirmText: '💾 บันทึก',
        async onConfirm() {
          const creditLine = parseInt(document.getElementById('fp-cfg-line')?.value) || 0
          const rate = parseFloat(document.getElementById('fp-cfg-rate')?.value)
          if (!(rate >= 0 && rate < 50)) { showToast('❗ ดอกเบี้ยไม่ถูกต้อง', 'error'); return false }
          const free = document.getElementById('fp-cfg-free').value, pay = document.getElementById('fp-cfg-pay').value
          return saveCfg({ creditLine, rate, freeDays: Math.max(0, parseInt(free) || 0), payDays: pay === '' ? null : Math.max(0, parseInt(pay) || 0) }, '✅ บันทึกแล้ว')
        }
      })
    })
    document.getElementById('draw-btn')?.addEventListener('click', async () => {
      // (v1.0.519) เดิมฟอร์มนี้กรอกรุ่นรถเป็น free text เอง และ hardcode vin:'...ใหม่' เสมอ (ไม่เคยผูกกับรถจริง
      // ใน 'vehicles' เลยตั้งแต่แรก แม้ schema ของ floor_plan จะมี field vin อยู่แล้วก็ตาม) แก้ให้ต้องเลือกรถจริง
      // จากสต็อกเหมือนแพทเทิร์นเดียวกับ PDI.js แล้วเก็บ vehicleId+vin จริง พร้อม auto-stamp floorPlanCutDate
      // กลับไปที่ vehicle doc นั้นตอนเบิกสำเร็จ (ไทม์ไลน์รถในหน้าสต็อกจะเห็นวันตัดฟอร์แพลนจริง)
      let stockVehicles = []
      try { stockVehicles = (await listDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 300)).filter(v => !v.deleted) } catch (e) { stockVehicles = [] }
      openModal({
        title: '+ เบิกวงเงิน (รถเข้าสต็อกใหม่)',
        size: 'sm',
        body: `<div style="display:grid;gap:10px">
          <div class="input-group"><label class="input-label">เลือกรถจากสต็อกจริง *</label>
            <select class="input" id="fp-vehicle">
              <option value="">— เลือกรถ —</option>
              ${stockVehicles.map(v => `<option value="${escHtml(v.id)}">${escHtml(carOf(v, true))} · VIN ${escHtml((v.vin||'').slice(-6)||'-')}</option>`).join('')}
            </select>
            <span class="input-error" id="fp-vehicle-e"></span>
          </div>
          <div class="input-group"><label class="input-label">ราคาทุน (บาท)</label><input class="input" type="number" inputmode="numeric" id="fp-amount"></div>
          ${CREDIT_LINE ? `<div style="font-size:0.72rem;color:var(--text-muted)">วงเงินคงเหลือ: <strong>${formatCurrency(available)}</strong></div>` : ''}
        </div>`,
        async onConfirm() {
          const vehicleId = document.getElementById('fp-vehicle')?.value
          const vehicle = stockVehicles.find(v => v.id === vehicleId)
          const amount = parseInt(document.getElementById('fp-amount')?.value) || 0
          if (!vehicle) { document.getElementById('fp-vehicle-e').textContent = 'กรุณาเลือกรถจากสต็อก'; return false }
          if (active.some(u => u.vehicleId === vehicle.id || (vehicle.vin && u.vin === vehicle.vin))) { showToast('❗ รถคันนี้เบิกวงเงินไว้แล้ว', 'error'); return false }
          if (amount <= 0) { showToast('❗ กรอกข้อมูลให้ครบ', 'error'); return false }
          if (amount > available) { showToast('❗ เกินวงเงินคงเหลือ', 'error'); return false }
          try {
            const drawDate = addDays(0)
            await createDoc('floor_plan', {
              vehicleId: vehicle.id, model: `${vehicle.brand||''} ${vehicle.model||''}`.trim(), vin: vehicle.vin || '',
              principal:amount, drawDate, status:'active', sold:false, companyId: myEffectiveCompanyId(),
            })
            try { await updateDocData('vehicles', vehicle.id, { floorPlanCutDate: drawDate }) } catch (e) { /* ไม่กระทบยอดเบิกที่บันทึกไปแล้ว */ }
            showToast(`✅ เบิก ${formatCurrency(amount)} แล้ว — ดอกเบี้ยเริ่มเดินวันนี้`, 'warning')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        }
      })
      // เลือกรถแล้วเติมราคาทุนให้เลย (ยังแก้เองได้)
      document.getElementById('fp-vehicle')?.addEventListener('change', e => {
        const v = stockVehicles.find(x => x.id === e.target.value)
        const amt = document.getElementById('fp-amount')
        const cost = Number(v?.cost || v?.purchasePrice) || 0
        if (amt && cost && !amt.value) amt.value = cost
      })
    })
  }

  await loadData()
}

