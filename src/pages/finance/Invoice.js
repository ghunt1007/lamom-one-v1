import { keepOpt } from '../../utils/keepOpt.js'
import { mineRows } from '../../utils/sellerView.js'
import { UNKNOWN_STATUS } from '../../utils/unknownStatus.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { listDocs, listAllDocs, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { isDelivered } from '../../utils/bookingStatus.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { renderKeepFocus } from '../../utils/keepFocus.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { nextDocNo } from '../../utils/nextDocNo.js'
import { calcDoc, printFinanceDoc } from '../../utils/financeDocs.js'

const DOC_TYPES = {
  quotation:    { label: 'ใบเสนอราคา', short: 'QT', color: 'primary' },
  invoice:      { label: 'ใบแจ้งหนี้', short: 'INV', color: 'warning' },
  receipt:      { label: 'ใบเสร็จ', short: 'REC', color: 'success' },
  tax_invoice:  { label: 'ใบกำกับภาษี', short: 'TAX', color: 'accent' },
  credit_note:  { label: 'ใบลดหนี้', short: 'CN', color: 'danger' },
}

const DOC_STATUS = {
  draft:    { label: 'ฉบับร่าง', color: 'primary' },
  sent:     { label: 'ส่งแล้ว', color: 'primary' },
  paid:     { label: 'ชำระแล้ว', color: 'success' },
  overdue:  { label: 'เกินกำหนด', color: 'danger' },
  cancelled:{ label: 'ยกเลิก', color: 'danger' },
}

const PAY_ROLES = ['finance', 'manager', 'owner', 'admin']

