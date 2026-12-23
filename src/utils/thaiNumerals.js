// (v1.0.1693) เลขไทย/คำอ่านตัวเลข → เลขอารบิก (แยกจาก lamiCommands.js ให้ worker ใช้ได้ — ไม่ดึงโค้ดฝั่งเบราว์เซอร์)
// เฉพาะที่ติดกับคำบอกเวลา (พิมพ์ด้วยเสียงมักได้ "บ่ายสองโมง" / "สิบโมงครึ่ง")
const NUM_WORDS = [['สิบสอง', 12], ['สิบเอ็ด', 11], ['สิบ', 10], ['เก้า', 9], ['แปด', 8], ['เจ็ด', 7], ['หก', 6], ['ห้า', 5], ['สี่', 4], ['สาม', 3], ['สอง', 2], ['หนึ่ง', 1], ['เอ็ด', 1]]
// (v1.0.2910) เงินที่พิมพ์เป็นคำ: "ดาวน์แสนนึง" "งบแปดแสนห้า" "ลดหมื่นห้า" "แสนสองหมื่น" "ครึ่งล้าน" → ตัวเลข
// แปลงเฉพาะที่มีคำอ่านตัวเลขไทยปนอยู่ ("3 แสน" คงไว้ ของเดิมอ่านได้อยู่แล้ว) · "หมื่นห้า" = 15,000
const D = { หนึ่ง: 1, นึง: 1, สอง: 2, สาม: 3, สี่: 4, ห้า: 5, หก: 6, เจ็ด: 7, แปด: 8, เก้า: 9, สิบ: 10, ครึ่ง: 0.5 }, U = { ล้าน: 1e6, แสน: 1e5, หมื่น: 1e4, พัน: 1e3 }
const DW = Object.keys(D).join('|'), UW = Object.keys(U).join('|'), NW = `(?:${DW}|\\d+(?:\\.\\d+)?)`
const MONEY = new RegExp(`(?:${NW}\\s*)?(?:${UW})(?:\\s*${NW}\\s*(?:${UW}))*(?:\\s*(?:${DW})(?!\\s*(?:คัน|คน|งวด|ปี|วัน|เดือน|โมง|ทุ่ม|ใบ|ครั้ง|ราย|เปอร์|%|สิบ|ร้อย|${UW})))?`, 'g')
export function thaiMoney(q) {
  return String(q || '').replace(MONEY, m => {
    if (!new RegExp(DW).test(m)) return m
    let sum = 0, last = 0, bare = false
    const tail = m.replace(new RegExp(`(${NW})?\\s*(${UW})\\s*`, 'g'), (_, n, u) => { bare = !n; last = U[u]; sum += (n ? D[n] ?? Number(n) : 1) * last; return '' }).trim()
    if (tail) sum += tail === 'ครึ่ง' ? last / 2 : bare && D[tail] === 1 ? 0 : D[tail] * last / 10
    return ` ${Math.round(sum)} `
  }).replace(/ {2,}/g, ' ').trim()
}
export function thaiNumerals(q) {
  let t = String(q || '').replace(/[๐-๙]/g, d => String('๐๑๒๓๔๕๖๗๘๙'.indexOf(d)))
  for (const [w, n] of NUM_WORDS) t = t.replace(new RegExp(`(บ่าย\\s*)${w}|${w}(?=\\s*(?:โมง|ทุ่ม))`, 'g'), (m, pre) => (pre || '') + n)
  return t
}
