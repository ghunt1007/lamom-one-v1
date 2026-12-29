// (v1.0.3389) เงินในบัญชีธนาคารที่ไม่มีใบในระบบ: ค่าธรรมเนียม ดอกเบี้ย โอนระหว่างบัญชี
// เดิมเลือก "รายการอื่น" แล้วเงินหายไปจากกระแสเงินสดและกำไร · ไฟล์ล้วน ห้าม import ฐานข้อมูล
export const OTHERS = {
  fee: { label: 'ค่าธรรมเนียมธนาคาร', out: true, cat: 'other_exp' },
  intout: { label: 'ดอกเบี้ยจ่าย', out: true, cat: 'other_exp' },
  intin: { label: 'ดอกเบี้ยรับ', out: false, cat: 'other_income' },
  own: { label: 'โอนระหว่างบัญชีของร้าน' },
  none: { label: 'อย่างอื่น ไม่ต้องลงบัญชี' },
}
export const othersFor = amount => Object.entries(OTHERS).filter(([, o]) => o.out === undefined || o.out === amount < 0)

const FEE = /ค่าธรรมเนียม|ค่าบริการ\s*(?:sms|รายเดือน|รายปี)|ค่ารักษาบัญชี|\bfee\b|service charge/i
const INT = /ดอกเบี้ย|\binterest\b/i
/** อ่านจากคำในรายการ · ดอกเบี้ยจ่ายไม่เดาให้ เพราะอาจลงไว้แล้วในสินเชื่อสต็อกหรือค่างวด · ค่าธรรมเนียมก้อนใหญ่ให้คนดู */
export function guessOther(t) {
  const d = String(t?.desc || ''), a = Number(t?.amount) || 0
  if (a < 0 && a >= -2000 && FEE.test(d)) return 'fee'
  return a > 0 && a <= 20000 && INT.test(d) && !FEE.test(d) ? 'intin' : ''
}
/** รายการที่ยังไม่มีคู่และเดาได้จากคำ → แถวแบบเดียวกับคู่ที่แน่ใจ */
export const otherPlan = (txns = [], { sure = [], unsure = [] } = {}) => {
  const busy = new Set([...sure, ...unsure].map(x => x.t))
  return txns.filter(t => t && !t.deleted && !t.matched && !busy.has(t)).flatMap(t => { const k = guessOther(t); return k ? [{ t, b: { id: 'other:' + t.id, kind: 'other', other: k, desc: OTHERS[k].label, amount: t.amount }, why: ['อ่านจากชื่อรายการ'] }] : [] })
}
/** ที่ต้องลงในกระแสเงินสด · null = ไม่ใช่รายรับรายจ่าย */
export const otherCash = (t, k) => OTHERS[k]?.cat ? { type: OTHERS[k].out ? 'expense' : 'income', cat: OTHERS[k].cat, date: String(t.date).slice(0, 10), desc: `${OTHERS[k].label} ${t.desc || ''}`.trim(), amount: Math.abs(Number(t.amount) || 0), bankTxnId: t.id } : null

/** ค่าใช้จ่ายยอดเท่ากันที่เคยกรอกเองไว้แล้วใกล้วันนั้น */
export const typedAlready = (manual = [], amount, date) => manual.find(m => m && !m.deleted && !m.poId && m.type === 'expense' && Math.round(Number(m.amount) * 100) === Math.round(Math.abs(amount) * 100) && Math.abs(Date.parse(m.date) - Date.parse(date)) <= 14 * 864e5)
