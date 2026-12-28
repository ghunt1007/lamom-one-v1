// (v1.0.3306) รายการตรวจรถก่อนส่งมอบ · ไฟล์ล้วน
export const PDI_STATUS = { pending: ['รอตรวจ', '⏳', 'primary'], inprogress: ['กำลังตรวจ', '🔧', 'warning'], failed: ['ไม่ผ่าน', '❌', 'danger'], rectified: ['แก้ไขแล้ว รอตรวจซ้ำ', '🔁', 'accent'], passed: ['ผ่านแล้ว', '✅', 'success'] }
export const PDI_CHECKS = [
  ['ภายนอก', ['สีตัวถัง ไม่มีรอย/บุบ', 'กระจกหน้า-หลัง ไม่มีรอยแตก', 'ไฟหน้า-หลัง ครบถ้วน', 'ยางและล้อ สภาพดี', 'กันชน และชิ้นส่วนภายนอก', 'ฝากระโปรง เปิด-ปิดปกติ']],
  ['ภายใน', ['เบาะและซุ้มล้อ ไม่มีรอย', 'ระบบ Infotainment ทำงานปกติ', 'เครื่องปรับอากาศ ทำงานปกติ', 'กระจกไฟฟ้า ครบทุกบาน', 'Safety belt ครบทุกเส้น', 'Airbag warning light ปกติ']],
  ['ระบบไฟฟ้าและแบตเตอรี่', ['ชาร์จแบตฯ ไม่มีข้อผิดพลาด', 'State of Health แบตฯ > 95%', 'แผง BMS ไม่มี error', 'ระบบ Regen ทำงานปกติ', 'Port ชาร์จ AC/DC ปกติ']],
  ['ขับขี่และความปลอดภัย', ['ระบบเบรก ABS ทำงานปกติ', 'ESP/Traction Control ปกติ', 'ADAS (Lane Keep, ACC) ปกติ', 'พวงมาลัย Power Steering ปกติ', 'ระบบ Over-the-Air อัพเดตล่าสุด']],
  ['เอกสารและอุปกรณ์', ['คู่มือรถและใบรับประกัน', 'สมุดบริการ', 'สายชาร์จ Type2 และ Adapter', 'กุญแจสำรอง', 'ยางอะไหล่หรืออุปกรณ์เสริม']],
]
export const PDI_ITEMS = PDI_CHECKS.flatMap(([, items], g) => items.map((label, i) => ({ key: `${g}-${i}`, label })))
// ใบเก่าเก็บด้วยรหัสย่อจากชื่อข้อ ซึ่งสองข้อที่ขึ้นต้นด้วย "กระจก" ได้รหัสเดียวกัน จึงติ๊กได้ข้อเดียว · อ่านให้ข้อแรก ข้อหลังให้ตรวจใหม่
const oldKey = s => { let b = ''; for (const c of new TextEncoder().encode(s)) b += String.fromCharCode(c); return btoa(b).slice(0, 20) }
export function readItems(p) {
  if (p?.items && !Array.isArray(p.items)) return { ...p.items }
  const out = {}, used = new Set()
  for (const { key, label } of PDI_ITEMS) { const k = oldKey(label), v = p?.checks?.[k]; if (v && !used.has(k)) { out[key] = v; used.add(k) } }
  return out
}
export function pdiSummary(items = {}) {
  const left = PDI_ITEMS.filter(i => !items[i.key]), bad = PDI_ITEMS.filter(i => items[i.key] === 'fail')
  return { left, bad, done: PDI_ITEMS.length - left.length, total: PDI_ITEMS.length, ok: !left.length && !bad.length }
}
/** ผ่านแล้วรถควรอยู่สถานะไหน — คันที่จองหรือขายแล้วต้องไม่ถูกปล่อยกลับมาขาย ('' = ไม่ต้องเปลี่ยน) */
export const afterPass = v => v && ['pdi', 'transit'].includes(v.status) ? (v.hold?.customer ? 'reserved' : 'available') : ''
