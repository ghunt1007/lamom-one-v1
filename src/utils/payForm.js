// (v1.0.3334) หน้าต่างลงบิลผู้ขายและกดจ่าย ใช้กับใบสั่งซื้อ
import { openRecord } from './recordForm.js'
import { openModal, confirmDialog } from './modal.js'
import { showToast } from '../core/store.js'
import { listDocs, createDoc, updateDocData, softDelete } from '../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../core/companyScope.js'
import { escHtml } from './escape.js'
import { formatCurrency, formatDate, todayBangkok } from './format.js'
import { billIssues, dueFrom, hasBill } from './payables.js'
import { addYm, filedVatMonths, vatMonthBad, vatMonthFor, vatStamp } from './vatMonth.js'
import { monFull } from './monthShort.js'
import { okToSpend } from './moneyGuard.js'
import { myName } from './myName.js'

const list = a => a.map(x => `<br>• ${escHtml(x)}`).join('')

export function openBill(po, { orders = [], terms = '', reload } = {}) {
  const today = todayBangkok(), now = today.slice(0, 7), months = Array.from({ length: 7 }, (_, i) => addYm(now, -i))
  let filed = []
  listDocs('tax_filings', companyScopeFilters(), 'createdAt', 'desc', 500).then(r => { filed = filedVatMonths(r) }).catch(() => {}) // อ่านไม่ได้ = ดูจากวันครบกำหนดยื่นแทน
  // (v1.0.3364) ใบกำกับมาช้าหลังยื่นไปแล้ว: เลือกงวดที่ใช้สิทธิ์ให้เอง
  const skip = row => row.billVat === 'no' || po.cat === 'vehicle' // ภาษีซื้อของรถนับจากต้นทุนรถตอนส่งมอบ
  const monthOf = row => skip(row) ? '' : row.vatMonth === 'auto' ? vatMonthFor(row.billDate, today, filed) : row.vatMonth === 'bill' ? row.billDate.slice(0, 7) : row.vatMonth
  openRecord({
    icon: '🧾', editText: 'ลงบิลผู้ขาย', col: po._col || 'purchase_orders', step: true, nameOf: r => r.title,
    detail: () => `<div style="font-size:0.85rem;margin-bottom:12px;overflow-wrap:anywhere"><b>${escHtml(po.supplier)}</b> ${escHtml(po.title)}<br>สั่งซื้อไว้ ${formatCurrency(po.amount)}${terms ? ` · เครดิต ${escHtml(terms)}` : ''}</div>`,
    fields: [
      { key: 'billNo', label: 'เลขที่บิลหรือใบกำกับ', required: true }, { key: 'billDate', label: 'วันที่ในบิล', type: 'date', required: true },
      { key: 'billAmount', label: 'ยอดตามบิล รวมภาษี (บาท)', type: 'number', required: true }, { key: 'dueDate', label: 'ต้องจ่ายภายใน', type: 'date' },
      { key: 'billVat', label: 'ใบกำกับภาษี', type: 'select', required: true, options: { yes: 'มีใบกำกับภาษีเต็มรูป', no: 'ไม่มี (ขอคืนภาษีซื้อไม่ได้)' } },
      ...(po.cat === 'vehicle' ? [] : [{ key: 'vatMonth', label: 'ใช้สิทธิ์ภาษีซื้อในเดือน', type: 'select', required: true, options: { auto: 'เลือกให้อัตโนมัติ', bill: 'เดือนเดียวกับวันที่ในบิล', ...Object.fromEntries(months.map(m => [m, monFull(m)])) } }]),
    ],
    formValue: r => hasBill(r) ? { ...r, vatMonth: r.vatMonth && r.vatMonth !== String(r.billDate || '').slice(0, 7) ? r.vatMonth : 'bill' } : { vatMonth: 'auto', billDate: today, billAmount: r.amount, billVat: 'yes', dueDate: dueFrom(today, terms) },
    check: row => row.dueDate && row.dueDate < row.billDate ? 'วันจ่ายต้องไม่ก่อนวันที่ในบิล' : skip(row) ? '' : !monthOf(row) ? 'ใบกำกับนี้เกิน 6 เดือน ใช้สิทธิ์ภาษีซื้อไม่ได้แล้ว ให้เลือก “ไม่มี” ถ้าเคยยื่นไปแล้วให้เลือก “เดือนเดียวกับวันที่ในบิล”' : vatMonthBad(row.billDate, monthOf(row)),
    ask: async row => {
      const bad = billIssues(po, row, orders), ym = monthOf(row)
      if (ym && ym !== row.billDate.slice(0, 7) && ym !== po.vatMonth && !await confirmDialog({ title: '🖊 ใบกำกับของเดือนก่อน', message: `ระบบจะนับภาษีซื้อของใบนี้ในเดือน<b>${monFull(ym)}</b><br><br>ให้เขียนบนใบกำกับว่า<br><b>“${vatStamp(ym)}”</b>`, confirmText: 'รับทราบ บันทึก', cancelText: 'กลับไปแก้' })) return false
      return bad.length ? confirmDialog({ title: '⚠️ บิลไม่ตรงกับใบสั่งซื้อ', message: `ตรวจก่อนบันทึก${list(bad)}`, confirmText: 'ถูกแล้ว บันทึกต่อ', cancelText: 'กลับไปแก้' }) : true
    },
    toSave: row => ({ ...row, vatMonth: monthOf(row), dueDate: row.dueDate || dueFrom(row.billDate, terms) }),
  }, po, { reload })
}

