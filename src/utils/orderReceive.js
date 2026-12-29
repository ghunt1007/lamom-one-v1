// (v1.0.3315) รับรถจากใบสั่ง ทยอยรับได้ — `qty` ในใบสั่ง = จำนวนที่ "ยังค้างรับ" เสมอ (ทุกหน้าที่นับรถกำลังมาอ่านช่องนี้อยู่แล้ว)
// จำนวนที่สั่งจริงเก็บใน orderedQty และที่รับแล้วใน receivedQty
const num = x => Math.max(0, Math.floor(Number(x) || 0))
export const vinKey = v => String(v || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase()
/** จำนวนที่สั่งทั้งใบ */
export const orderedQty = o => num(o?.orderedQty) || num(o?.qty) || 1
export const receivedQty = o => num(o?.receivedQty) || (o?.status === 'arrived' ? orderedQty(o) : 0)
export const remainQty = o => (o?.status === 'arrived' ? 0 : num(o?.qty) || 1)

/** ตรวจก่อนรับ → { vins, error } · เลขตัวถังเว้นว่างไว้ก่อนได้ แต่ห้ามซ้ำและห้ามเกินจำนวน */
export function checkReceive(o, count, vinText, stock = []) {
  const n = num(count), vins = String(vinText || '').split(/[\n,;]+/).map(v => v.trim().toUpperCase()).filter(Boolean)
  if (!n) return { vins, error: 'ใส่จำนวนคันที่มาถึง' }
  if (n > remainQty(o)) return { vins, error: `ใบนี้เหลือค้างรับ ${remainQty(o)} คัน` }
  if (vins.length > n) return { vins, error: `ใส่เลขตัวถัง ${vins.length} เลข แต่รับ ${n} คัน` }
  const short = vins.find(v => vinKey(v).length < 6)
  if (short) return { vins, error: `เลขตัวถัง ${short} สั้นเกินไป` }
  const dup = vins.find((v, i) => vins.findIndex(x => vinKey(x) === vinKey(v)) !== i)
  if (dup) return { vins, error: `เลขตัวถัง ${dup} ซ้ำกัน` }
  const sold = vins.find(v => stock.some(s => s && !s.deleted && vinKey(s.vin) === vinKey(v) && !['transit', 'incoming'].includes(s.status)))
  if (sold) return { vins, error: `เลขตัวถัง ${sold} มีในสต็อกอยู่แล้ว` }
  return { vins, error: '' }
}
/** ค่าที่ต้องบันทึกลงใบสั่งหลังรับจริง n คัน */
export function afterReceive(o, n) {
  const total = orderedQty(o), left = Math.max(0, remainQty(o) - n)
  return { orderedQty: total, receivedQty: total - left, qty: left || total, ...(left ? {} : { status: 'arrived' }) }
}
