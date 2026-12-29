/**
 * Trade-In — รับเทิร์นรถเก่า
 * Route: /dms/tradein
 */
import { editBtn, bindEdit, openRecord } from '../../utils/recordForm.js'
import { tradeHeld, tradeTodo, heldDays, TRADE_STEPS } from '../../utils/tradeClear.js'
import { pastOffers } from '../../utils/oldCarAsk.js'
import { keepOpt } from '../../utils/keepOpt.js'
import { saveOrAsk, ASKED_TEXT } from '../../utils/askManager.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { sellerView } from '../../utils/sellerView.js'
import { visibleTradeIns } from '../../utils/tradeInOwner.js'
import { listLive, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { sameUsed, usedFromTrade } from '../../utils/usedTrade.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'

// (v1.0.522) ยอดสุทธิที่ร้านต้องจ่ายลูกค้าจริง = ราคาเสนอ - ยอดหนี้ค้างชำระที่ร้านต้องช่วยเคลียร์ให้ก่อน
// (ปกติร้านโอนตรงไปปิดยอดกับไฟแนนซ์เดิมของลูกค้า ไม่ใช่จ่ายเงินสดเต็มราคาเสนอให้ลูกค้าถือ)
function netPayout(t) { return Math.max((t.offerPrice || 0) - (t.outstandingLoan || 0), 0) }

// checklist เก็บ true = ผ่าน/ปกติ, false = มีปัญหา — คืนรายชื่อจุดที่ติ๊ก "มีปัญหา" ไว้แสดงเตือนบนการ์ด
function checklistIssues(t) {
  const cl = t.checklist || {}
  return CHECKLIST_ITEMS.filter(([k]) => cl[k] === false).map(([, label]) => label.replace(/^\S+\s/, ''))
}

const TRADEIN_STATUS = {
  appraisal: { label: 'รอประเมิน', color: 'secondary', icon: '🔍' },
  offered:   { label: 'เสนอราคาแล้ว', color: 'primary', icon: '💰' },
  accepted:  { label: 'ลูกค้าตกลง', color: 'success', icon: '✅' },
  received:  { label: 'รับรถแล้ว', color: 'warning', icon: '🚗' },
  sold:      { label: 'ขายต่อแล้ว', color: 'success', icon: '🏁' },
  declined:  { label: 'ลูกค้าปฏิเสธ', color: 'danger', icon: '❌' },
}

// (v1.0.3279) เดิมราคาเสนอ = ราคาตลาด × ตัวคูณเกรด (0.92/0.82/0.70) ที่ระบบคิดเอง และแก้ไม่ได้ — ตอนนี้คนประเมินใส่ราคาเสนอเอง
const CONDITION_GRADES = {
  A: { label: 'A — สภาพดีมาก' },
  B: { label: 'B — สภาพดี' },
  C: { label: 'C — พอใช้' },
  D: { label: 'D — ต้องซ่อมเยอะ' },
}

const NEXT = { appraisal: 'offered', offered: 'accepted', accepted: 'received', received: 'sold' }

// (v1.0.522) เดิมประเมินสภาพรถแค่ตัวคูณเกรด A-D ตัวเดียว ไม่มี checklist จริง และไม่มีช่องยอดหนี้ค้างชำระ
// (ไฟแนนซ์/เช่าซื้อที่ยังผ่อนไม่หมด) ทั้งที่รถเทิร์นส่วนใหญ่ในไทยยังมีภาระผ่อนค้างอยู่จริง — ถ้าไม่เคลียร์ยอดนี้
// ก่อนขายต่อ ร้านมีความเสี่ยงทางการเงิน/กฎหมายจริง เพิ่ม checklist สภาพ 5 จุด + ช่องยอดหนี้ค้างชำระ
const CHECKLIST_ITEMS = [
  ['exterior', '🚗 ตัวถัง/สี'], ['interior', '💺 ภายใน'], ['mechanical', '🔧 เครื่องยนต์/ระบบ'],
  ['tires', '🛞 ยาง/ช่วงล่าง'], ['documents', '📄 เอกสาร/เล่มทะเบียนครบ'],
]

const TRADE_FORM = {
  col: 'trade_ins', nameOf: t => `${t.oldCar || 'รถเทิร์น'} ${t.customer || ''}`, keep: t => ['received', 'sold'].includes(t.status) ? 'รับรถเข้าร้านแล้ว จึงลบไม่ได้' : '',
  formValue: t => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v === '—' ? '' : v])),
  fields: [{ key: 'customer', label: 'ลูกค้า', required: true }, { key: 'oldCar', label: 'รถที่นำมาเทิร์น', required: true }, { key: 'plate', label: 'ทะเบียน' }, { key: 'mileage', label: 'เลขไมล์', type: 'number' }, { key: 'newCar', label: 'ซื้อรถรุ่น' }, { key: 'outstandingLoan', label: 'หนี้ค้างไฟแนนซ์ (บาท)', type: 'number' }],
}

