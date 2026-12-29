/**
 * Purchase Order — ใบสั่งซื้อ
 * Route: /finance/po
 */
import { vendorLetters } from '../../utils/balanceLetters.js'
import { printLetters } from '../../utils/balancePrint.js'
import { loadPurchases } from '../../utils/billLoad.js'
import { okToDecide } from '../../utils/ownRequest.js'
import { formatCurrency, formatDate, timeAgo, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listLive, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'
import { allOrders, vendorRows, vendorKey } from '../../utils/vendorBook.js'
import { payables, paidText, hasBill, dueText } from '../../utils/payables.js'
import { openBill, openPay, undoPay } from '../../utils/payForm.js'
import { openCredit } from '../../utils/creditForm.js'
import { myName } from '../../utils/myName.js'
import { editBtn, bindEdit } from '../../utils/recordForm.js'


const PO_STATUS = {
  draft:     { label: 'ร่าง', color: 'secondary' },
  pending:   { label: 'รออนุมัติ', color: 'warning' },
  approved:  { label: 'อนุมัติแล้ว', color: 'primary' },
  ordered:   { label: 'สั่งแล้ว', color: 'primary' },
  received:  { label: 'รับแล้ว', color: 'success' },
  cancelled: { label: 'ยกเลิก', color: 'danger' },
}

const PO_CATS = {
  vehicle: { label: 'รถยนต์', icon: '🚗' },
  parts:   { label: 'อะไหล่', icon: '🔩' },
  supplies:{ label: 'อุปกรณ์', icon: '📦' },
  service: { label: 'บริการ', icon: '🔧' },
}

// เดิมไม่มีการเช็คสิทธิ์เลย — พนักงานคนไหนก็อนุมัติ/ยกเลิก PO ได้ และไม่มี confirmDialog ก่อนกดจริง
// แก้ให้จำกัดเฉพาะฝ่ายการเงิน/ผู้จัดการขึ้นไป (มิเรอร์ pattern จาก Payroll.js) พร้อม confirmDialog
const PO_APPROVE_ROLES = ['owner', 'admin', 'manager', 'finance']

const PO_FORM = {
  icon: '🛒', editText: 'แก้ใบสั่งซื้อ', col: 'purchase_orders', nameOf: r => r.title,
  fields: [
    { key: 'title', label: 'รายการสินค้า/บริการ', required: true, wide: true },
    { key: 'cat', label: 'ประเภท', type: 'select', options: Object.fromEntries(Object.entries(PO_CATS).map(([k, c]) => [k, c.label])) },
    { key: 'supplier', label: 'ผู้จัดหา', required: true, suggest: [] },
    { key: 'amount', label: 'มูลค่า (บาท)', type: 'number', required: true },
    { key: 'expectedDate', label: 'กำหนดรับ', type: 'date' },
  ],
}

export default async function PurchaseOrderPage(container) {
  const myGen = container.__routerGen
  seedDemoData()
  const myRole = getState('role') || getState('user')?.role || 'staff'
  const canApprove = PO_APPROVE_ROLES.includes(myRole)
  let orders = [], vendors = [], preset = new URLSearchParams(location.search).get('supplier') || ''
  // แก้ใบสั่งซื้อได้เฉพาะผู้จัดการขึ้นไป (ตรงกับกฎฐานข้อมูล)
  const canBill = ['owner', 'admin', 'manager'].includes(myRole)
  let statusFilter = new URLSearchParams(location.search).get('show') === 'due' ? 'due' : 'all'
  let loading = true

  async function loadData() {
    loading = true
    // (v1.0.3288) ใบสั่งซื้อที่สร้างจากหน้าผู้จำหน่ายเดิมอยู่คนละที่ ไม่เคยขึ้นหน้านี้ · รวมไว้ด้วยกันแล้ว
    const f = companyScopeFilters(), g = (c, ff, by, d, n) => listLive(c, ff, by, d, n).catch(() => [])
    const [po, old, sup, ven] = await Promise.all([g('purchase_orders', f, 'requestDate', 'desc', 500), g('supplier_pos', [], 'date', 'desc', 500), g('suppliers', [], 'name', 'asc', 500), g('vendors', f, 'name', 'asc', 500)])
    orders = allOrders(po, old); vendors = vendorRows({ suppliers: sup, vendors: ven, orders, year: todayBangkok().slice(0, 4) })
    loading = false
    if (container.__routerGen === myGen) { renderPage(); if (preset) { const n = preset; preset = ''; openAddForm(n) } }
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const pay = payables(orders, todayBangkok()), dueOf = new Map(pay.rows.map(r => [r.id, r]))
    const list = statusFilter === 'due' ? [...pay.rows.map(r => r.po), ...pay.noBill] : orders.filter(o => statusFilter === 'all' || o.status === statusFilter)
    const pending = orders.filter(o => o.status === 'pending').length
    const pendingAmount = orders.filter(o => o.status === 'pending').reduce((a, o) => a + o.amount, 0)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🛒 ใบสั่งซื้อ</div>
            <div class="page-subtitle">ขอซื้อ อนุมัติ รับของ ลงบิล และจ่ายผู้ขาย</div>
          </div>
          <div class="page-actions">
            ${pay.rows.length ? '<button class="btn btn-secondary" id="po-letters">🖨 หนังสือยืนยันยอด</button>' : ''}
            <button class="btn btn-primary" id="add-po-btn">+ ขอซื้อ</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('📋 ใบสั่งซื้อทั้งหมด', orders.length, 'primary')}
          ${kpi('⏳ รออนุมัติ', pending + ' (' + formatCurrency(pendingAmount) + ')', pending > 0 ? 'warning' : 'secondary')}
          ${kpi('🚚 กำลังจัดส่ง', orders.filter(o=>o.status==='ordered').length, 'primary')}
          ${kpi('💸 ค้างจ่ายผู้ขาย', formatCurrency(pay.sum), pay.late.length ? 'danger' : 'success', pay.late.length ? `เลยกำหนด ${pay.late.length} ใบ` : pay.soon.length ? `ครบใน 7 วัน ${pay.soon.length} ใบ` : '')}
        </div>

        <div style="display:flex;gap:4px;margin-bottom:12px;flex-wrap:wrap">
          <button class="btn btn-xs ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
          <button class="btn btn-xs ${statusFilter==='due'?'btn-primary':'btn-secondary'} sf-btn" data-s="due">💸 ต้องจ่าย ${pay.rows.length + pay.noBill.length || ''}</button>
          ${Object.entries(PO_STATUS).map(([k,v]) => `<button class="btn btn-xs ${statusFilter===k?'btn-'+v.color:'btn-secondary'} sf-btn" data-s="${k}">${v.label}</button>`).join('')}
        </div>

        <div style="display:flex;flex-direction:column;gap:8px">
          ${list.map(o => {
            const st = PO_STATUS[o.status]
            const cat = PO_CATS[o.cat]
            return `<div class="card" style="padding:12px 14px;--tone:var(--${st?.color ?? 'secondary'})">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:8px">
                <div style="flex:1">
                  <div style="display:flex;gap:8px;align-items:center">
                    <span style="font-size:1.1rem">${cat?.icon ?? ''}</span>
                    <div>
                      <div style="font-weight:600;font-size:0.87rem">${escHtml(o.title)}</div>
                      <div style="font-size:0.7rem;color:var(--text-muted)">${escHtml(o.supplier)} · ${timeAgo(o.requestDate)}</div>
                    </div>
                  </div>
                </div>
                <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
                  <span style="font-weight:800;font-size:1rem;color:var(--${st?.color ?? 'secondary'})">${formatCurrency(o.amount)}</span>
                  <span class="badge badge-${st?.color ?? 'secondary'}" style="font-size:0.62rem">${st?.label ?? '-'}</span>
                </div>
              </div>
              <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:8px">
                📅 กำหนดรับ ${formatDate(o.expectedDate)}
                ${o.approvedBy ? ` · ✓ ${escHtml(o.approvedBy)}` : ''}
                ${hasBill(o) ? `<div style="margin-top:3px;overflow-wrap:anywhere">🧾 บิล ${escHtml(o.billNo)} ${formatCurrency(o.billAmount)}${o.paidCut || dueOf.get(o.id)?.cut ? ` หักใบลดหนี้ ${formatCurrency(o.paidCut || dueOf.get(o.id).cut)}` : ''} · ${o.paidDate ? `<span style="color:var(--success)">${escHtml(paidText(o, todayBangkok(), formatDate))}</span>` : dueOf.has(o.id) ? `<b style="color:var(--${dueOf.get(o.id).days < 0 ? 'danger' : dueOf.get(o.id).days <= 7 ? 'warning' : 'text-muted'})">${dueText(dueOf.get(o.id).days)}</b>` : ''}</div>` : ''}
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button class="btn btn-xs btn-secondary view-btn" data-id="${o.id}">รายละเอียด</button>
                ${o.status === 'pending' && canApprove ? `<button class="btn btn-xs btn-success approve-btn" data-id="${o.id}">✓ อนุมัติ</button>` : ''}
                ${o.status === 'pending' && canApprove ? `<button class="btn btn-xs btn-danger reject-btn" data-id="${o.id}">✗ ยกเลิก</button>` : ''}
                ${o.status === 'approved' && canApprove ? `<button class="btn btn-xs btn-primary order-btn" data-id="${o.id}">📤 สั่งซื้อ</button>` : ''}
                ${o.status === 'ordered' && canApprove ? `<button class="btn btn-xs btn-success receive-btn" data-id="${o.id}">📦 รับแล้ว</button>` : ''}
                ${canBill && !o.paidDate && ['ordered', 'received'].includes(o.status) ? `<button class="btn btn-xs ${hasBill(o) ? 'btn-secondary' : 'btn-primary'} bill-btn" data-id="${o.id}">🧾 ${hasBill(o) ? 'แก้บิล' : 'ลงบิล'}</button>` : ''}
                ${canBill && dueOf.has(o.id) ? `<button class="btn btn-xs btn-primary pay-btn" data-id="${o.id}">💸 จ่ายแล้ว</button>` : ''}
                ${canBill && hasBill(o) && o.cat !== 'vehicle' ? `<button class="btn btn-xs btn-secondary credit-btn" data-id="${o.id}">➖ ใบลดหนี้${o.credits?.length ? ` ${o.credits.length}` : ''}</button>` : ''}
                ${canBill && o.paidDate ? `<button class="btn btn-xs btn-secondary unpay-btn" data-id="${o.id}">↩️ ยกเลิกการจ่าย</button>` : ''}
                ${canApprove && o._col !== 'supplier_pos' && o.status !== 'received' ? editBtn(o.id) : ''}
              </div>
            </div>`
          }).join('') || '<div class="empty-state"><div class="empty-icon">🛒</div><div class="empty-title">ไม่มีใบสั่งซื้อในกลุ่มนี้</div></div>'}
        </div>
      </div>
    `

    container.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    document.getElementById('po-letters')?.addEventListener('click', async () => printLetters(vendorLetters(payables(await loadPurchases().catch(() => orders), todayBangkok()).rows), 'weOwe'))
    document.getElementById('add-po-btn')?.addEventListener('click', () => openAddForm())
    bindEdit(container, PO_FORM, orders, loadData)
    const on = (cls, run) => container.querySelectorAll(cls).forEach(b => b.addEventListener('click', () => { const o = orders.find(x => x.id === b.dataset.id); if (o) run(o) }))
    on('.bill-btn', o => openBill(o, { orders, reload: loadData, terms: vendors.find(v => v.key === vendorKey(o.supplier))?.terms || '' }))
    on('.pay-btn', o => openPay(o, { orders, reload: loadData }))
    on('.credit-btn', o => openCredit(o, { orders, reload: loadData }))
    on('.unpay-btn', o => undoPay(o, loadData))
    container.querySelectorAll('.view-btn').forEach(b => b.addEventListener('click', () => {
      const o = orders.find(x => x.id === b.dataset.id); if (o) openDetail(o)
    }))
    container.querySelectorAll('.approve-btn').forEach(b => b.addEventListener('click', async () => {
      const o = orders.find(x => x.id === b.dataset.id)
      if (!o) return
      if (!canApprove) { showToast('⛔ ไม่มีสิทธิ์อนุมัติ PO', 'error'); return }
      const ok = await confirmDialog({ title: '✓ อนุมัติ PO', message: `ยืนยันอนุมัติ ${escHtml(o.title)} มูลค่า ${formatCurrency(o.amount)}?`, confirmText: 'อนุมัติ' })
      if (!ok || !await okToDecide(o.requestedBy, o.byUid)) return
      try {
        await updateDocData(o._col, o.id, { status: 'approved', approvedBy: myName() })
        showToast(`✅ อนุมัติแล้ว`, 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.reject-btn').forEach(b => b.addEventListener('click', async () => {
      const o = orders.find(x => x.id === b.dataset.id)
      if (!o) return
      if (!canApprove) { showToast('⛔ ไม่มีสิทธิ์ยกเลิก PO', 'error'); return }
      const ok = await confirmDialog({ title: '✗ ยกเลิก PO', message: `ยืนยันยกเลิก ${escHtml(o.title)}?`, confirmText: 'ยกเลิก', danger: true })
      if (!ok) return
      try {
        await updateDocData(o._col, o.id, { status: 'cancelled' })
        showToast(`❌ ยกเลิกแล้ว`, 'warning')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.order-btn').forEach(b => b.addEventListener('click', async () => {
      const o = orders.find(x => x.id === b.dataset.id)
      if (!o) return
      try {
        await updateDocData(o._col, o.id, { status: 'ordered' })
        showToast(`📤 บันทึกว่าสั่งซื้อแล้ว`, 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.receive-btn').forEach(b => b.addEventListener('click', async () => {
      const o = orders.find(x => x.id === b.dataset.id)
      if (!o) return
      try {
        await updateDocData(o._col, o.id, { status: 'received' })
        showToast(`📦 รับสินค้าแล้ว`, 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
  }

  function openDetail(o) {
    const st = PO_STATUS[o.status]
    const cat = PO_CATS[o.cat]
    openModal({
      title: '🛒 ใบสั่งซื้อ',
      size: 'sm',
      body: `
        <div style="display:flex;gap:6px;margin-bottom:12px">
          <span class="badge badge-${st?.color ?? 'secondary'}">${st?.label ?? '-'}</span>
          <span class="badge badge-secondary">${cat?.icon ?? ''} ${cat?.label ?? '-'}</span>
        </div>
        <div style="font-weight:700;margin-bottom:10px">${escHtml(o.title)}</div>
        ${row('ผู้จัดหา', escHtml(o.supplier))}
        ${row('มูลค่า', formatCurrency(o.amount))}
        ${row('วันที่ขอ', timeAgo(o.requestDate))}
        ${row('กำหนดรับ', formatDate(o.expectedDate))}
        ${o.requestedBy ? row('ขอซื้อโดย', escHtml(o.requestedBy)) : ''}
        ${o.approvedBy ? row('อนุมัติโดย', escHtml(o.approvedBy)) : ''}
      `
    })
  }

  function openAddForm(supplierName = '') {
    openModal({
      title: '🛒 ขอซื้อ',
      size: 'md',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="input-group" style="grid-column:1/-1"><label class="input-label">รายการสินค้า/บริการ *</label><input class="input" id="po-title"></div>
          <div class="input-group"><label class="input-label">ประเภท</label>
            <select class="input" id="po-cat">${Object.entries(PO_CATS).map(([k,v])=>`<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">ผู้จัดหา *</label><input class="input" id="po-supplier" list="po-vendors" autocomplete="off" value="${__escA(supplierName)}"><datalist id="po-vendors">${vendors.filter(v => v.status === 'active').map(v => `<option value="${__escA(v.name)}"></option>`).join('')}</datalist></div>
          <div class="input-group"><label class="input-label">มูลค่า (บาท) *</label><input type="number" class="input" id="po-amount"></div>
          <div class="input-group"><label class="input-label">กำหนดรับ</label><input type="date" class="input" id="po-date" value="${addDays(14)}"></div>
        </div>
      `,
      async onConfirm() {
        const title = document.getElementById('po-title')?.value?.trim()
        const supplier = document.getElementById('po-supplier')?.value?.trim()
        const amount = +document.getElementById('po-amount')?.value || 0
        if (!(amount > 0)) { showToast('❗ ใส่มูลค่า', 'error'); return false }
        if (vendors.find(v => v.name === supplier)?.status === 'blacklist') { showToast('❗ ผู้ขายรายนี้ตั้งไว้ว่าไม่ซื้ออีก', 'error'); return false }
        if (!title || !supplier) { showToast('❗ กรุณากรอกข้อมูล', 'error'); return false }
        try {
          await createDoc('purchase_orders', {
            title,
            cat: document.getElementById('po-cat')?.value||'supplies', supplier, amount,
            status: 'pending', requestDate: new Date().toISOString(), approvedBy: null, requestedBy: myName(), byUid: getState('user')?.uid || '',
            expectedDate: document.getElementById('po-date')?.value||addDays(14),
            companyId: myEffectiveCompanyId(),
          })
          showToast('✅ ส่งขอซื้อแล้ว รออนุมัติ', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      }
    })
  }

  await loadData()
}

function row(l, v) { return `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:0.83rem"><span style="color:var(--text-muted)">${l}</span><span>${v}</span></div>` }
