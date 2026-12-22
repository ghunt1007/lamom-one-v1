// (v1.0.2766) เปิดฟอร์มแก้ค้างไว้ ระหว่างนั้น LINE/เพื่อนร่วมทีม/ซิงก์ Sheet แก้รายการเดียวกัน
// เดิมกดบันทึกแล้วทุกช่องในฟอร์มเขียนทับของใหม่ → ช่องที่ผู้ใช้ไม่ได้แตะ ให้ใช้ค่าล่าสุดแทน
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** snap = ข้อมูลตอนเปิดฟอร์ม · opened = ค่าที่อ่านจากฟอร์มตอนเปิด · data = ค่าที่อ่านตอนกดบันทึก · live = ข้อมูลล่าสุด */
export function mergeFresh({ snap, opened, data, live }) {
  const out = { ...data }, kept = []
  if (!live) return { data: out, kept }
  for (const k of Object.keys(data)) {
    if (!same(data[k], opened[k]) || same(snap[k], live[k]) || live[k] === undefined || same(live[k], data[k])) continue
    out[k] = live[k]; kept.push(k)
  }
  return { data: out, kept }
}

/** อ่านข้อมูลล่าสุด — เน็ตช้า/อ่านไม่ได้ ไม่ขวางการบันทึก (คืน null = บันทึกแบบเดิม) */
export async function readFresh(read, ms = 4000) {
  let t
  try { return await Promise.race([read(), new Promise(r => { t = setTimeout(() => r(null), ms) })]) } catch { return null } finally { clearTimeout(t) }
}
