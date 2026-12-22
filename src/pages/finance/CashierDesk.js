/**
 * Cashier Desk — จุดรับชำระเงิน
 * Route: /finance/cashier
 */
import { toMoney } from '../../utils/money.js'
import { UNKNOWN_STATUS } from '../../utils/unknownStatus.js'
import { formatCurrency, timeAgo, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, softDelete, seedDemoData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { myName } from '../../utils/myName.js'
import { printCashierReceipt } from '../../utils/cashierReceipt.js'


// วันที่ (Asia/Bangkok) ของ timestamp ใดๆ — ใช้กรอง "วันนี้" ให้ตรงเวลาไทยจริง ไม่ผูกกับ timezone เครื่อง
// (ตาม pattern เดียวกับ todayBangkok() ใน utils/format.js ที่แก้บั๊ก UTC-vs-เวลาไทยไว้แล้ว)
function bangkokDateOf(v) {
  const d = v ? new Date(v) : new Date()
  if (isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

const PAY_METHODS = {
  cash:     { label: 'เงินสด', icon: '💵' },
  transfer: { label: 'โอน/PromptPay', icon: '📲' },
  card:     { label: 'บัตรเครดิต', icon: '💳' },
  cheque:   { label: 'เช็ค', icon: '🏦' },
}

export default async function CashierDeskPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let payments = []
  let pending = []
  let loading = true

  async function loadData() {
    loading = true
    try {
      // เดิมดึงมาแค่ 500 รายการล่าสุด ไม่กรองวันที่เลย ทำให้ "รับวันนี้"/"เงินสดในลิ้นชัก" จริงๆเป็นยอดสะสม
      // ข้ามหลายวัน แต่ป้ายชื่อบอกว่าเป็น "วันนี้" — กรองเหลือเฉพาะรายการที่เกิดวันนี้ตามเวลาไทยจริง
      const allPayments = await listDocs('cashier_payments', companyScopeFilters(), 'time', 'desc', 500)
      const todayStr = todayBangkok()
      payments = allPayments.filter(p => bangkokDateOf(p.time) === todayStr)
      pending = (await listDocs('cashier_pending_bills', companyScopeFilters(), 'customer', 'asc', 500)).filter(b => !b.deleted)
    } catch (e) { payments = []; pending = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const todayTotal = payments.reduce((a, p) => a + p.amount, 0)
    const byMethod = Object.keys(PAY_METHODS).map(k => ({ k, total: payments.filter(p => p.method === k).reduce((a, p) => a + p.amount, 0) }))
    const cashInDrawer = byMethod.find(m => m.k === 'cash')?.total || 0

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">💵 Cashier Desk</div>
            <div class="page-subtitle">จุดรับชำระ — วันนี้</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="add-bill-btn">+ เพิ่มบิลรอชำระ</button>
            <button class="btn btn-secondary" id="close-shift-btn">🔒 ปิดกะ + นับเงิน</button>
            <button class="btn btn-primary" id="new-pay-btn">+ รับชำระ</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('💰 รับวันนี้', formatCurrency(todayTotal), 'success')}
          ${kpi('💵 เงินสดในลิ้นชัก', formatCurrency(cashInDrawer), 'warning')}
          ${kpi('🧾 รายการ', payments.length, 'primary')}
          ${kpi('⏳ บิลรอชำระ', pending.length, pending.length > 0 ? 'danger' : 'secondary')}
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px">
          <!-- Pending bills -->
          <div class="card" style="padding:14px">
            <div style="font-size:0.8rem;font-weight:700;color:var(--text-muted);margin-bottom:10px">⏳ บิลรอชำระ</div>
            ${pending.length === 0 ? '<div style="text-align:center;color:var(--success);font-size:0.8rem;padding:14px">✅ ไม่มีบิลค้าง</div>' : pending.map(b => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)">
                <div>
                  <div style="font-size:0.8rem;font-weight:600">${escHtml(b.customer)}${b.invoiceId ? ' <span style="font-size:0.65rem;color:var(--primary)">🔗 เชื่อมใบแจ้งหนี้</span>' : ''}</div>
                  <div style="font-size:0.68rem;color:var(--text-muted)">${escHtml(b.id)} — ${escHtml(b.desc)}</div>
                </div>
                <div style="display:flex;gap:6px;align-items:center">
                  <strong style="font-size:0.85rem">${formatCurrency(b.amount)}</strong>
                  <button class="btn btn-xs btn-success collect-btn" data-id="${escHtml(b.id)}">💵 รับเงิน</button>
                  <button class="btn btn-xs btn-ghost del-bill-btn" data-id="${escHtml(b.id)}" title="ยกเลิกบิล">🗑️</button>
                </div>
              </div>
            `).join('')}
          </div>

          <!-- By method -->
          <div class="card" style="padding:14px">
            <div style="font-size:0.8rem;font-weight:700;color:var(--text-muted);margin-bottom:10px">📊 แยกตามช่องทาง</div>
            ${byMethod.map(m => {
              const pm = PAY_METHODS[m.k] || UNKNOWN_STATUS
              const pct = todayTotal > 0 ? Math.round(m.total / todayTotal * 100) : 0
              return `<div style="margin-bottom:8px">
                <div style="display:flex;justify-content:space-between;font-size:0.73rem;margin-bottom:3px">
                  <span>${pm.icon} ${pm.label}</span><strong>${formatCurrency(m.total)} (${pct}%)</strong>
                </div>
                <div style="background:var(--surface-2);border-radius:3px;height:8px">
                  <div style="width:${pct}%;background:var(--primary);height:8px;border-radius:3px"></div>
                </div>
              </div>`
            }).join('')}
          </div>
        </div>

        <!-- Payment log -->
        <div class="card" style="overflow-x:auto">
          <div style="padding:10px 14px;border-bottom:1px solid var(--border);font-size:0.8rem;font-weight:700;color:var(--text-muted)">🧾 รายการรับชำระวันนี้</div>
          <table style="width:100%;border-collapse:collapse">
            <tbody>
              ${payments.map(p => {
                const pm = PAY_METHODS[p.method]
                return `<tr style="border-bottom:1px solid var(--border);font-size:0.8rem">
                  <td style="padding:8px 14px">
                    <div style="font-weight:600">${escHtml(p.customer)}</div>
                    <div style="font-size:0.65rem;color:var(--text-muted)">${escHtml(p.ref)} — ${escHtml(p.desc)}</div>
                  </td>
                  <td style="padding:8px 10px;text-align:center"><span class="badge badge-secondary" style="font-size:0.6rem">${pm?.icon ?? ''} ${pm?.label ?? '-'}</span></td>
                  <td style="padding:8px 10px;text-align:right;font-weight:700;color:var(--success)">${formatCurrency(p.amount)}</td>
                  <td style="padding:8px 14px;text-align:right;font-size:0.68rem;color:var(--text-muted)">${timeAgo(p.time)}</td>
                  <td style="padding:8px 14px;text-align:right"><button class="btn btn-xs btn-secondary receipt-btn" data-id="${escHtml(p.id)}">🖨 ใบเสร็จ</button></td>
                </tr>`
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `

    container.querySelectorAll('.receipt-btn').forEach(b => b.addEventListener('click', () => {
      const p = payments.find(x => x.id === b.dataset.id)
      if (p) printCashierReceipt(p)
    }))
    container.querySelectorAll('.collect-btn').forEach(b => b.addEventListener('click', () => {
      const bill = pending.find(x => x.id === b.dataset.id)
      if (bill) openCollect(bill)
    }))
    document.getElementById('new-pay-btn')?.addEventListener('click', () => openCollect())
    document.getElementById('add-bill-btn')?.addEventListener('click', () => openAddBill())
    container.querySelectorAll('.del-bill-btn').forEach(b => b.addEventListener('click', async () => {
      const bill = pending.find(x => x.id === b.dataset.id)
      if (!bill) return
      const ok = await confirmDialog({ title: '🗑️ ยกเลิกบิลรอชำระ', message: `ยืนยันยกเลิกบิลของ "${escHtml(bill.customer)}" — ${formatCurrency(bill.amount)}?`, confirmText: 'ยกเลิก', danger: true })
      if (!ok) return
      try {
        await softDelete('cashier_pending_bills', bill.id)
        showToast('🗑️ ยกเลิกบิลแล้ว', 'success')
        await loadData()
      } catch (e) { showToast('ยกเลิกไม่สำเร็จ', 'error') }
    }))
    document.getElementById('close-shift-btn')?.addEventListener('click', () => {
      openModal({
        title: '🔒 ปิดกะ + นับเงิน',
        size: 'sm',
        body: `<div style="display:grid;gap:10px;font-size:0.82rem">
          <div style="display:flex;justify-content:space-between"><span>💵 เงินสดตามระบบ</span><strong>${formatCurrency(cashInDrawer)}</strong></div>
          <div class="input-group"><label class="input-label">นับเงินสดจริงได้ (บาท)</label><input class="input" type="number" id="cs-counted" value="${__escA(cashInDrawer)}"></div>
        </div>`,
        confirmText: '🔒 ปิดกะ',
        // เดิมแค่คำนวณผลต่างแล้ว toast บอกผลเฉยๆ ไม่เคยเขียนลง Firestore เลย — ปิดกะทุกครั้งไม่มี audit trail
        // ว่าใครนับเงิน นับได้เท่าไหร่ ขาด/เกินเท่าไหร่ แก้ให้บันทึกจริงเป็นเอกสารลง cashier_shift_closes
        // (ต้องเพิ่ม Firestore Rules ให้ collection นี้เองถ้ายังไม่มี — ดูรายงานสรุปท้ายงาน)
        async onConfirm() {
          const counted = parseInt(document.getElementById('cs-counted')?.value) || 0
          const diff = counted - cashInDrawer
          try {
            await createDoc('cashier_shift_closes', {
              systemAmount: cashInDrawer,
              countedAmount: counted,
              variance: diff,
              closedBy: myName(),
              closedAt: new Date().toISOString(),
              companyId: myEffectiveCompanyId(),
            })
          } catch (e) { showToast('บันทึกปิดกะไม่สำเร็จ', 'error'); return false }
          if (diff === 0) showToast('✅ ปิดกะสำเร็จ — เงินตรงพอดี!', 'success')
          else showToast(`⚠️ ปิดกะ — เงิน${diff > 0 ? 'เกิน' : 'ขาด'} ${formatCurrency(Math.abs(diff))} (บันทึกผลต่างแล้ว)`, 'warning')
        }
      })
    })
  }

  function openCollect(bill = null) {
    openModal({
      title: '💵 รับชำระเงิน',
      size: 'sm',
      body: `<div style="display:grid;gap:10px">
        <div class="input-group"><label class="input-label">ลูกค้า *</label><input class="input" id="py-customer" value="${escHtml(bill?.customer||'')}"></div>
        <div class="input-group"><label class="input-label">รายการ</label><input class="input" id="py-desc" value="${escHtml(bill?.desc||'')}"></div>
        <div class="input-group"><label class="input-label">จำนวนเงิน *</label><input class="input" type="number" id="py-amount" value="${__escA(bill?.amount||'')}"></div>
        <div class="input-group"><label class="input-label">ช่องทาง</label>
          <select class="input" id="py-method">${Object.entries(PAY_METHODS).map(([k,v])=>`<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}</select>
        </div>
      </div>`,
      confirmText: '💵 รับเงิน + พิมพ์ใบเสร็จ',
      async onConfirm() {
        const customer = document.getElementById('py-customer')?.value?.trim()
        const amount = toMoney(document.getElementById('py-amount')?.value)
        if (!customer || amount <= 0) { showToast('❗ กรอกชื่อและจำนวนเงิน', 'error'); return false }
        try {
          const pay = { customer, ref:bill?.id||'MISC', desc:document.getElementById('py-desc')?.value||'—', amount, method:document.getElementById('py-method')?.value||'cash', time:new Date().toISOString(), cashier: myName(), invoiceId: bill?.invoiceId || null, companyId: myEffectiveCompanyId() }
          const newId = await createDoc('cashier_payments', pay)
          // (v1.0.2805) เงินบันทึกแล้ว — ถ้าเอาบิลออกจากคิวไม่ได้ ห้ามขึ้น "บันทึกไม่สำเร็จ" (เดิมไม่พิมพ์ใบเสร็จและชวนให้เก็บเงินซ้ำ)
          let billLeft = false
          if (bill) await softDelete('cashier_pending_bills', bill.id).catch(() => { billLeft = true })
          // (v1.0.462) บิลที่ส่งมาจากใบแจ้งหนี้จริง (มี invoiceId ผูกไว้) — เก็บเงินที่นี่แล้วย้อนไปอัปเดต
          // ใบแจ้งหนี้ต้นทางเป็น "ชำระแล้ว" อัตโนมัติ ปิดช่องรั่วเดิมที่กระทบยอดกันไม่ได้ (จ่ายแล้วใบแจ้งหนี้
          // ยังค้างสถานะเดิมตลอดไป) ถ้าอัปเดตไม่สำเร็จก็ไม่กระทบเงินที่รับมาแล้ว (บันทึกจริงไปแล้วข้างบน)
          if (bill?.invoiceId) {
            try { await updateDocData('invoices', bill.invoiceId, { status: 'paid', paidDate: todayBangkok() }) } catch { /* ไม่ critical — เงินบันทึกแล้ว แค่ใบแจ้งหนี้ต้นทางอาจต้องอัปเดตเอง */ }
          }
          printCashierReceipt({ ...pay, id: typeof newId === 'string' ? newId : (newId?.id || '') })
          showToast(`✅ รับชำระ ${formatCurrency(amount)} แล้ว — เปิดหน้าพิมพ์ใบเสร็จ`, 'success')
          if (billLeft) showToast('⚠️ รับเงินบันทึกแล้ว แต่บิลยังค้างอยู่ในคิว — อย่าเก็บเงินซ้ำ ให้ลบบิลนี้ออกจากคิว', 'warning')
          await Promise.resolve(loadData()).catch(() => {})
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      }
    })
  }

  function openAddBill() {
    openModal({
      title: '➕ เพิ่มบิลรอชำระ',
      size: 'sm',
      body: `<div style="display:grid;gap:10px">
        <div class="input-group"><label class="input-label">ลูกค้า *</label><input class="input" id="ab-customer" placeholder="ชื่อ-นามสกุล"></div>
        <div class="input-group"><label class="input-label">รายการ</label><input class="input" id="ab-desc" placeholder="เช่น ค่าซ่อมบำรุง"></div>
        <div class="input-group"><label class="input-label">จำนวนเงิน *</label><input class="input" type="number" id="ab-amount"></div>
        <span class="input-error" id="ab-err"></span>
      </div>`,
      confirmText: '➕ เพิ่มบิล',
      async onConfirm() {
        const customer = document.getElementById('ab-customer')?.value?.trim()
        const amount = toMoney(document.getElementById('ab-amount')?.value)
        if (!customer || amount <= 0) { document.getElementById('ab-err').textContent = '❗ กรอกชื่อและจำนวนเงิน'; return false }
        try {
          await createDoc('cashier_pending_bills', { customer, desc: document.getElementById('ab-desc')?.value?.trim() || '—', amount, createdAt: new Date().toISOString(), createdBy: myName(), companyId: myEffectiveCompanyId() })
          showToast('✅ เพิ่มบิลรอชำระแล้ว', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  await loadData()
}

