// (v1.0.3401) เช็คที่ลูกค้าจ่าย: ยังไม่ใช่เงินจนกว่าธนาคารจะเคลียร์ (โปรแกรมบัญชีทั่วไปแยกเช็ครอเรียกเก็บไว้ต่างหาก)
// ใบเก่าที่ไม่ได้จดเลขเช็คไว้ นับแบบเดิม · ไฟล์ล้วน ห้าม import ฐานข้อมูล
const day = v => String(v || '').slice(0, 10)

/** วันที่เงินก้อนนี้เป็นเงินจริง · เช็คที่ยังไม่เข้าบัญชี = '' */
export const gotOn = p => p?.method === 'cheque' && p.cheque ? p.cheque.clearedAt || '' : p?.time || ''

/** เช็คที่ยังไม่เข้าบัญชี เรียงตามวันที่บนเช็ค · ready = ถึงวันที่นำเข้าได้แล้ว · late = เลยมาเกิน 3 วัน ควรถามธนาคาร */
export const chequesWaiting = (payments = [], today) => (payments || []).filter(p => p && !p.deleted && p.method === 'cheque' && p.cheque && !p.cheque.clearedAt)
  .map(p => { const d = day(p.cheque.date), over = d ? Math.round((Date.parse(today) - Date.parse(d)) / 864e5) : 0; return { p, date: d, ready: over >= 0, late: over > 3 } })
  .sort((a, b) => a.date.localeCompare(b.date))

export const chequeBad = c => !String(c.no || '').trim() ? 'ใส่เลขที่เช็ค' : !/^\d{4}-\d{2}-\d{2}$/.test(c.date || '') ? 'ใส่วันที่บนเช็ค' : ''

/** เช็คคืน: เงินก้อนนั้นออกจากยอดที่รับ แล้วกลับมาเป็นบิลรอเก็บ → [{ col, id?, patch }] */
export const bounceBill = (p, by, now) => ({ customer: p.customer || 'ลูกค้า', phone: p.phone || '', desc: `เช็คคืน ${p.cheque?.no || ''} ${p.desc && p.desc !== '—' ? p.desc : ''}`.replace(/\s+/g, ' ').trim(), amount: Number(p.amount) || 0, createdAt: now, createdBy: by, fromPayment: p.id, companyId: p.companyId || null })

/** บรรทัดเช้าของเจ้าของและการเงิน: เช็คที่ถึงวันนำเข้าแล้ว */
export function chequeMorningLine(payments, today) {
  const l = chequesWaiting(payments, today).filter(c => c.ready), late = l.filter(c => c.late).length
  return !l.length ? '' : `🧾 เช็คนำเข้าบัญชีได้แล้ว ${l.length} ใบ ฿${Math.round(l.reduce((a, c) => a + (Number(c.p.amount) || 0), 0)).toLocaleString('en-US')}${late ? ` เลยมาเกิน 3 วัน ${late} ใบ` : ''} กดที่จุดรับเงินเมื่อเงินเข้า`
}
