// (v1.0.3301) รายการเงินที่กรอกเอง ที่เดียวทั้งโปรแกรม: กระแสเงินสดและปิดงบใช้ฟอร์มเดียวกัน แล้วไหลไปกำไรขาดทุน LAMI และ LINE
import { todayBangkok } from './format.js'
import { okToSpend } from './moneyGuard.js'
import { SPREAD_CATS } from './opex.js'

export const CASH_INCOME = { vehicle_sale: '🚗 ขายรถ', service: '🔧 งานซ่อม', parts: '🔩 อะไหล่', insurance: '🛡 ประกัน', finance_comm: '💳 ค่าคอมไฟแนนซ์', asset_sale: '🏢 ขายสินทรัพย์', other_income: '💰 รายรับอื่น' }
export const CASH_EXPENSE = { cogs: '📦 ต้นทุนรถ', salary: '👤 เงินเดือน', rent: '🏢 ค่าเช่า', marketing: '📣 การตลาด', parts_purch: '🔩 ซื้ออะไหล่', utilities: '💡 ค่าน้ำค่าไฟ', staff_loan: '💸 ให้พนักงานเบิก', asset: '🏢 ซื้อสินทรัพย์', tax: '🏛 นำส่งภาษี', other_exp: '📋 รายจ่ายอื่น' }
export const CASH_LABEL = { ...CASH_INCOME, ...CASH_EXPENSE, staff_back: '💸 หักคืนเงินกู้พนักงาน', vendor_back: '↩ ผู้ขายโอนคืน' }

export const CASH_FORM = {
  icon: '💸', addText: 'เพิ่มรายการเงิน', editText: 'แก้รายการเงิน', col: 'cash_flow', scoped: true, nameOf: r => r.desc,
  fields: [
    { key: 'cat', label: 'หมวด', type: 'select', required: true, options: { ...Object.fromEntries(Object.entries(CASH_INCOME).map(([k, v]) => [k, `รับ ${v}`])), ...Object.fromEntries(Object.entries(CASH_EXPENSE).map(([k, v]) => [k, `จ่าย ${v}`])) } },
    { key: 'date', label: 'วันที่', type: 'date', required: true },
    { key: 'desc', label: 'รายละเอียด', required: true, wide: true },
    { key: 'amount', label: 'จำนวนเงิน (บาท)', type: 'number', required: true },
    // (v1.0.3393) เช่น ประกันภัยทั้งปี ค่าเช่าล่วงหน้า
    { key: 'spread', label: 'รายจ่ายนี้ใช้ได้กี่เดือน', type: 'select', options: { 1: 'เดือนเดียว', 3: '3 เดือน', 6: '6 เดือน', 12: '12 เดือน เช่น ประกันทั้งปี', 24: '24 เดือน' } },
  ],
  defaults: () => ({ cat: 'rent', date: todayBangkok(), spread: '1' }), formValue: r => ({ ...r, spread: String(r.spread || 1) }),
  // (v1.0.3330) ถามก่อนถ้าอาจจ่ายซ้ำหรือเดือนนั้นปิดงบแล้ว · แก้แค่ข้อความไม่ต้องถามอีก
  ask: (row, r) => r && r.date === row.date && Number(r.amount) === row.amount ? true : okToSpend({ id: r?.id || '', col: 'cash_flow', date: row.date, who: '', text: row.desc, amt: row.amount, cat: '' }, row.cat in CASH_INCOME ? { all: [] } : {}),
  toSave: row => ({ ...row, spread: SPREAD_CATS.includes(row.cat) ? Number(row.spread) || 1 : 1, type: row.cat in CASH_INCOME ? 'income' : 'expense' }),
}