// (v1.0.3356) หลังรับรถ: ปิดหนี้ เล่มทะเบียน ชุดโอน บันทึกที่เดียว
const CLEAR_FORM = {
  icon: '📋', editText: 'เคลียร์รถเทิร์น', col: 'trade_ins', step: true, nameOf: t => t.oldCar,
  detail: t => `<div style="font-size:0.82rem;color:var(--text-muted);margin-bottom:12px">${escHtml([t.oldCar, t.plate, t.customer].filter(x => x && x !== '—').join(' · '))}<br>ใส่เฉพาะเรื่องที่ทำแล้ว ที่เหลือเว้นว่างไว้</div>`,
  fields: [
    { key: 'receivedDate', label: 'วันที่รับรถ', type: 'date' }, { key: 'payoffPaidDate', label: 'วันที่ปิดหนี้กับไฟแนนซ์เดิม', type: 'date' }, { key: 'payoffPaid', label: 'โอนปิดหนี้จริง (บาท)', type: 'number' },
    { key: 'payoffRef', label: 'เลขที่โอนหรือเลขที่ใบเสร็จ' }, { key: 'bookDate', label: 'วันที่ได้เล่มทะเบียน', type: 'date' }, { key: 'transferDate', label: 'วันที่ได้ชุดโอนหรือโอนชื่อ', type: 'date' },
  ],
  formValue: t => ({ receivedDate: t.receivedDate, payoffPaidDate: t.payoffPaidDate, payoffPaid: t.payoffPaid ?? (t.outstandingLoan || ''), payoffRef: t.payoffRef, bookDate: t.bookDate, transferDate: t.transferDate }),
  check: row => ['receivedDate', 'payoffPaidDate', 'bookDate', 'transferDate'].some(k => row[k] > todayBangkok()) ? 'วันที่ต้องไม่เกินวันนี้' : row.payoffPaidDate && !(row.payoffPaid > 0) ? 'ใส่ยอดที่โอนปิดหนี้จริง' : '',
  toSave: row => ({ ...row, payoffPaid: row.payoffPaidDate ? row.payoffPaid : null }),
}
const clearHtml = t => {
  if (!tradeHeld(t)) return ''
  const todo = tradeTodo(t), d = heldDays(t, todayBangkok()), risk = t.status === 'sold' && todo.length
  if (!todo.length) return t.receivedDate ? '<div style="font-size:0.72rem;color:var(--success);margin-bottom:6px">✅ เอกสารและหนี้เรียบร้อย พร้อมขายต่อ</div>' : ''
  return `<div style="font-size:0.75rem;color:var(--${risk || todo.includes('payoff') ? 'danger' : 'warning'});margin-bottom:6px">${risk ? '🚨 ขายต่อไปแล้ว แต่' : '⏳ '}ยังไม่ได้บันทึก: ${todo.map(k => TRADE_STEPS[k]).join(' · ')}${d != null ? ` (รับรถมา ${d} วัน)` : ''}</div>`
}

