/**
 * Installment Tracking — ติดตามงวดผ่อนลูกค้าที่ซื้อตรง
 * Route: /finance/installment
 */
import { editBtn, bindEdit } from '../../utils/recordForm.js'
import { addMonthsYmd } from '../../utils/nextService.js'
import { formatDate, todayBangkok } from '../../utils/format.js'
import { showToast, getState, setState } from '../../core/store.js'
import { listDocs, listLive, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { navigate } from '../../core/router.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { sendToCustomer } from '../../utils/customerSend.js'
import { loadContactPrefs } from '../../utils/marketingOptOut.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { notifyTeam } from '../../utils/teamNotify.js'
import { stripTitle } from '../../../workers/greetName.js'

// เดิม status ในระบบเขียนแค่ 'current'/'completed' เท่านั้น ไม่มีจุดไหนเขียน 'overdue' เลยแม้แต่ครั้งเดียว
// (รวมถึงฟิลด์ overdue ที่นับจำนวนวันก็ไม่เคยถูกคำนวณใหม่เลย ค้างที่ 0 ตลอดตั้งแต่สร้างสัญญา) ทำให้แท็บ
// "ค้างชำระ" และปุ่ม "ทวง" รายตัวไม่มีทางแสดงผลได้จริงเลย แก้ให้คำนวณสถานะ/จำนวนวันค้างจริงจากวันครบกำหนด
function deriveStatus(p) {
  if (p.status === 'completed') return 'completed'
  if (p.nextDate && new Date(p.nextDate) < new Date(new Date().toDateString())) return 'overdue'
  return 'current'
}
function deriveOverdueDays(p) {
  if (!p.nextDate) return 0
  const diff = Math.floor((Date.now() - new Date(p.nextDate).getTime()) / 86400000)
  return diff > 0 ? diff : 0
}

// เดิม new Date() แล้วตามด้วย .setMonth()/.toISOString().slice(0,10) อิงเวลาเครื่อง/UTC เสมอ ทำให้ "วันนี้"
// ผิดไป 1 วันทุกครั้งที่เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก
// todayBangkok() เป็นจุดตั้งต้นเมื่อไม่มีวันที่อ้างอิง (dateStr) แล้วบวก/ลบเดือนด้วย UTC methods
function addMonths(dateStr, n) {
  if (!dateStr) {
    const [y, m, day] = todayBangkok().split('-').map(Number)
    const dt = new Date(Date.UTC(y, m - 1, day))
    return addMonthsYmd(dt.toISOString().slice(0, 10), n)
  }
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return todayBangkok()
  return addMonthsYmd(d.toISOString().slice(0, 10), n) // งวดวันที่ 31 → เดือนที่มี 30 วันได้วันที่ 30 (เดิมข้ามไปเดือนถัดไป)
}

// ── แจ้งเตือนฝ่ายที่เกี่ยวข้อง — ใช้ pattern เดียวกับ notifyDept() ใน Bookings.js ──
async function notifyInstallment(title, body) {
  try {
    await notifyTeam({ type: 'finance', title, body, link: '/finance/installment', roles: ['finance'] })
  } catch { /* แจ้งเตือนพลาดได้ ไม่กระทบข้อมูลหลักที่บันทึกไปแล้ว */ }
}

const PLAN_FORM = {
  col: 'installment_plans', nameOf: p => `${p.customer} ${p.model}`, keep: p => Number(p.paid) > 0 ? 'รับเงินไปแล้วบางงวด จึงลบไม่ได้' : '',
  fields: [{ key: 'customer', label: 'ลูกค้า', required: true }, { key: 'phone', label: 'เบอร์โทร', type: 'tel' }, { key: 'model', label: 'รุ่นรถ', required: true }, { key: 'total', label: 'ยอดรวม (บาท)', type: 'number', required: true },
    { key: 'monthly', label: 'งวดละ (บาท)', type: 'number', required: true }, { key: 'totalInst', label: 'จำนวนงวด', type: 'number', required: true }, { key: 'nextDate', label: 'งวดถัดไป', type: 'date', required: true }],
  check: (r, old) => r.totalInst < (Number(old?.paid) || 0) ? 'จำนวนงวดน้อยกว่าที่จ่ายไปแล้ว' : '',
}

export default async function InstallmentPage(container) {
  const myGen = container.__routerGen
  seedDemoData()
  let plans = []
  let filterStatus = 'all'
  let loading = true

  async function loadData() {
    loading = true
    if (container.__routerGen === myGen) renderLoading()
    try { plans = await listLive('installment_plans', companyScopeFilters(), 'createdAt', 'desc', 200) } catch (e) { plans = [] }
    loading = false
    if (container.__routerGen === myGen) render()
  }

  function renderLoading() {
    container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
  }

  function planCard(p) {
    const totalInst  = p.totalInst || 1
    const paid       = p.paid || 0
    const pct        = Math.round(paid / totalInst * 100)
    const remaining  = totalInst - paid
    const balance    = remaining * (p.monthly || 0)
    const status = deriveStatus(p)
    const isOD   = status === 'overdue'
    const isDone = status === 'completed'
    const overdueDays = deriveOverdueDays(p)
    const statusBg    = isDone ? 'var(--success)' : isOD ? 'var(--danger)' : 'var(--primary)'
    const statusLabel = isDone ? '✅ ชำระครบ' : isOD ? '⚠️ ค้างชำระ' : '💳 ปกติ'
    const overdueStr  = isOD ? ' <span style="color:var(--danger);font-weight:700">ค้าง ' + overdueDays + ' วัน</span>' : ''
    const nextStr     = isDone ? 'ปิดบัญชีแล้ว' : 'งวดถัดไป ' + formatDate(p.nextDate)
    const remindBtn   = isOD  ? '<button class="btn btn-xs btn-primary remind-btn" data-id="' + p.id + '" style="font-size:0.68rem">📱 ทวง</button>' : ''
    const payBtn      = !isDone ? '<button class="btn btn-xs btn-secondary pay-btn" data-id="' + p.id + '" style="font-size:0.68rem">💵 รับเงินงวดนี้</button>' : ''
    return `<div class="card" style="padding:14px;--tone:${statusBg}">
      <div style="display:flex;align-items:flex-start;gap:12px">
        <div style="font-size:1.4rem">💳</div>
        <div style="flex:1">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
            <span style="font-weight:700;font-size:0.88rem">${escHtml(p.customer)}</span>
            <span style="font-size:0.66rem;color:var(--text-muted)">${escHtml(p.model)}</span>
            <span style="font-size:0.62rem;background:${statusBg};color:#fff;padding:1px 8px;border-radius:8px">${statusLabel}</span>
          </div>
          <div style="font-size:0.7rem;color:var(--text-muted);margin-bottom:8px">
            ผ่อน ${(p.monthly || 0).toLocaleString()} บ./เดือน · ชำระแล้ว ${paid}/${totalInst} งวด${overdueStr}
          </div>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:5px">
            <div style="flex:1;height:5px;background:var(--surface-2);border-radius:3px;overflow:hidden">
              <div style="height:100%;width:${pct}%;background:${statusBg};border-radius:3px"></div>
            </div>
            <span style="font-size:0.64rem;color:var(--text-muted)">${pct}%</span>
          </div>
          <div style="font-size:0.7rem;color:var(--text-muted)">
            ยอดค้างอยู่ ฿${balance.toLocaleString()} · ${nextStr}
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:4px;flex-shrink:0">${remindBtn}${payBtn}${editBtn(p.id)}</div>
      </div>
    </div>`
  }

  function render() {
    let rows = plans
    if (filterStatus !== 'all') rows = rows.filter(p => deriveStatus(p) === filterStatus)

    const overdue   = plans.filter(p => deriveStatus(p) === 'overdue').length
    const current   = plans.filter(p => deriveStatus(p) === 'current').length
    const completed = plans.filter(p => deriveStatus(p) === 'completed').length
    const totalBal  = plans.filter(p => deriveStatus(p) !== 'completed').reduce((s, p) => s + ((p.totalInst || 0) - (p.paid || 0)) * (p.monthly || 0), 0)

    const filterBtns = ['all', 'overdue', 'current', 'completed'].map(s => {
      const label = s === 'all' ? 'ทั้งหมด' : s === 'overdue' ? '⚠️ ค้างชำระ' : s === 'current' ? '💳 ปกติ' : '✅ ปิดบัญชี'
      return '<button class="btn btn-xs ' + (filterStatus === s ? 'btn-primary' : 'btn-secondary') + ' stat-btn" data-s="' + s + '">' + label + '</button>'
    }).join('')

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">💳 Installment Tracking</div>
            <div class="page-subtitle">ติดตามงวดผ่อนลูกค้าที่ซื้อตรง · ${plans.length} สัญญา</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="remind-all-btn">📱 ทวงทั้งหมด</button>
            <button class="btn btn-primary" id="add-plan-btn">+ สัญญาใหม่</button>
          </div>
        </div>
        </section>

        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px">
          ${sc('⚠️ ค้างชำระ', overdue + ' สัญญา', 'var(--danger)')}
          ${sc('💳 ปกติ', current + ' สัญญา', 'var(--primary)')}
          ${sc('✅ ปิดบัญชี', completed + ' สัญญา', 'var(--success)')}
          ${sc('💰 ยอดค้างรวม', '฿' + totalBal.toLocaleString(), 'var(--warning)')}
        </div>

        <div style="display:flex;gap:6px;margin-bottom:14px">${filterBtns}</div>

        <div style="display:flex;flex-direction:column;gap:8px">
          ${rows.map(p => planCard(p)).join('')}
          ${rows.length === 0 ? '<div style="text-align:center;padding:30px;color:var(--text-muted)">ไม่พบรายการ</div>' : ''}
        </div>
      </div>`

    container.querySelectorAll('.stat-btn').forEach(b => b.addEventListener('click', () => { filterStatus = b.dataset.s; render() }))

    container.querySelectorAll('.remind-btn').forEach(b => b.addEventListener('click', async () => {
      const p = plans.find(x => x.id === b.dataset.id)
      if (!p) return
      // เดิมอ้างว่าส่ง SMS/LINE ให้ลูกค้าโดยตรง แต่ notifyInstallment() สร้างแค่การแจ้งเตือนภายในให้พนักงาน
      // ไม่มีการส่งถึงลูกค้าเลย แก้ให้ส่ง SMS จริงถ้ามีเบอร์โทร (LINE ที่เชื่อมจริงเป็น broadcast ทั้งฐานลูกค้า
      // เท่านั้น ส่งเจาะรายบุคคลไม่ได้ จึงไม่ใช้)
      await notifyInstallment(
        '📱 ทวงถามลูกค้าค้างชำระ: ' + p.customer,
        p.customer + ' (' + p.model + ') ค้างชำระ ' + deriveOverdueDays(p) + ' วัน · ผ่อน ' + (p.monthly || 0).toLocaleString() + ' บ./เดือน · สัญญา ' + p.id
      )
      if (p.phone) {
        try {
          const ch = await sendToCustomer(p.phone, `LAMOM แจ้งคุณ${stripTitle(p.customer)}: ค้างชำระค่างวด ${p.model} มา ${deriveOverdueDays(p)} วัน กรุณาชำระ ${(p.monthly||0).toLocaleString()} บาทโดยเร็ว`, await loadContactPrefs()) // (v1.0.1357) ผูก LINE แล้ว = LINE
          showToast('📱 ส่ง ' + ch + ' ทวงถาม ' + p.customer + ' แล้ว', 'success')
        } catch { showToast('⚠️ ส่งข้อความให้ ' + p.customer + ' ไม่สำเร็จ', 'error') }
      } else {
        showToast('⚠️ ' + p.customer + ' ไม่มีเบอร์โทรในระบบ — แจ้งพนักงานให้ติดตามแทน', 'error')
      }
    }))

    // (v1.0.3287) เดิมกดแล้วนับงวดเลยโดยไม่ลงยอดรับเงินประจำวัน · รับที่จุดรับเงิน แล้วเลื่อนงวดให้เอง
    bindEdit(container, PLAN_FORM, plans, loadData)
    container.querySelectorAll('.pay-btn').forEach(b => b.addEventListener('click', () => navigate('/finance/cashier?pay=inst:' + b.dataset.id)))

    document.getElementById('remind-all-btn')?.addEventListener('click', async () => {
      const overduePlans = plans.filter(p => deriveStatus(p) === 'overdue')
      if (!overduePlans.length) { showToast('ไม่มีรายการค้างชำระ', 'info'); return }
      // (v1.0.1273) เดิมกดแล้วส่ง SMS ทวงทุกคนทันที ไม่ถามก่อน — ส่งแล้วเรียกคืนไม่ได้
      const nPhone = overduePlans.filter(p => p.phone).length
      const ok = await confirmDialog({ title: '📱 ส่ง SMS ทวงถามค้างชำระ', message: `ส่ง SMS จริงถึงลูกค้าค้างชำระ ${nPhone} ราย${overduePlans.length > nPhone ? ` (อีก ${overduePlans.length - nPhone} รายไม่มีเบอร์)` : ''} — ตรวจว่ายอดและจำนวนวันค้างถูกต้องก่อน ส่งแล้วเรียกคืนไม่ได้`, confirmText: nPhone ? `ส่ง ${nPhone} ราย` : 'แจ้งทีมอย่างเดียว' })
      if (!ok) return
      await notifyInstallment(
        '📱 ทวงถามลูกค้าค้างชำระทั้งหมด ' + overduePlans.length + ' ราย',
        overduePlans.map(p => p.customer + ' (ค้าง ' + deriveOverdueDays(p) + ' วัน)').join(', ')
      )
      const withPhone = overduePlans.filter(p => p.phone)
      let sent = 0
      const prefs = await loadContactPrefs()
      for (const p of withPhone) {
        try {
          await sendToCustomer(p.phone, `LAMOM แจ้งคุณ${stripTitle(p.customer)}: ค้างชำระค่างวด ${p.model} มา ${deriveOverdueDays(p)} วัน กรุณาชำระ ${(p.monthly||0).toLocaleString()} บาทโดยเร็ว`, prefs)
          sent++
        } catch {}
      }
      showToast(`📱 ส่งข้อความทวงถาม ${sent}/${overduePlans.length} รายที่ค้างชำระแล้ว${overduePlans.length > sent ? ` — ${overduePlans.length - sent} รายไม่มีเบอร์โทร/ส่งไม่สำเร็จ` : ''}`, sent ? 'success' : 'error')
    })

    document.getElementById('add-plan-btn')?.addEventListener('click', openAddForm)
  }

  function openAddForm() {
    openModal({
      title: '+ สัญญาผ่อนใหม่',
      size: 'md',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="ip-customer" placeholder="ชื่อ-นามสกุล"></div>
          <div class="input-group"><label class="input-label">เบอร์โทร (สำหรับส่ง SMS ทวงถาม)</label><input class="input" id="ip-phone" placeholder="08xxxxxxxx"></div>
          <div class="input-group" style="grid-column:1/-1"><label class="input-label">รุ่นรถ *</label><input class="input" id="ip-model" placeholder="เช่น DEEPAL S07"></div>
          <div class="input-group"><label class="input-label">ราคารวม (บาท) *</label><input type="number" class="input" id="ip-total" placeholder="0"></div>
          <div class="input-group"><label class="input-label">จำนวนงวดทั้งหมด *</label><input type="number" class="input" id="ip-totalinst" placeholder="36"></div>
          <div class="input-group"><label class="input-label">ผ่อนต่อเดือน (บาท) *</label><input type="number" class="input" id="ip-monthly" placeholder="0"></div>
          <div class="input-group"><label class="input-label">งวดถัดไป</label><input type="date" class="input" id="ip-nextdate" value="${todayBangkok()}"></div>
        </div>
      `,
      async onConfirm() {
        const customer = document.getElementById('ip-customer')?.value?.trim()
        const phone = document.getElementById('ip-phone')?.value?.trim() || ''
        const model = document.getElementById('ip-model')?.value?.trim()
        const total = +document.getElementById('ip-total')?.value || 0
        const totalInst = +document.getElementById('ip-totalinst')?.value || 0
        const monthly = +document.getElementById('ip-monthly')?.value || 0
        if (!customer) { showToast('❗ กรุณากรอกชื่อลูกค้า', 'error'); return false }
        if (!model) { showToast('❗ กรุณากรอกรุ่นรถ', 'error'); return false }
        if (total <= 0 || totalInst <= 0 || monthly <= 0) { showToast('❗ กรุณากรอกยอดเงิน/จำนวนงวดให้ครบ', 'error'); return false }
        try {
          await createDoc('installment_plans', {
            customer, phone, model, total, totalInst, monthly,
            paid: 0, overdue: 0, status: 'current',
            nextDate: document.getElementById('ip-nextdate')?.value || todayBangkok(),
            paidHistory: [],
            companyId: myEffectiveCompanyId(),
          })
          showToast('✅ สร้างสัญญาผ่อนใหม่แล้ว', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  function sc(l, v, c) {
    return `<div class="card" style="padding:14px 16px">
      <div style="font-size:0.72rem;color:var(--text-muted)">${l}</div>
      <div style="font-size:1.1rem;font-weight:900;color:${c};margin-top:2px">${v}</div>
    </div>`
  }

  await loadData()
}
