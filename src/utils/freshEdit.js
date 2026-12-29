// (v1.0.2766) เปิดฟอร์มแก้ค้างไว้ ระหว่างนั้น LINE/เพื่อนร่วมทีม/ซิงก์ Sheet แก้รายการเดียวกัน
// เดิมกดบันทึกแล้วทุกช่องในฟอร์มเขียนทับของใหม่ → ช่องที่ผู้ใช้ไม่ได้แตะ ให้ใช้ค่าล่าสุดแทน
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** snap = ข้อมูลตอนเปิดฟอร์ม · opened = ค่าที่อ่านจากฟอร์มตอนเปิด · data = ค่าที่อ่านตอนกดบันทึก · live = ข้อมูลล่าสุด */
export function mergeFresh({ snap, opened, data, live }) {
  const out = { ...data }, kept = []
  if (!live) return { data: out, kept }
  for (const k of Object.keys(data)) {
    if (k === 'notes' && !same(data[k], opened[k])) { out[k] = mergeText(snap[k], data[k], live[k]); if (!same(out[k], data[k])) kept.push(k); continue }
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

/** (v1.0.2767) โน้ต: ระหว่างที่พิมพ์อยู่ มีคนอื่นเขียนต่อท้าย → เก็บส่วนที่เขาเพิ่มไว้ด้วย · เขาแก้แบบอื่น = ใช้ของคนที่กดบันทึก */
export function mergeText(before, mine, live) {
  const b = String(before || '').trim(), m = String(mine || '').trim(), l = String(live || '').trim()
  if (l === b || l === m || !l.startsWith(b)) return m
  const added = l.slice(b.length).trim()
  return m.includes(added) ? m : (m ? `${m}\n${added}` : added)
}

/** ผลตรวจรถ: ข้อที่ฉันไม่ได้แตะ ใช้ผลล่าสุดของคนอื่น */
export function mergeChecklist(before, mine, live) {
  if (!live) return mine
  return Object.fromEntries(Object.entries(mine).map(([k, items]) => [k, items.map((it, i) => {
    const l = live[k]?.[i]
    return l && l.text === it.text && it.status === before?.[k]?.[i]?.status ? { ...it, status: l.status } : it
  })]))
}

/** (v1.0.2768) ยกเลิกการบันทึก: คืนค่าเดิมเฉพาะช่องที่ยังเป็นค่าที่เราใส่ — มีคนแก้หลังจากนั้นแล้ว ไม่แตะ */
export function undoPatch(patch, before, live) {
  return Object.fromEntries(Object.keys(patch).filter(k => !live || same(live[k], patch[k])).map(k => [k, before?.[k] ?? '']))
}

const blank = v => v === undefined || v === null || v === ''
/** (v1.0.3342) เขียนเฉพาะช่องที่แก้จริง · ช่างเลื่อนสถานะไปแล้วระหว่างที่อีกคนเปิดฟอร์มค้าง กดบันทึกจะไม่ดึงสถานะกลับ */
export const onlyChanged = (data, snap) => Object.fromEntries(Object.entries(data).filter(([k, v]) => !(blank(v) && blank(snap?.[k])) && !same(v, snap?.[k])))