export default async function TradeInPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let items = []
  let statusFilter = 'all'
  let loading = true

  async function loadData() {
    loading = true
    try {
      const f = companyScopeFilters()
      // เซลส์เห็นเฉพาะรถของลูกค้าตัวเอง · ตำแหน่งอื่นไม่ต้องโหลดรายชื่อลูกค้าเพิ่ม
      const isSales = (getState('role') || getState('user')?.role) === 'sales'
      const [rows, custs, see] = await Promise.all([listLive('trade_ins', f, 'date', 'desc', 2000), isSales ? listLive('customers', f, 'createdAt', 'desc', 5000) : [], sellerView()])
      items = visibleTradeIns(rows, custs, c => see(c.assignedTo, c))
    } catch (e) { items = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  // (v1.0.2377) รถเทิร์นที่บันทึกผ่าน LAMI/LINE มีแค่ราคา (ไม่มีเลขไมล์/ทะเบียน/เกรด) — เดิมหน้านี้พังทั้งหน้า
  const has = v => v != null && !/^[\s—\-]*$/.test(String(v))

  // (v1.0.2958) รับรถแล้ว → เข้าหน้ารถมือสองให้เลย ไม่ต้องกรอกซ้ำ
  async function addUsedCar(t) {
    try {
      const rows = await listLive('used_cars', [], 'date', 'desc', 1000)
      if (rows.some(u => sameUsed(t, u))) return ''
      const data = usedFromTrade(t, todayBangkok())
      if (!data) return ' · ยังไม่รู้รุ่นรถ เพิ่มเองที่หน้ารถมือสอง'
      await createDoc('used_cars', { ...data, companyId: t.companyId ?? myEffectiveCompanyId() ?? null })
      return ' · เข้าหน้ารถมือสองแล้ว รอตั้งราคาขาย'
    } catch { return ' · เพิ่มเข้าหน้ารถมือสองไม่สำเร็จ เพิ่มเองได้' }
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = items.filter(t => statusFilter === 'all' || t.status === statusFilter)
    const active = items.filter(t => !['sold','declined'].includes(t.status)).length
    // (v1.0.522) เดิมรวมยอด "มูลค่ารับเทิร์น" จากราคาเสนอเต็ม (offerPrice) ไม่หักหนี้ค้างชำระ ทำให้ตัวเลขไม่ใช่
    // เงินสดที่ร้านต้องจ่ายจริง — เปลี่ยนเป็นยอดสุทธิ (netPayout = offerPrice - outstandingLoan) แทน
    const totalOffered = items.filter(t => ['accepted','received','sold'].includes(t.status)).reduce((a, t) => a + netPayout(t), 0)
    const totalLoans = items.filter(t => t.status !== 'declined' && !t.payoffPaidDate && (t.status !== 'sold' || t.receivedDate)).reduce((a, t) => a + (t.outstandingLoan || 0), 0)
    const conversionRate = Math.round(items.filter(t => ['accepted','received','sold'].includes(t.status)).length / items.filter(t => t.status !== 'appraisal').length * 100) || 0

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🔄 รถเทิร์น</div>
            <div class="page-subtitle">รับเทิร์นรถเก่า — ประเมิน เสนอราคา รับรถ</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-ti-btn">+ ประเมินรถเทิร์น</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(5,1fr);margin-bottom:16px">
          ${kpi('🔄 กำลังดำเนินการ', active, 'primary')}
          ${kpi('💰 มูลค่ารับเทิร์นสุทธิ', formatCurrency(totalOffered), 'warning')}
          ${kpi('🏦 หนี้ค้างชำระรวม', formatCurrency(totalLoans), totalLoans > 0 ? 'danger' : 'secondary')}
          ${kpi('📊 อัตราปิดดีล', conversionRate + '%', conversionRate >= 60 ? 'success' : 'warning')}
          ${kpi('📋 ทั้งหมด', items.length, 'secondary')}
        </div>

        <!-- Status filter -->
        <div style="display:flex;gap:4px;margin-bottom:12px;flex-wrap:wrap">
          <button class="btn btn-xs ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
          ${Object.entries(TRADEIN_STATUS).map(([k,v]) => `<button class="btn btn-xs ${statusFilter===k?'btn-'+v.color:'btn-secondary'} sf-btn" data-s="${k}">${v.icon} ${v.label}</button>`).join('')}
        </div>

        <div style="display:flex;flex-direction:column;gap:10px">
          ${list.map(t => {
            const ts = TRADEIN_STATUS[t.status]
            const next = NEXT[t.status]
            return `<div class="card" style="padding:13px 14px;--tone:var(--${ts?.color ?? 'secondary'})">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:6px">
                <div>
                  <div style="font-weight:700;font-size:0.88rem">${escHtml(has(t.oldCar) ? t.oldCar : 'รถเทิร์น (ยังไม่ระบุรุ่น)')}${has(t.plate) ? ` <span style="font-size:0.7rem;color:var(--text-muted)">(${escHtml(t.plate)})</span>` : ''}</div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">${[has(t.customer) ? '👤 ' + escHtml(t.customer) : '', Number(t.mileage) > 0 ? '🛣 ' + Number(t.mileage).toLocaleString('th-TH') + ' km' : '', has(t.grade) ? 'เกรด ' + escHtml(t.grade) : ''].filter(Boolean).join(' · ')}</div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">${[has(t.newCar) ? '🚗 เทิร์นเพื่อซื้อ: ' + escHtml(t.newCar) : '', t.date ? formatDate(t.date) : ''].filter(Boolean).join(' · ')}</div>
                  ${t.via === 'service' ? `<div style="font-size:0.68rem;color:var(--info);overflow-wrap:anywhere">🔧 มาจากศูนย์บริการ · ${escHtml(t.note || '')}</div>` : ''}
                  ${t.via === 'lead-form' ? `<div style="font-size:0.68rem;color:var(--info)">🌐 ลูกค้ากรอกเองในฟอร์มออนไลน์${t.stillFinanced ? ' · ยังผ่อนไม่หมด ถามยอดปิดบัญชี' : ''} — ขอรูปรถทาง LINE แล้วประเมิน</div>` : ''}
                  ${t.accidentHistory ? `<div style="font-size:0.68rem;color:var(--danger);font-weight:700">⚠️ มีประวัติอุบัติเหตุ</div>` : ''}
                  ${checklistIssues(t).length ? `<div style="font-size:0.68rem;color:var(--warning)">🔍 มีปัญหา: ${checklistIssues(t).join(', ')}</div>` : ''}
                </div>
                <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
                  <span class="badge badge-${ts?.color ?? 'secondary'}" style="font-size:0.63rem">${ts?.icon ?? ''} ${ts?.label ?? '-'}</span>
                  ${Number(t.marketPrice) > 0 ? `<div style="font-size:0.7rem;color:var(--text-muted)">ตลาด ${formatCurrency(t.marketPrice)}</div>` : ''}
                  <div style="font-size:0.85rem;font-weight:700;color:var(--success)">${Number(t.offerPrice) > 0 ? `เสนอ ${formatCurrency(t.offerPrice)}` : "ยังไม่ให้ราคา"}</div>
                  ${t.payoffPaidDate ? `<div style="font-size:0.68rem;color:var(--success)">✅ ปิดหนี้แล้ว ${formatDate(t.payoffPaidDate)}</div>` : ''}${t.outstandingLoan > 0 && !t.payoffPaidDate ? `<div style="font-size:0.68rem;color:var(--danger)">🏦 หนี้ค้าง ${formatCurrency(t.outstandingLoan)}${t.payoffUntil ? ` <span style="white-space:nowrap;${t.payoffUntil < todayBangkok() ? 'font-weight:700' : ''}">${t.payoffUntil < todayBangkok() ? '⚠️ ยอดปิดหมดอายุ' : 'ใช้ได้ถึง'} ${formatDate(t.payoffUntil)}</span>` : ''}</div><div style="font-size:0.78rem;font-weight:800;color:var(--accent)">สุทธิ ${formatCurrency(netPayout(t))}</div>` : ''}
                </div>
              </div>
              ${clearHtml(t)}
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                ${tradeHeld(t) ? `<button class="btn btn-xs btn-${tradeTodo(t).length ? 'primary' : 'secondary'} clear-btn mgr-only" data-id="${t.id}">📋 เคลียร์รถ</button>` : ''}
                ${next ? `<button class="btn btn-xs btn-${TRADEIN_STATUS[next]?.color ?? 'secondary'} next-btn mgr-only" data-id="${t.id}">${TRADEIN_STATUS[next]?.icon ?? ''} → ${TRADEIN_STATUS[next]?.label ?? '-'}</button>` : ''}
                ${t.status === 'offered' ? `<button class="btn btn-xs btn-danger decline-btn mgr-only" data-id="${t.id}">❌ ปฏิเสธ</button>` : ''}
                ${['appraisal', 'offered'].includes(t.status) ? `<button class="btn btn-xs btn-secondary regrade-btn mgr-only" data-id="${t.id}">🔍 ประเมินใหม่</button>` : ''}<span class="mgr-only">${editBtn(t.id)}</span>
              </div>
            </div>`
          }).join('')}
        </div>
      </div>
    `

    container.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    bindEdit(container, TRADE_FORM, items, loadData)
    container.querySelectorAll('.clear-btn').forEach(b => b.addEventListener('click', () => { const t = items.find(x => x.id === b.dataset.id); if (t) openRecord(CLEAR_FORM, t, { reload: loadData }) }))
    container.querySelectorAll('.next-btn').forEach(b => b.addEventListener('click', async () => {
      const t = items.find(x => x.id === b.dataset.id)
      if (!t) return
      if (t.status === 'appraisal' && !(Number(t.offerPrice) > 0)) return openAppraisalModal(t) // ยังไม่มีราคา = เปิดให้ใส่ก่อน
      const newStatus = NEXT[t.status]
      try {
        const how = await saveOrAsk('trade_ins', t.id, { status: newStatus, ...(newStatus === 'received' ? { receivedDate: todayBangkok() } : {}) }, { label: `รถเทิร์น ${t.oldCar || ''} ของ ${t.customer || '-'} → ${TRADEIN_STATUS[newStatus]?.label ?? newStatus}`, before: { status: t.status || '' } })
        const used = newStatus === 'received' && how !== 'asked' ? await addUsedCar(t) : ''
        showToast(how === 'asked' ? ASKED_TEXT : `${TRADEIN_STATUS[newStatus]?.icon ?? ''} ${TRADEIN_STATUS[newStatus]?.label ?? '-'}${used}`, 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.decline-btn').forEach(b => b.addEventListener('click', async () => {
      const t = items.find(x => x.id === b.dataset.id)
      if (!t) return
      try { const how = await saveOrAsk('trade_ins', t.id, { status: 'declined' }, { label: `รถเทิร์น ${t.oldCar || ''} ของ ${t.customer || '-'} → ไม่ขายแล้ว`, before: { status: t.status || '' } }); if (how === 'asked') showToast(ASKED_TEXT, 'success'); await loadData() }
      catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.regrade-btn').forEach(b => b.addEventListener('click', () => {
      const t = items.find(x => x.id === b.dataset.id); if (t) openAppraisalModal(t)
    }))
    document.getElementById('add-ti-btn')?.addEventListener('click', () => openAppraisalModal())
  }

  function openAppraisalModal(t = null, pre = {}) {
    const modal = openModal({
      title: t ? '🔍 ประเมินใหม่: ' + escHtml(t.oldCar) : '+ ประเมินรถเทิร์น',
      size: 'md',
      body: `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:12px">
        <div style="grid-column:1/-1">
          <button type="button" class="btn btn-secondary btn-sm" id="ti-ai-btn" style="max-width:100%;white-space:normal">📷 ให้ AI ดูรูปรถ</button>
          <div style="font-size:0.7rem;color:var(--text-muted);margin-top:4px">เลือกรูปรอบคัน + หน้าปัดเลขไมล์ ได้สูงสุด 4 รูป · AI เติมรุ่น ไมล์ เกรด และช่วงราคาคร่าวๆ ให้</div>
          <div id="ti-ai-out"></div>
        </div>
        <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="ti-name" value="${escHtml(t?.customer||pre.name||'')}"></div>
        <div class="input-group"><label class="input-label">รถเก่า (ยี่ห้อ รุ่น ปี)</label><input class="input" id="ti-car" value="${escHtml(t?.oldCar||'')}" placeholder="Toyota Camry 2018"></div>
        <div class="input-group"><label class="input-label">ทะเบียน</label><input class="input" id="ti-plate" value="${escHtml(t?.plate||'')}"></div>
        <div class="input-group"><label class="input-label">เลขไมล์ (km)</label><input class="input" type="number" id="ti-mileage" value="${__escA(t?.mileage||0)}"></div>
        <div class="input-group"><label class="input-label">ราคาตลาด (บาท)</label><input class="input" type="number" id="ti-market" value="${__escA(t?.marketPrice||0)}"></div>
        <div class="input-group"><label class="input-label">เกรดสภาพ</label>
          <select class="input" id="ti-grade"><option value="">ยังไม่ให้เกรด</option>${keepOpt(t?.grade, Object.keys(CONDITION_GRADES))}${Object.entries(CONDITION_GRADES).map(([k,v])=>`<option value="${__escA(k)}" ${t?.grade===k?'selected':''}>${v.label}</option>`).join('')}</select>
        </div>
        <div class="input-group" style="grid-column:1/-1"><label class="input-label">💰 ราคาที่เสนอรับ (บาท)</label><input class="input" type="number" min="0" id="ti-offer" value="${__escA(t?.offerPrice || '')}" placeholder="ยังไม่ตกลงราคา เว้นว่างไว้ก่อนได้">
          <div id="ti-offer-hint" style="font-size:0.75rem;color:var(--text-muted);margin-top:4px;line-height:1.5"></div></div>
        <div class="input-group" style="grid-column:1/-1"><label class="input-label">รถใหม่ที่สนใจ</label><input class="input" id="ti-newcar" value="${escHtml(t?.newCar||pre.car||'')}"></div>
        <div class="input-group"><label class="input-label">🏦 ยอดหนี้ค้างชำระ (บาท)</label><input class="input" type="number" id="ti-loan" value="${__escA(t?.outstandingLoan||0)}" placeholder="0 ถ้าไม่มีภาระผ่อน"></div>
        <label style="display:flex;align-items:center;gap:8px;font-size:0.8rem;cursor:pointer;align-self:end;padding-bottom:8px">
          <input type="checkbox" id="ti-accident" ${t?.accidentHistory?'checked':''} style="accent-color:var(--danger);width:15px;height:15px"> ⚠️ มีประวัติอุบัติเหตุ
        </label>
        <div style="grid-column:1/-1">
          <label class="input-label">🔍 ตรวจสภาพ (ติ๊ก = ปกติ, ไม่ติ๊ก = มีปัญหา)</label>
          <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:4px">
            ${CHECKLIST_ITEMS.map(([k,l]) => `<label style="display:flex;align-items:center;gap:5px;font-size:0.78rem;cursor:pointer">
              <input type="checkbox" class="ti-check" data-k="${k}" ${(t?.checklist?.[k] ?? true) ? 'checked' : ''}> ${l}
            </label>`).join('')}
          </div>
        </div>
      </div>
      <p style="font-size:0.72rem;color:var(--text-muted);margin-top:8px">💡 ยอดสุทธิที่จ่ายลูกค้า = ราคาเสนอ − หนี้ค้างชำระ (ร้านโอนปิดยอดไฟแนนซ์เดิมให้ลูกค้าโดยตรง)</p>`,
      async onConfirm() {
        const name = document.getElementById('ti-name')?.value?.trim()
        if (!name) { showToast('❗ กรุณากรอกชื่อ', 'error'); return false }
        const market = parseInt(document.getElementById('ti-market')?.value) || 0
        const grade = document.getElementById('ti-grade')?.value || ''
        const offer = Math.max(0, Math.round(Number(document.getElementById('ti-offer')?.value) || 0))
        const mileage = parseInt(document.getElementById('ti-mileage')?.value) || (t?.mileage || 0)
        const outstandingLoan = parseInt(document.getElementById('ti-loan')?.value) || 0
        const accidentHistory = document.getElementById('ti-accident')?.checked || false
        const checklist = {}
        document.querySelectorAll('.ti-check').forEach(cb => { checklist[cb.dataset.k] = cb.checked })
        try {
          if (t) {
            const how = await saveOrAsk('trade_ins', t.id, { grade, marketPrice: market, offerPrice: offer, mileage, outstandingLoan, accidentHistory, checklist, status: offer ? 'offered' : 'appraisal' }, { label: `ประเมินรถเทิร์น ${t.oldCar || ''} ของ ${t.customer || '-'} ${offer ? `เสนอ ${formatCurrency(offer)}` : 'ยังไม่ให้ราคา'}`, before: { status: t.status || '', offerPrice: t.offerPrice || '' } })
            if (how === 'asked') { showToast(ASKED_TEXT, 'success'); return }
          } else {
            await createDoc('trade_ins', {
              customer:name, oldCar:document.getElementById('ti-car')?.value||'—', plate:document.getElementById('ti-plate')?.value||'—',
              mileage, grade, marketPrice:market, offerPrice:offer, outstandingLoan, accidentHistory, checklist,
              status: offer ? 'offered' : 'appraisal', newCar:document.getElementById('ti-newcar')?.value||'—', date:addDays(0),
              companyId: myEffectiveCompanyId(),
            })
          }
          showToast(!offer ? '✅ บันทึกแล้ว ยังไม่ได้ให้ราคา' : `✅ ประเมินแล้ว — เสนอ ${formatCurrency(offer)}${outstandingLoan ? ` (สุทธิ ${formatCurrency(Math.max(offer-outstandingLoan,0))})` : ''}`, 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
    const hint = () => {
      const v = id => document.getElementById(id)?.value || '', num = id => Number(v(id)) || 0, out = document.getElementById('ti-offer-hint')
      if (!out) return
      const offer = num('ti-offer'), market = num('ti-market'), loan = num('ti-loan'), past = pastOffers(items.filter(x => x.id !== t?.id), v('ti-car')).slice(0, 3)
      out.innerHTML = [offer && market && `${offer <= market ? 'ต่ำกว่า' : '⚠️ สูงกว่า'}ราคาตลาด ${formatCurrency(Math.abs(market - offer))} (${Math.round(Math.abs(market - offer) / market * 100)}%)`,
        offer && loan && (offer >= loan ? `หักหนี้แล้วลูกค้าได้ ${formatCurrency(offer - loan)}` : `⚠️ หนี้มากกว่าราคาเสนอ ${formatCurrency(loan - offer)}`),
        past.length && `ร้านเคยเสนอรุ่นนี้: ${past.map(p => `${escHtml(p.oldCar)} ${formatCurrency(p.offerPrice)}${p.grade && p.grade !== '-' ? ` เกรด ${escHtml(p.grade)}` : ''}`).join(' · ')}`].filter(Boolean).join('<br>')
    }
    ;['ti-offer', 'ti-market', 'ti-loan', 'ti-car'].forEach(id => document.getElementById(id)?.addEventListener('input', hint)); hint()
    modal?.el?.querySelector('#ti-ai-btn')?.addEventListener('click', e => aiFromPhotos(e.currentTarget))
  }

  // (v1.0.1232) AI ดูรูปรถเทิร์น → เติมรุ่น/ปี/ไมล์/เกรด/ราคาตลาดคร่าวๆ (เฉพาะช่องที่ยังว่าง) + รายการที่ต้องตรวจจริง
  async function aiFromPhotos(btn) {
    const files = await new Promise(resolve => {
      const inp = document.createElement('input')
      inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true; inp.style.display = 'none'
      inp.addEventListener('change', () => { resolve([...(inp.files || [])].slice(0, 4)); inp.remove() })
      document.body.appendChild(inp); inp.click()
    })
    if (!files.length) return
    const out = document.getElementById('ti-ai-out')
    const label = btn.innerHTML
    btn.disabled = true; btn.innerHTML = '⏳ AI กำลังดูรูป...'
    try {
      const [{ imageToJpegBase64 }, ai, { TRADEIN_PROMPT, parseTradeInReply, midPrice, fitImages }] = await Promise.all([import('../../utils/idCardScan.js'), import('../../utils/ai.js'), import('../../utils/tradeInAi.js')])
      if (!ai.isAiEnabled()) { showToast('ต้องล็อกอินด้วยบัญชีจริงเพื่อใช้ AI', 'warning'); return }
      // ย่อ (ด้านยาว 1024px — อ่านเลขไมล์ได้ชัดขึ้น) ให้ส่งได้หลายรูปภายในขนาดที่ตัวกลาง AI รับ
      const all = []
      for (const f of files) all.push(await imageToJpegBase64(f, 1024, 0.8))
      const imgs = fitImages(all)
      if (!imgs.length) { showToast('รูปใหญ่เกินไป ลองเลือกรูปน้อยลง', 'error'); return }
      if (imgs.length < all.length) showToast(`ใช้ ${imgs.length} รูปแรก (ขนาดรวมเกิน)`, 'warning')
      const r = parseTradeInReply(await ai.analyzeTradeInPhotos(imgs, TRADEIN_PROMPT))
      if (!r) { showToast('AI อ่านรูปไม่ได้ ลองถ่ายให้เห็นทั้งคันชัดๆ', 'error'); return }
      const set = (id, v, onlyEmpty = true) => { const el = document.getElementById(id); if (el && v != null && v !== '' && (!onlyEmpty || !el.value || el.value === '0' || el.value === '—')) el.value = v }
      set('ti-car', r.car); set('ti-mileage', r.mileage); set('ti-market', midPrice(r))
      if (r.grade) set('ti-grade', r.grade, false)
      document.getElementById('ti-car')?.dispatchEvent(new Event('input'))
      const li = a => a.map(x => `<li>${escHtml(x)}</li>`).join('')
      if (out) out.innerHTML = `<div style="margin-top:8px;padding:10px 12px;border-radius:10px;background:var(--surface-2);font-size:0.8rem;line-height:1.5">
        <div><b>🤖 AI ประเมินเบื้องต้น</b> (ความมั่นใจ: ${{ low: 'ต่ำ', medium: 'กลาง', high: 'สูง' }[r.confidence]})</div>
        ${r.low && r.high ? `<div>💰 ราคาตลาดคร่าวๆ <b>${formatCurrency(r.low)} – ${formatCurrency(r.high)}</b></div>` : '<div>💰 AI ไม่กล้าให้ช่วงราคา — ใส่ราคาตลาดเอง</div>'}
        ${r.issues.length ? `<div style="margin-top:4px">⚠️ เห็นจากรูป:</div><ul style="margin:2px 0 0 18px;padding:0">${li(r.issues)}</ul>` : ''}
        ${r.checks.length ? `<div style="margin-top:4px">🔍 ต้องตรวจจริงก่อนเสนอ:</div><ul style="margin:2px 0 0 18px;padding:0">${li(r.checks)}</ul>` : ''}
        <div style="margin-top:6px;color:var(--warning)">ตัวเลขนี้เป็นแค่ช่วงเบื้องต้น AI ไม่มีราคาตลาดจริง · เช็กกับเต็นท์/คนประเมินก่อนเสนอลูกค้าทุกครั้ง</div>
      </div>`
      showToast('เติมข้อมูลจากรูปแล้ว ตรวจทานก่อนบันทึก', 'success')
    } catch (e) { showToast((await import('../../utils/ai.js')).aiErrorText?.(e) || 'AI ดูรูปไม่สำเร็จ', 'error') }
    finally { btn.disabled = false; btn.innerHTML = label }
  }

  await loadData()
  // (v1.0.1548) เปิดจาก LAMI "สมชายมีรถเก่ามาเทิร์น" → /dms/tradein?new=1&name=…&car=… เปิดฟอร์มพร้อมชื่อ
  try {
    const qp = new URLSearchParams(location.search)
    if (qp.get('new') === '1' && container.__routerGen === myGen) {
      openAppraisalModal(null, { name: (qp.get('name') || '').slice(0, 80), car: (qp.get('car') || '').slice(0, 80) })
      history.replaceState(history.state, '', location.pathname)
    }
  } catch { /* ข้าม */ }
}
