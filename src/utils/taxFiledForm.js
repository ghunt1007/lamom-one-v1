// (v1.0.3391) หน้าต่าง "ยื่นแล้ว" อันเดียวของปฏิทินภาษีและหน้าสรุปภาษี
import { createDoc, updateDocData } from '../core/db.js'
import { myEffectiveCompanyId } from '../core/companyScope.js'
import { openRecord } from './recordForm.js'
import { filingsOf, kindOf } from './taxPaid.js'
import { formatDate, formatCurrency, todayBangkok } from './format.js'
import { escHtml } from './escape.js'
import { confirmDialog } from './modal.js'
import { lateFee, onlineOf } from './taxDeadlines.js'

/** x = { key, title, category, date } · old = รายการเดิมในปฏิทิน (ถ้ามี) · suggest = ยอดที่ระบบคิดได้ */
export function openFiled(x, { old = null, suggest = 0, reload } = {}) {
  const today = todayBangkok(), pays = !!kindOf(x.key), v = { paidDate: today, paidAmount: suggest > 0 ? Math.round(suggest * 100) / 100 : '' }
  openRecord({
    icon: '✅', addText: 'ยื่นแล้ว', editText: 'ยื่นแล้ว', step: true, col: 'compliance_events', scoped: true, nameOf: () => x.title,
    defaults: () => v, formValue: () => v,
    detail: () => '',
    fields: [{ key: 'paidDate', label: `${x.title} ยื่นวันที่`, type: 'date', required: true, wide: true }, ...(pays ? [{ key: 'paidAmount', label: 'จ่ายไปเท่าไร (บาท) ไม่มียอดต้องจ่ายเว้นว่างได้', type: 'number', wide: true }] : [])],
    check: r => r.paidDate > today ? 'วันที่ยื่นยังไม่ถึง' : '',
    // (v1.0.3400) ยื่นช้ามีเงินเพิ่ม ถามก่อนว่ายอดที่ใส่รวมแล้วหรือยัง
    ask: r => { const f = lateFee(x.key, onlineOf(x) || x.date, r.paidDate, r.paidAmount); return f ? confirmDialog({ title: '⏰ ยื่นหลังกำหนด', message: `มีเงินเพิ่มอย่างน้อยราว <b>${formatCurrency(f.fee)}</b> (1.5% × ${f.months} เดือน)<br>ยังไม่รวมเบี้ยปรับและค่าปรับที่สรรพากรคิด ให้ใส่ยอดที่จ่ายจริงตามใบเสร็จ`, confirmText: 'ยอดนี้ตรงใบเสร็จ', cancelText: 'กลับไปแก้' }) : true },
    toSave: r => ({ title: x.title, category: x.category || 'ภาษี', dueDate: x.date, responsible: old?.responsible || 'ฝ่ายบัญชี', status: 'done', key: x.key, auto: true, desc: `ยื่นแล้ว ${formatDate(r.paidDate)}`, paidDate: r.paidDate, paidAmount: Number(r.paidAmount) || 0 }),
    // หน้าสรุปภาษีและช่องเลือกเดือนภาษีซื้อของบิลอ่านจาก tax_filings
    after: async (_, d) => { for (const baseId of filingsOf(x.key)) await createDoc('tax_filings', { baseId, status: x.date && d.paidDate > (onlineOf(x) || x.date) ? 'late' : 'filed', filedDate: d.paidDate, companyId: myEffectiveCompanyId() }) },
  }, old, { reload })
}

/** กดยื่นผิด: กลับเป็นยังไม่ยื่นทุกหน้า และเอายอดที่จ่ายออก */
export async function undoFiled(e) {
  await updateDocData('compliance_events', e.id, { status: 'pending', paidAmount: 0, paidDate: '' })
  for (const baseId of filingsOf(e.key)) await createDoc('tax_filings', { baseId, status: 'pending', filedDate: null, companyId: myEffectiveCompanyId() })
}
