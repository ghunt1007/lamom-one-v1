// (v1.0.3334) หน้าต่างลงบิลผู้ขายและกดจ่าย ใช้กับใบสั่งซื้อ
import { openRecord } from './recordForm.js'
import { openModal, confirmDialog } from './modal.js'
import { showToast } from '../core/store.js'
import { listDocs, listLive, createDoc, updateDocData, softDelete } from '../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../core/companyScope.js'
import { escHtml } from './escape.js'
import { formatCurrency, formatDate, todayBangkok } from './format.js'
import { vendorRows, vendorKey } from './vendorBook.js'
import { accLine, accWarnings, last4 } from './vendorPay.js'
import { billIssues, dueFrom, hasBill } from './payables.js'
import { creditPlan } from './vendorCredit.js'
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

async function payTo(po, orders) {
  const f = companyScopeFilters(), [suppliers, vendors, staff, pii] = await Promise.all([listLive('suppliers', [], 'name', 'asc', 500).catch(() => []), listLive('vendors', f, 'name', 'asc', 500).catch(() => []),
    listLive('staff', [], 'firstName', 'asc', 500).catch(() => []), listDocs('staff_pii', f, 'updatedAt', 'desc', 500).catch(() => [])])
  const rows = vendorRows({ suppliers, vendors, orders, year: todayBangkok().slice(0, 4) }), k = vendorKey(po.supplier), v = rows.find(r => r.key === k || (r.aka || []).some(a => vendorKey(a) === k)), name = new Map(staff.map(s => [s.id, [s.firstName, s.lastName].filter(Boolean).join(' ')]))
  return { v, ...accWarnings(v, { vendors: rows, staff: pii.map(p => ({ name: name.get(p.id) || 'ในร้าน', bankAccount: p.bankAccount })) }) }
}

/** ลงว่าจ่ายบิลแล้ว พร้อมรายการกระแสเงินสด · ใช้ทั้งปุ่มจ่ายและตอนจับคู่กับเงินออกในธนาคาร */
export async function markPaid(po, { date, cash = po.cat !== 'vehicle', acc = '', extra = {}, orders = [po] }) {
  // (v1.0.3392) หักใบลดหนี้ที่ค้างของผู้ขายรายนี้ แล้วจดไว้ในใบที่จ่ายว่าใช้ใบไหนไป
  const less = creditPlan(orders).of.get(po.id), desc = `${po.supplier} บิล ${po.billNo} ${po.title}`.trim(), amount = Math.round((Number(po.billAmount) - (less?.sum || 0)) * 100) / 100
  const cashId = cash && amount > 0 ? await createDoc('cash_flow', { type: 'expense', cat: po.cat === 'parts' ? 'parts_purch' : 'other_exp', date, desc, amount, poId: po.id, companyId: myEffectiveCompanyId() }) : ''
  try { await updateDocData(po._col || 'purchase_orders', po.id, { paidDate: date, paidBy: myName(), paidCashId: cashId || '', paidAcc: acc, ...(less ? { paidCut: less.sum, paidCredits: less.list.map(c => c.id) } : {}), ...extra }) } catch (e) { if (cashId) await softDelete('cash_flow', cashId).catch(() => {}); throw e }
}

