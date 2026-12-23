// (v1.0.1995) ชื่อสำหรับทักลูกค้า "สวัสดีครับคุณ<ชื่อ>" — ตัดคำนำหน้าออกก่อน
// ชื่อจาก Sheet/ฟอร์มมักมี "คุณ" "นาย" "นางสาว" "น.ส." ติดมา ถ้าไม่ตัดจะได้ "คุณนายสมชาย" / "คุณคุณวิภา"
const TITLE = /^(?:คุณ|นางสาว|นาย|นาง|น\.ส\.?|ด\.ช\.|ด\.ญ\.|เด็กชาย|เด็กหญิง|mr\.?|mrs\.?|ms\.?|miss|k\.)\s*/i
// สระ/วรรณยุกต์ที่วางบนหรือล่างอักษรไม่ขึ้นต้นคำได้ — เจอแปลว่าตัดผิด (เช่น "นายิกา" ไม่ใช่ "นาย"+"ิกา")
const MARK = /^[ะาำๅัิ-ฺ็-๎]/
export function stripTitle(n) {
  let s = String(n || '').trim()
  for (let i = 0; i < 2; i++) { // "คุณนายสมชาย" → ตัดได้ 2 ชั้น
    const m = s.match(TITLE)
    if (!m) break
    const rest = s.slice(m[0].length)
    if (rest.length < 2 || MARK.test(rest)) break
    s = rest
  }
  return s
}
// คำแรกหลังตัดคำนำหน้า · "ลูกค้า..." (ชื่อชั่วคราว) ถือว่าไม่มีชื่อ
export function greetFirst(n) {
  const w = stripTitle(n).split(/\s+/)[0] || ''
  return w && !/^ลูกค้า/.test(w) ? w : ''
}