export function openPay(po, { orders = [], reload } = {}) {
  const bad = billIssues(po, po, orders), parts = po.cat === 'parts'
  openModal({
    title: '💸 จ่ายบิลผู้ขาย', size: 'sm', confirmText: 'บันทึกว่าจ่ายแล้ว',
    body: `<div style="font-size:0.88rem;overflow-wrap:anywhere"><b>${escHtml(po.supplier)}</b><br>บิล ${escHtml(po.billNo)} · ${escHtml(po.title)}<div style="font-size:1.5rem;font-weight:800;margin:8px 0">${formatCurrency(po.billAmount)}</div>
      ${bad.length ? `<div style="color:var(--warning);margin-bottom:10px">⚠️ ตรวจก่อนจ่าย${list(bad)}</div>` : '<div style="color:var(--success);margin-bottom:10px">✓ บิลตรงกับใบสั่งซื้อ และรับของแล้ว</div>'}</div>
      <div class="input-group"><label class="input-label" for="pf-date">วันที่จ่าย</label><input class="input" type="date" id="pf-date" value="${todayBangkok()}" max="${todayBangkok()}"></div>
      ${po.cat === 'vehicle' ? '' : `<label style="display:flex;gap:8px;align-items:flex-start;font-size:0.85rem;margin-top:12px"><input type="checkbox" id="pf-cash" checked style="margin-top:3px"><span>ลงในกระแสเงินสดให้ด้วย<br><span style="font-size:0.75rem;color:var(--text-muted)">${parts ? 'เป็นค่าซื้ออะไหล่ ต้นทุนคิดตอนเบิกใช้' : 'นับเป็นค่าใช้จ่ายของเดือนที่จ่าย'} ถ้าเคยลงไว้ที่อื่นแล้วให้เอาติ๊กออก</span></span></label>`}`,
    async onConfirm() {
      const date = document.getElementById('pf-date')?.value, cash = !!document.getElementById('pf-cash')?.checked, desc = `${po.supplier} บิล ${po.billNo} ${po.title}`.trim(), amount = Number(po.billAmount)
      if (!date || date > todayBangkok()) { showToast('❗ ใส่วันที่จ่าย', 'error'); return false }
      if (cash && !await okToSpend({ id: '', col: 'cash_flow', date, who: '', text: desc, amt: amount, cat: '' })) return false
      try {
        const cashId = cash ? await createDoc('cash_flow', { type: 'expense', cat: parts ? 'parts_purch' : 'other_exp', date, desc, amount, poId: po.id, companyId: myEffectiveCompanyId() }) : ''
        try { await updateDocData(po._col || 'purchase_orders', po.id, { paidDate: date, paidBy: myName(), paidCashId: cashId || '' }) } catch (e) { if (cashId) await softDelete('cash_flow', cashId).catch(() => {}); throw e }
        showToast('💸 บันทึกว่าจ่ายแล้ว', 'success'); await reload?.()
      } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
    },
  })
}

/** กดจ่ายผิด: กลับเป็นค้างจ่าย และเอารายการเงินสดที่ลงให้ตอนจ่ายออก */
export async function undoPay(po, reload) {
  if (!await confirmDialog({ title: 'ยกเลิกการจ่าย', message: `บิล ${escHtml(po.billNo)} จ่ายวันที่ ${formatDate(po.paidDate)} จะกลับเป็นค้างจ่าย${po.paidCashId ? ' และเอารายการในกระแสเงินสดออก' : ''}`, confirmText: 'กลับเป็นค้างจ่าย' })) return
  try {
    await updateDocData(po._col || 'purchase_orders', po.id, { paidDate: '', paidBy: '', paidCashId: '' })
    if (po.paidCashId) await softDelete('cash_flow', po.paidCashId)
    showToast('กลับเป็นค้างจ่ายแล้ว', 'success'); await reload?.()
  } catch { showToast('บันทึกไม่สำเร็จ', 'error'); await reload?.() }
}