export async function openPay(po, { orders = [], reload } = {}) {
  const less = creditPlan(orders).of.get(po.id), net = Math.round((Number(po.billAmount) - (less?.sum || 0)) * 100) / 100
  const bad = billIssues(po, po, orders), parts = po.cat === 'parts', to = await payTo(po, orders)
  const { el } = openModal({
    title: '💸 จ่ายบิลผู้ขาย', size: 'sm', confirmText: 'บันทึกว่าจ่ายแล้ว',
    body: `<div style="font-size:0.88rem;overflow-wrap:anywhere"><b>${escHtml(po.supplier)}</b><br>บิล ${escHtml(po.billNo)} · ${escHtml(po.title)}<div style="font-size:1.5rem;font-weight:800;margin:8px 0">${formatCurrency(net)}</div>${less ? `<div style="margin:-4px 0 8px;color:var(--text-muted);font-size:0.82rem">ยอดบิล ${formatCurrency(po.billAmount)} หักใบลดหนี้ ${less.list.map(c => `${escHtml(c.no)} ${formatCurrency(c.amt)}`).join(' และ ')}</div>` : ''}
      ${bad.length ? `<div style="color:var(--warning);margin-bottom:10px">⚠️ ตรวจก่อนจ่าย${list(bad)}</div>` : '<div style="color:var(--success);margin-bottom:10px">✓ บิลตรงกับใบสั่งซื้อ และรับของแล้ว</div>'}
      ${accLine(to.v) ? `<div style="margin-bottom:10px">🏦 โอนเข้า <b>${escHtml(accLine(to.v))}</b></div>` : ''}
      ${to.note.length ? `<div style="color:var(--text-muted);margin-bottom:10px">ℹ️ ${to.note.map(escHtml).join(' · ')}</div>` : ''}
      ${to.stop.length ? `<div style="color:var(--danger);margin-bottom:8px">🛑 ตรวจบัญชีก่อนโอน${list(to.stop)}</div><label style="display:flex;gap:8px;align-items:flex-start;margin-bottom:12px"><input type="checkbox" id="pf-called" style="margin-top:3px"><span>โทรยืนยันกับผู้ขายที่เบอร์เดิม${to.v.phone ? ` ${escHtml(to.v.phone)}` : ''} แล้ว</span></label>` : ''}</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(130px,100%),1fr));gap:12px"><div class="input-group" style="margin:0"><label class="input-label" for="pf-how">จ่ายด้วย</label><select class="input" id="pf-how"><option value="">โอนหรือเงินสด</option><option value="cheque">เช็ค</option></select></div>
      <div class="input-group" id="pf-nobox" style="margin:0;display:none"><label class="input-label" for="pf-no">เลขที่เช็ค</label><input class="input" id="pf-no" inputmode="numeric"></div>
      <div class="input-group" style="margin:0"><label class="input-label" for="pf-date" id="pf-dl">วันที่จ่าย</label><input class="input" type="date" id="pf-date" value="${todayBangkok()}" max="${todayBangkok()}"></div></div>
      ${po.cat === 'vehicle' ? '' : `<label style="display:flex;gap:8px;align-items:flex-start;font-size:0.85rem;margin-top:12px"><input type="checkbox" id="pf-cash" checked style="margin-top:3px"><span>ลงในกระแสเงินสดให้ด้วย<br><span style="font-size:0.75rem;color:var(--text-muted)">${parts ? 'เป็นค่าซื้ออะไหล่ ต้นทุนคิดตอนเบิกใช้' : 'นับเป็นค่าใช้จ่ายของเดือนที่จ่าย'} ถ้าเคยลงไว้ที่อื่นแล้วให้เอาติ๊กออก</span></span></label>`}`,
    async onConfirm() {
      const date = document.getElementById('pf-date')?.value, cash = !!document.getElementById('pf-cash')?.checked, desc = `${po.supplier} บิล ${po.billNo} ${po.title}`.trim(), amount = net, cheque = document.getElementById('pf-how')?.value === 'cheque', no = document.getElementById('pf-no')?.value.trim()
      if (cheque && !no) { showToast('❗ ใส่เลขที่เช็ค', 'error'); return false }
      if (!cheque && to.stop.length && !document.getElementById('pf-called')?.checked) { showToast('❗ โทรยืนยันเลขบัญชีกับผู้ขายก่อน แล้วติ๊กช่องยืนยัน', 'error'); return false }
      if (!date || !cheque && date > todayBangkok()) { showToast('❗ ใส่วันที่จ่าย', 'error'); return false }
      if (cash && !await okToSpend({ id: '', col: 'cash_flow', date, who: '', text: desc, amt: amount, cat: '' })) return false
      try {
        await markPaid(po, { date, cash, orders, acc: cheque ? '' : last4(to.v?.payAccNo), extra: cheque ? { paidCheque: { no, givenAt: todayBangkok() } } : to.stop.length ? { paidAccOk: `${myName()} ยืนยันเลขบัญชีกับผู้ขายแล้ว` } : {} })
        showToast(cheque && date > todayBangkok() ? `💸 จดเช็คแล้ว เงินจะออก ${formatDate(date)}` : '💸 บันทึกว่าจ่ายแล้ว', 'success'); await reload?.()
      } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
    },
  })
  // (v1.0.3406) จ่ายด้วยเช็คล่วงหน้าได้ เงินออกตามวันที่บนเช็ค
  const how = el.querySelector('#pf-how'), date = el.querySelector('#pf-date')
  how.addEventListener('change', () => {
    const c = how.value === 'cheque'
    el.querySelector('#pf-nobox').style.display = c ? '' : 'none'; el.querySelector('#pf-dl').textContent = c ? 'วันที่บนเช็ค' : 'วันที่จ่าย'
    if (c) date.removeAttribute('max'); else { date.max = todayBangkok(); if (date.value > date.max) date.value = date.max }
  })
}

/** กดจ่ายผิด: กลับเป็นค้างจ่าย และเอารายการเงินสดที่ลงให้ตอนจ่ายออก */
export async function undoPay(po, reload) {
  if (!await confirmDialog({ title: 'ยกเลิกการจ่าย', message: `บิล ${escHtml(po.billNo)} จ่ายวันที่ ${formatDate(po.paidDate)} จะกลับเป็นค้างจ่าย${po.paidCashId ? ' และเอารายการในกระแสเงินสดออก' : ''}`, confirmText: 'กลับเป็นค้างจ่าย' })) return
  try {
    await updateDocData(po._col || 'purchase_orders', po.id, { paidDate: '', paidBy: '', paidCashId: '', paidAcc: '', paidAccOk: '', paidCheque: null, paidCut: 0, paidCredits: [] })
    if (po.paidCashId) await softDelete('cash_flow', po.paidCashId)
    showToast('กลับเป็นค้างจ่ายแล้ว', 'success'); await reload?.()
  } catch { showToast('บันทึกไม่สำเร็จ', 'error'); await reload?.() }
}