export default async function InvoicePage(container) {
  const myGen = container.__routerGen
  seedDemoData()
  const me = getState('user') || {}
  // เดิมพนักงานคนไหนก็กด "รับชำระ" ปิดยอดค้างรับได้เลย (ไม่มีการเช็คสิทธิ์ในหน้าจอ ตกอยู่ใต้ Firestore Rules
  // แบบเปิดกว้าง isStaff()) แก้ Rules ให้จำกัดจริงแล้ว (เฉพาะการเงิน/ผู้จัดการ) ตรงนี้แค่ซ่อนปุ่มเป็นชั้นป้องกันซ้อน
  const canPay = PAY_ROLES.includes(getState('role') || me.role || 'staff')

  let docs = []
  let bookingDocs = []
  let typeFilter = 'all'
  let statusFilter = 'all'
  let search = ''
  let loading = true

  async function loadData() {
    loading = true
    try {
      docs = await listDocs('invoices', companyScopeFilters(), 'date', 'desc', 500)
      // (v1.0.1112) เดิมเอาใบจองที่ยังไม่ส่งมอบมาทำเป็น "ใบแจ้งหนี้" ครบกำหนด 15 วันหลังจอง → ขึ้น "เกินกำหนด" เป็นล้าน
      // ทั้งที่ลูกค้ายังไม่ต้องจ่าย (จ่ายตอนรับรถ/ไฟแนนซ์โอน) และบวก VAT 7% ซ้ำบนราคารถที่รวม VAT แล้ว
      // → แสดงเฉพาะรถที่ส่งมอบ/ตัดตัวเลขแล้ว (ขายจบแล้ว) เป็น "ชำระแล้ว" และถอด VAT ออกจากราคาก่อน
      const bookings = await mineRows(listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc'), 'salesName')
      const billable = bookings.filter(b => b && !b.deleted && isDelivered(b))
      bookingDocs = billable.map((b, i) => {
        // (v1.0.2460) ไม่มีเลขใบจอง: ใช้ปีของวันขาย (ไม่ใช่ปีปัจจุบัน — ขึ้นปีใหม่แล้วรถปีก่อนเคยกลายเป็น INV-ปีใหม่) + ท้าย id (เลขคงที่ ไม่เลื่อนตามลำดับรายการ)
        const no = 'INV-' + (b.bookingNo || ((String(b.cutDate || b.actualDeliveryDate || b.bookingDate || '').slice(0, 4) || todayBangkok().slice(0, 4)) + '-' + String(b.id || i + 1).slice(-5).toUpperCase()))
        const gross = Number(b.salePrice || b.price) || 0
        const price = gross / 1.07
        const status = 'paid'
        return {
          id: 'bk-' + b.id, type: 'invoice', no,
          custName: b.custName || 'ลูกค้า', custTax: b.custTax || '',
          date: String(b.cutDate || b.actualDeliveryDate || b.bookingDate || '').slice(0, 10),
          dueDate: String(b.cutDate || b.actualDeliveryDate || b.bookingDate || '').slice(0, 10),
          items: [{ desc: ((b.brand || '') + ' ' + (b.model || '') + (b.variant ? ' ' + b.variant : '')).trim() || 'รถยนต์', qty: 1, unit: 'คัน', price, vat: 7 }],
          status, grossTotal: gross, paidDate: String(b.actualDeliveryDate || b.cutDate || '').slice(0, 10), note: b.note || '', _live: true,
        }
      })
    } catch (e) { docs = []; bookingDocs = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function allDocs() { return [...docs, ...bookingDocs] }

  function getFiltered() {
    // (v1.0.1112) เดิมใช้ docs (เฉพาะที่สร้างเอง) → ยอด "ชำระแล้ว" นับรายการจากใบจองแต่ตารางไม่แสดง
    let list = allDocs()
    if (typeFilter !== 'all') list = list.filter(d => d.type === typeFilter)
    if (statusFilter !== 'all') list = list.filter(d => d.status === statusFilter)
    if (search) list = list.filter(d => (d.custName || '').includes(search) || (d.no || '').includes(search))
    return list.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
  }

  function getSummary() {
    // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
    // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
    const today = todayBangkok()
    const invoices = allDocs().filter(d => d.type === 'invoice')
    return {
      outstanding: invoices.filter(d => d.status === 'sent' && d.dueDate >= today).reduce((a, d) => a + calcDoc(d).total, 0),
      overdue: invoices.filter(d => d.status === 'sent' && d.dueDate < today).reduce((a, d) => a + calcDoc(d).total, 0),
      paid: invoices.filter(d => d.status === 'paid').reduce((a, d) => a + calcDoc(d).total, 0),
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
            <div class="page-title">🧾 Invoice & Documents</div>
            <div class="page-subtitle">ใบแจ้งหนี้ / ใบเสร็จ / ใบกำกับภาษี
              <span style="font-size:0.72rem;color:var(--success);margin-left:8px">● รวมจากใบจองจริง</span>
            </div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="inv-export">📥 ส่งออก</button>
            <button class="btn btn-primary" id="new-inv-btn">+ สร้างเอกสาร</button>
          </div>
        </div>
        </section>

        <!-- KPI -->
        <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:20px">
          ${kpi('⏳ รอชำระ', formatCurrency(s.outstanding), 'warning')}
          ${kpi('⚠️ เกินกำหนด', formatCurrency(s.overdue), 'danger')}
          ${kpi('✅ ชำระแล้ว', formatCurrency(s.paid), 'success')}
        </div>

        <!-- Filters -->
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px;align-items:center">
          <input class="input" id="inv-search" placeholder="🔍 ค้นหา..." value="${escHtml(search)}" style="width:200px">
          <div style="display:flex;gap:4px">
            <button class="btn btn-sm ${typeFilter==='all'?'btn-primary':'btn-secondary'} tf-btn" data-t="all">ทั้งหมด</button>
            ${Object.entries(DOC_TYPES).map(([k,v]) => `<button class="btn btn-sm ${typeFilter===k?'btn-primary':'btn-secondary'} tf-btn" data-t="${k}">${v.short}</button>`).join('')}
          </div>
          <div style="display:flex;gap:4px;margin-left:auto">
            ${Object.entries(DOC_STATUS).map(([k,v]) => `<button class="btn btn-sm ${statusFilter===k?'btn-primary':'btn-secondary'} sf-btn" data-s="${k}">${v.label}</button>`).join('')}
          </div>
        </div>

        <!-- Table -->
        <div class="card" style="padding:0;overflow:hidden">
          <div class="table-wrap tbl-cards-wrap"><table class="table tbl-cards">
            <thead><tr><th>เลขที่</th><th>ประเภท</th><th>ลูกค้า</th><th>วันที่</th><th>ครบกำหนด</th><th class="text-right">มูลค่า</th><th>สถานะ</th><th></th></tr></thead>
            <tbody>
              ${filtered.map(d => {
                const dt = DOC_TYPES[d.type] || UNKNOWN_STATUS
                const today = todayBangkok()
                const effStatus = d.status === 'sent' && d.dueDate < today ? 'overdue' : d.status
                const st = DOC_STATUS[effStatus] || UNKNOWN_STATUS
                const { total } = calcDoc(d)
                const isOverdue = effStatus === 'overdue'
                return `<tr class="doc-row" data-id="${d.id}" style="cursor:pointer">
                  <td style="font-family:monospace;font-size:0.8rem">${escHtml(d.no)}</td>
                  <td><span class="badge badge-${dt.color}" style="font-size:0.68rem">${dt.label}</span></td>
                  <td style="font-size:0.85rem">${escHtml(d.custName)}</td>
                  <td style="font-size:0.8rem" data-l="วันที่">${formatDate(d.date)}</td>
                  <td data-l="ครบกำหนด" style="font-size:0.8rem;color:${isOverdue?'var(--danger)':'inherit'}">${formatDate(d.dueDate)} ${isOverdue?'⚠️':''}</td>
                  <td class="text-right" style="font-weight:700">${formatCurrency(total)}</td>
                  <td><span class="badge badge-${st.color}">${st.label}</span></td>
                  <td>
                    ${!d._live && d.status !== 'paid' && d.status !== 'cancelled' && d.type === 'invoice' && canPay ? `<button class="btn btn-xs btn-success pay-btn" data-id="${d.id}">รับชำระ</button>` : ''}
                  </td>
                </tr>`
              }).join('')}
              ${!filtered.length ? `<tr><td colspan="8" style="text-align:center;padding:32px;color:var(--text-muted)">ไม่มีเอกสาร</td></tr>` : ''}
            </tbody>
          </table></div>
        </div>
      </div>
    `)

    document.getElementById('inv-search')?.addEventListener('input', e => { search = e.target.value; renderPage() })
    document.querySelectorAll('.tf-btn').forEach(b => b.addEventListener('click', () => { typeFilter = b.dataset.t; renderPage() }))
    document.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    document.getElementById('new-inv-btn')?.addEventListener('click', () => openDocForm())
    document.getElementById('inv-export')?.addEventListener('click', () => exportToExcel(filtered.map(d => { const {total,vat,subtotal}=calcDoc(d); return { เลขที่:d.no, ประเภท:(DOC_TYPES[d.type]?.label || d.type || ""), ลูกค้า:d.custName, วันที่:d.date, ครบกำหนด:d.dueDate, ก่อนVAT:subtotal, VAT:vat, รวม:total, สถานะ:(DOC_STATUS[d.status]?.label || d.status || "") } }), 'Invoices'))
    document.querySelectorAll('.doc-row').forEach(row => {
      row.addEventListener('click', e => { if (e.target.tagName === 'BUTTON') return; const d = allDocs().find(x => x.id === row.dataset.id); if (d) openDocDetail(d) })
    })
    document.querySelectorAll('.pay-btn').forEach(btn => {
      btn.addEventListener('click', async e => {
        e.stopPropagation()
        const d = allDocs().find(x => x.id === btn.dataset.id)
        if (!d || d._live) return
        try {
          await updateDocData('invoices', d.id, { status: 'paid', paidDate: todayBangkok() })
          showToast('✅ บันทึกการชำระแล้ว', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      })
    })
  }

  function openDocForm(doc = null) {
    const today = todayBangkok()
    const { el, close } = openModal({
      title: doc ? '✏️ แก้ไขเอกสาร' : '🧾 สร้างเอกสารใหม่', size: 'lg',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div class="grid-2">
          <div class="input-group"><label class="input-label">ประเภทเอกสาร</label>
            <select class="input" id="dc-type">
              ${keepOpt(doc?.type, Object.keys(DOC_TYPES))}${Object.entries(DOC_TYPES).map(([k,v]) => `<option value="${__escA(k)}" ${(doc?.type||'invoice')===k?'selected':''}>${v.label}</option>`).join('')}
            </select>
          </div>
          <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="dc-cust" value="${escHtml(doc?.custName||'')}" placeholder="ชื่อลูกค้า"></div>
        </div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">วันที่เอกสาร</label><input class="input" type="date" id="dc-date" value="${__escA(doc?.date||today)}"></div>
          <div class="input-group"><label class="input-label">ครบกำหนด</label><input class="input" type="date" id="dc-due" value="${__escA(doc?.dueDate||today)}"></div>
        </div>
        <div style="border:1px solid var(--border);border-radius:var(--radius-sm);padding:12px">
          <div style="font-weight:600;margin-bottom:8px;font-size:0.85rem">รายการสินค้า/บริการ</div>
          <div id="dc-items">
            <div style="display:grid;grid-template-columns:3fr 1fr 2fr 1fr;gap:8px;margin-bottom:8px">
              <div class="input-group" style="margin:0"><input class="input" id="item-desc-0" placeholder="รายการ" style="font-size:0.83rem"></div>
              <div class="input-group" style="margin:0"><input class="input" type="number" id="item-qty-0" value="1" style="font-size:0.83rem"></div>
              <div class="input-group" style="margin:0"><input class="input" type="number" id="item-price-0" placeholder="ราคา" style="font-size:0.83rem"></div>
              <div class="input-group" style="margin:0"><select class="input" id="item-vat-0" style="font-size:0.83rem"><option value="0">0%</option><option value="7" selected>7%</option></select></div>
            </div>
          </div>
        </div>
        <div class="input-group"><label class="input-label">หมายเหตุ</label><input class="input" id="dc-note" value="${escHtml(doc?.note||'')}" placeholder="หมายเหตุ (ถ้ามี)"></div>
      </div>`,
      footer: `<button class="btn btn-secondary" id="dc-c">ยกเลิก</button><button class="btn btn-primary" id="dc-s">💾 บันทึก</button>`
    })
    el.querySelector('#dc-c').addEventListener('click', close)
    el.querySelector('#dc-s').addEventListener('click', async (e) => {
      const custName = el.querySelector('#dc-cust').value.trim()
      if (!custName) return showToast('❗ ระบุชื่อลูกค้า', 'warning')
      const type = el.querySelector('#dc-type').value
      const types = { quotation:'QT', invoice:'INV', receipt:'REC', tax_invoice:'TAX', credit_note:'CN' }
      const no = nextDocNo(types[type], docs.map(d => d.no))
      const items = [{ desc: el.querySelector('#item-desc-0').value||'รายการ', qty: +el.querySelector('#item-qty-0').value||1, unit:'ชิ้น', price: +el.querySelector('#item-price-0').value||0, vat: +el.querySelector('#item-vat-0').value }]
      // เดิมปุ่มนี้ไม่ disable ระหว่างรอบันทึก กดซ้ำเร็วๆจะสร้างเอกสารซ้ำ 2 ใบจากคลิกครั้งเดียว
      const btn = e.currentTarget
      btn.disabled = true
      try {
        await createDoc('invoices', { type, no, custName, custTax:'', date: el.querySelector('#dc-date').value, dueDate: el.querySelector('#dc-due').value, items, status:'draft', note: el.querySelector('#dc-note').value, companyId: myEffectiveCompanyId() })
        showToast('🧾 สร้างเอกสารแล้ว', 'success'); close()
        await loadData()
      } catch (e) { btn.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function openDocDetail(d) {
    const dt = DOC_TYPES[d.type] || UNKNOWN_STATUS; const st = DOC_STATUS[d.status] || UNKNOWN_STATUS
    const { subtotal, vat, total } = calcDoc(d)
    openModal({
      title: '🧾 ' + dt.label + ' ' + escHtml(d.no), size: 'md',
      body: `<div style="display:flex;flex-direction:column;gap:12px;font-size:0.85rem">
        <div style="display:flex;gap:8px;flex-wrap:wrap"><span class="badge badge-${dt.color}">${dt.label}</span><span class="badge badge-${st.color}">${st.label}</span></div>
        <div class="grid-2"><div>👤 ${escHtml(d.custName)}</div><div>📅 ${formatDate(d.date)}</div><div>📋 ครบกำหนด: ${formatDate(d.dueDate)}</div>${d.paidDate?`<div>✅ ชำระวันที่: ${formatDate(d.paidDate)}</div>`:''}</div>
        <table class="table" style="font-size:0.8rem">
          <thead><tr><th>รายการ</th><th class="text-right">จำนวน</th><th class="text-right">ราคา/หน่วย</th><th class="text-right">VAT</th><th class="text-right">รวม</th></tr></thead>
          <tbody>${d.items.map(i=>`<tr><td>${escHtml(i.desc)}</td><td class="text-right">${i.qty}</td><td class="text-right">${formatCurrency(i.price)}</td><td class="text-right">${i.vat}%</td><td class="text-right">${formatCurrency(i.qty*i.price*(1+i.vat/100))}</td></tr>`).join('')}</tbody>
          <tfoot>
            <tr><td colspan="4" class="text-right">ยอดก่อน VAT</td><td class="text-right">${formatCurrency(subtotal)}</td></tr>
            <tr><td colspan="4" class="text-right">VAT 7%</td><td class="text-right">${formatCurrency(vat)}</td></tr>
            <tr style="font-weight:700"><td colspan="4" class="text-right">รวมทั้งสิ้น</td><td class="text-right" style="color:var(--primary)">${formatCurrency(total)}</td></tr>
          </tfoot>
        </table>
        ${d.note?`<div style="color:var(--text-muted)">📝 ${escHtml(d.note)}</div>`:''}
      </div>`,
      footer: `${!d._live&&d.status!=='paid'&&d.status!=='cancelled'&&d.type==='invoice'&&!d.sentToCashier&&canPay?`<button class="btn btn-secondary" id="detail-cashier-btn">📤 ส่งไปเก็บที่แคชเชียร์</button>`:''}
               ${!d._live&&d.sentToCashier&&d.status!=='paid'?`<span style="font-size:0.76rem;color:var(--primary);align-self:center">📤 ส่งแคชเชียร์แล้ว — รอเก็บเงิน</span>`:''}
               ${!d._live&&d.status!=='paid'&&d.type==='invoice'&&canPay?`<button class="btn btn-success" id="detail-pay-btn">✅ บันทึกรับชำระ</button>`:''}
               <button class="btn btn-primary" id="detail-print-btn">🖨 พิมพ์</button>`
    })
    document.getElementById('detail-print-btn')?.addEventListener('click', () => printFinanceDoc(d, dt?.label || 'เอกสาร'))
    document.getElementById('detail-pay-btn')?.addEventListener('click', async () => {
      try {
        await updateDocData('invoices', d.id, { status: 'paid', paidDate: todayBangkok() })
        document.querySelector('.modal-overlay')?.remove(); showToast('✅ บันทึกการชำระแล้ว', 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
    // (v1.0.462) เดิมใบแจ้งหนี้ (invoices) กับจุดเก็บเงินจริง (Cashier Desk — cashier_pending_bills/
    // cashier_payments) เป็นคนละระบบแยกกันสนิท ไม่มีรหัสเชื่อมกันเลย พนักงานต้องพิมพ์ชื่อลูกค้า/จำนวนเงินซ้ำเอง
    // ที่แคชเชียร์ และไม่มีทางกระทบยอดกันได้จริง (จ่ายที่แคชเชียร์แล้วใบแจ้งหนี้ไม่ถูกอัปเดตเป็น "ชำระแล้ว" อัตโนมัติ)
    // เพิ่มปุ่มนี้ให้ส่งบิลไปรอที่แคชเชียร์แบบผูกรหัสจริง (invoiceId) — ฝั่ง Cashier Desk เมื่อรับเงินบิลนี้แล้ว
    // จะย้อนมาอัปเดตใบแจ้งหนี้เป็น "ชำระแล้ว" ให้อัตโนมัติ (ดู CashierDesk.js) ปิดช่องรั่วเรื่องกระทบยอดไม่ได้
    document.getElementById('detail-cashier-btn')?.addEventListener('click', async () => {
      try {
        await createDoc('cashier_pending_bills', {
          customer: d.custName, desc: `${d.no} — ${d.items.map(i => i.desc).join(', ')}`,
          amount: total, invoiceId: d.id, createdAt: new Date().toISOString(), createdBy: (getState('user')||{}).displayName || '',
          companyId: myEffectiveCompanyId(),
        })
        d.sentToCashier = true // (v1.0.2805) บิลไปถึงแคชเชียร์แล้ว — ติดธงไม่เข้าก็ไม่ให้กดส่งซ้ำ
        await updateDocData('invoices', d.id, { sentToCashier: true }).catch(() => {})
        document.querySelector('.modal-overlay')?.remove(); showToast('📤 ส่งไปเก็บที่แคชเชียร์แล้ว', 'success')
        await loadData()
      } catch (e) { showToast('ส่งไม่สำเร็จ', 'error') }
    })
  }

  await loadData()
}

