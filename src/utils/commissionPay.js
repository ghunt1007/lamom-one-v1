// (v1.0.3347) 🏆 การจ่ายค่าคอม: เดิมปุ่ม "จ่าย" แก้เอกสารที่ไม่มีอยู่ จึงบันทึกไม่ได้เลย และยอดที่จ่ายไปแล้วเปลี่ยนตามกติกาใหม่
// ตอนนี้เก็บยอด รายการ และรถทุกคัน ณ วันที่จ่าย · ไฟล์ล้วน
const n = v => Number(v) || 0
const key = v => String(v || '').replace(/\s+/g, '').toLowerCase()

export const payId = c => `${c.month}_${key(c.salesName).replace(/[/.#$[\]]/g, '-') || 'none'}`
export const carsOf = (c, sales = []) => sales.filter(s => s.delivered && s.salesName === c.salesName && String(s.soldDate || s.date || '').startsWith(c.month)).map(s => ({ id: s.id, name: `${s.custName || ''} ${s.model || ''}`.trim() }))

/** เงินเดือนเดือนนั้นที่จ่ายแล้วและมีค่าคอมรวมอยู่ (ชื่อเต็มตรงกัน หรือชื่อต้นที่ไม่ซ้ำใคร) */
export function payrollOf(c, records = []) {
  const k = key(c.salesName), live = records.filter(r => r && !r.deleted && r.month === c.month)
  if (!k) return null
  const full = live.filter(r => key(r.staffName) === k), first = live.filter(r => key(String(r.staffName || '').trim().split(/\s+/)[0]) === k)
  const r = full[0] || (first.length === 1 ? first[0] : null)
  return r && r.status === 'paid' && n(r.allowance) > 0 ? r : null
}

/** now = { total, breakdown } คิดจากกติกาวันนี้ → สถานะจริงและสิ่งที่เปลี่ยนหลังจ่าย */
export function payState(c, now, { docs = [], records = [], sales = [] } = {}) {
  const d = docs.find(x => x && !x.deleted && x.status === 'paid' && x.id === payId(c))
  const slip = n(c.com70Total) + n(c.comFinanceTotal) // ยอดที่หน้าเงินเดือนใช้
  if (d) {
    const have = new Set(carsOf(c, sales).map(x => x.id)), had = new Set((d.cars || []).map(x => x.id))
    return { by: 'comm', paid: true, paidAt: d.paidAt || '', total: n(d.paidTotal), breakdown: d.lines || [], slip, diff: Math.round(now.total - n(d.paidTotal)), gone: (d.cars || []).filter(x => !have.has(x.id)), added: carsOf(c, sales).filter(x => !had.has(x.id)) }
  }
  const p = payrollOf(c, records)
  if (p && slip) return { by: 'payroll', paid: true, paidAt: p.paidAt || '', total: slip, breakdown: [{ label: 'ค่าคอมที่กรอกในใบจอง จ่ายพร้อมเงินเดือน', amount: slip }], slip, diff: 0, gone: [], added: [] }
  return { by: '', paid: false, paidAt: '', total: now.total, breakdown: now.breakdown, slip, diff: 0, gone: [], added: [] }
}
