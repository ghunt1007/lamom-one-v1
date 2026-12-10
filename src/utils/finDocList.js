// (v1.0.2076) เอกสารยื่นไฟแนนซ์รถยนต์ แยกตามอาชีพลูกค้า — ใช้ทั้งหน้า "ยื่นไฟแนนซ์" (ติ๊กว่าได้อะไรแล้ว),
// LINE ("เอกสารไฟแนนซ์ เจ้าของกิจการ") และ LAMI · ไฟล์นี้ pure (ไม่แตะ db) worker import ได้
// รายการคือชุดที่ไฟแนนซ์ส่วนใหญ่ขอ — แต่ละแห่งอาจขอเพิ่ม (ข้อความบอกลูกค้าตรงๆ)
// แก้รายการเอกสาร: แก้ใน OCC_DOCS ด้านล่างได้เลย (ชื่อเอกสารที่ติ๊กไว้ในใบเก่าจะยังอยู่ถ้าชื่อเดิม)

export const BASE_DOCS = ['บัตรประชาชน', 'ทะเบียนบ้าน']

// key ตรงกับ OCCUPATIONS ใน financeMatch.js
export const OCC_DOCS = {
  'ราชการ/รัฐวิสาหกิจ': ['สลิปเงินเดือน หรือหนังสือรับรองเงินเดือน', 'Statement บัญชีเงินเดือน 3 เดือน'],
  'พนักงานบริษัทเอกชน': ['สลิปเงินเดือน หรือหนังสือรับรองเงินเดือน', 'Statement บัญชีเงินเดือน 3-6 เดือน'],
  'ธุรกิจส่วนตัว/เจ้าของกิจการ': ['หนังสือรับรองบริษัท / ทะเบียนการค้า', 'Statement บัญชีกิจการ 6 เดือน', 'รูปถ่ายร้าน/สถานที่ทำกิจการ'],
  'ฟรีแลนซ์/อาชีพอิสระ': ['หลักฐานรายได้ (50 ทวิ / สัญญาจ้าง / ใบแจ้งหนี้)', 'Statement บัญชีที่รับเงิน 6 เดือน'],
  'เกษตรกร': ['ทะเบียนเกษตรกร หรือเอกสารสิทธิ์ที่ดิน', 'Statement บัญชี 6 เดือน'],
}

// ใบเก่าที่ยังไม่ได้เลือกอาชีพ — ชุดเดิมของหน้านี้ (ให้ที่ติ๊กไว้แล้วยังแสดงครบ)
export const LEGACY_DOCS = ['บัตรประชาชน', 'สลิปเงินเดือน', 'Statement 3 เดือน', 'ทะเบียนบ้าน']

export const EXTRA_NOTES = [
  'แต่งงานแล้ว: บัตรประชาชน + ทะเบียนสมรสของคู่สมรส',
  'ถ้าไฟแนนซ์ขอผู้ค้ำ: เอกสารชุดเดียวกันของผู้ค้ำ',
]

export function docsFor(occupation) {
  const extra = OCC_DOCS[occupation]
  return extra ? [...BASE_DOCS, ...extra] : LEGACY_DOCS.slice()
}

// "เจ้าของกิจการ" / "ค้าขาย" / "ข้าราชการ" / "ฟรีแลนซ์" → key ใน OCC_DOCS · ไม่เจอ = ''
const OCC_WORDS = [
  [/ราชการ|รัฐวิสาหกิจ|ครู|ทหาร|ตำรวจ|พยาบาล/, 'ราชการ/รัฐวิสาหกิจ'],
  [/เจ้าของ(?:กิจการ|ร้าน|ธุรกิจ|บริษัท)?|ธุรกิจ(?:ส่วนตัว)?|กิจการ|ค้าขาย|แม่ค้า|พ่อค้า|เปิดร้าน|ขายของ(?:ออนไลน์)?|นิติบุคคล/, 'ธุรกิจส่วนตัว/เจ้าของกิจการ'],
  [/ฟรีแลนซ์|freelance|อิสระ|รับจ้าง(?:ทั่วไป)?|ไรเดอร์|วินมอไซ|แกร็บ|grab/i, 'ฟรีแลนซ์/อาชีพอิสระ'],
  [/เกษตร|ทำนา|ทำสวน|ทำไร่|เลี้ยง(?:หมู|ไก่|ปลา|วัว)/, 'เกษตรกร'],
  [/พนักงาน|มนุษย์เงินเดือน|เงินเดือน|ลูกจ้าง|บริษัท|เอกชน|โรงงาน/, 'พนักงานบริษัทเอกชน'],
]
export function occupationFromText(s) {
  const t = String(s || '')
  const hit = OCC_WORDS.find(([re]) => re.test(t))
  return hit ? hit[1] : ''
}

// ถามเรื่องเอกสารไฟแนนซ์ไหม: "เอกสารไฟแนนซ์" / "ยื่นไฟแนนซ์ต้องใช้อะไรบ้าง" / "เจ้าของกิจการต้องใช้เอกสารอะไร"
// คืน { occupation } หรือ null · ไม่ชนคำสั่ง "ส่งเอกสารไฟแนนซ์แล้ว" (ขั้นใบจอง)
export function parseFinDocsQuestion(s) {
  const t = String(s || '').replace(/\s+/g, ' ').trim()
  if (!t || t.length > 80) return null
  if (/แล้ว$|แล้ว\s|ส่ง(?:เอกสาร)?(?:ไฟแนนซ์|แบงก์)|ยื่น(?:ไป)?แล้ว/.test(t)) return null
  const u = t.replace(/\s+/g, '')
  const docWord = /เอกสาร/.test(u)
  const finWord = /ไฟแนนซ์|ไฟแนนท์|สินเชื่อ|ผ่อนรถ|ออกรถ|ซื้อรถ|กู้|แบงก์|ธนาคาร/.test(u)
  const askWord = /ต้องใช้|ใช้อะไร|อะไรบ้าง|เตรียม|ต้องมี|ขอ(?:อะไร|เอกสาร)|^เอกสาร|ไหม|มั้ย|\?/.test(u)
  const occ = occupationFromText(t)
  // (v1.0.2077) "เอกสารไฟแนนซ์ วิภา" / "เอกสารไฟแนนซ์ของคุณวิภา" → ใช้อาชีพที่บันทึกไว้ในข้อมูลลูกค้า + ใส่ชื่อในข้อความ
  { const m = t.match(/^เอกสาร\s*(?:ยื่น)?\s*(?:ไฟแนนซ์|ไฟแนนท์|สินเชื่อ)\s*(?:ของ|ให้|สำหรับ)?\s*(?:คุณ|ลูกค้า)?\s*(\S{2,30})$/)
    if (m && !occ && !/^(?:อะไร|ต้อง|ใช้|มี|ทุก|ทั้งหมด|บ้าง|ยัง|ไหม|มั้ย)/.test(m[1]) && !/\?/.test(m[1])) return { occupation: '', name: m[1] } }
  // "เอกสารไฟแนนซ์ [อาชีพ]" / "ยื่นไฟแนนซ์ต้องใช้เอกสารอะไร" / "เจ้าของกิจการต้องใช้เอกสารอะไรบ้าง"
  if (docWord && (finWord || occ) && askWord) return { occupation: occ }
  // "ยื่นไฟแนนซ์ต้องใช้อะไรบ้าง" (ไม่มีคำว่าเอกสาร)
  if (/(?:ยื่น|ขอ|ทำ)(?:ไฟแนนซ์|ไฟแนนท์|สินเชื่อ)/.test(u) && /ต้องใช้|ใช้อะไร|เตรียมอะไร|ต้องมีอะไร/.test(u)) return { occupation: occ }
  return null
}

// รายการสำหรับทีมงาน (LINE/LAMI)
export function finDocsStaffText(occupation) {
  if (occupation && OCC_DOCS[occupation]) {
    return `📄 เอกสารยื่นไฟแนนซ์ · ${occupation}\n` + docsFor(occupation).map(d => '☐ ' + d).join('\n') + '\n\n' + EXTRA_NOTES.map(n => '• ' + n).join('\n')
  }
  const lines = ['📄 เอกสารยื่นไฟแนนซ์ (ทุกอาชีพ): ' + BASE_DOCS.join(' + ')]
  for (const [occ, docs] of Object.entries(OCC_DOCS)) lines.push(`• ${occ}: ${docs.join(', ')}`)
  lines.push('', ...EXTRA_NOTES.map(n => '• ' + n))
  return lines.join('\n')
}

// ข้อความส่งลูกค้า (คัดลอกไป LINE) — name ใส่ได้ไม่ใส่ก็ได้
export function finDocsCustomerText(occupation, name = '') {
  const who = String(name || '').trim().replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').split(/\s+/)[0]
  const hi = who ? `สวัสดีครับคุณ${who}` : 'สวัสดีครับ'
  const docs = docsFor(OCC_DOCS[occupation] ? occupation : '')
  const list = OCC_DOCS[occupation]
    ? docs.map((d, i) => `${i + 1}. ${d}`).join('\n')
    : ['1. บัตรประชาชน', '2. ทะเบียนบ้าน', '3. หลักฐานรายได้ (สลิปเงินเดือน หรือเอกสารกิจการ)', '4. Statement บัญชีย้อนหลัง 3-6 เดือน'].join('\n')
  return `${hi} เอกสารที่ต้องเตรียมสำหรับยื่นไฟแนนซ์ครับ\n${list}\n\n${EXTRA_NOTES.map(n => '• ' + n).join('\n')}\n\nถ่ายรูปชัดๆ ส่งทาง LINE นี้ได้เลยครับ ไฟแนนซ์บางแห่งอาจขอเอกสารเพิ่ม เดี๋ยวผมแจ้งอีกทีครับ 🙏`
}

// ได้ครบหรือยัง (ชื่อเอกสารที่ติ๊กไว้ใน finance_applications.documents)
export function docsProgress(documents, occupation) {
  const need = docsFor(occupation)
  const have = new Set(Array.isArray(documents) ? documents : [])
  return { need, have: need.filter(d => have.has(d)), missing: need.filter(d => !have.has(d)) }
}

// (v1.0.2078) เซลส์บอกอาชีพ/รายได้ลูกค้าใน LINE/LAMI → บันทึกลงข้อมูลลูกค้า (ใช้กับเอกสารไฟแนนซ์ + แนะนำธนาคาร)
// "วิภาเป็นเจ้าของกิจการ" / "วิภาทำงานบริษัท เงินเดือน 30000" / "วิภาอาชีพค้าขาย รายได้ 5 หมื่น" / "วิภาเงินเดือน 25k"
const OCC_NOT_NAME = /^(?:ลูกค้า|ใคร|คนไหน|ที่|ยัง|มี|เขา|เค้า|ผม|ฉัน|หนู|เรา|พี่|น้อง|ทุก|คน|ส่วนใหญ่|หลาย|ลีด|เอกสาร|ไฟแนนซ์|ยื่น|ถ้า|สำหรับ)/
export function parseIncomeAmount(s) {
  const m = String(s || '').replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(k|K|พัน|หมื่น|แสน)?/)
  if (!m) return 0
  const mul = { k: 1000, K: 1000, 'พัน': 1000, 'หมื่น': 10000, 'แสน': 100000 }[m[2]] || 1
  const n = Math.round(Number(m[1]) * mul)
  return n >= 3000 && n <= 5000000 ? n : 0
}
export function parseOccupationCmd(t = '') {
  const s = String(t).replace(/\s+/g, ' ').trim()
  if (!s || s.length > 80 || /ใคร|บ้าง|กี่|ไหม|มั้ย|อะไร|ไหน|เท่าไหร่|เท่าไร|ยัง|[?？]|เอกสาร/.test(s)) return null
  const m = s.match(/^(?:คุณ\s*)?([^\s\d]{2,20}?|\d{9,10})\s*(?:เป็น|ทำงาน(?:ที่|เป็น)?|อาชีพ|(?=ทำ(?:อาชีพ|ธุรกิจ|กิจการ|นา|สวน|ไร่|งาน))|(?=เงินเดือน|รายได้))\s*(.{2,60})$/)
  if (!m || OCC_NOT_NAME.test(m[1])) return null
  const rest = m[2]
  const occupation = occupationFromText(rest)
  const inc = rest.match(/(?:เงินเดือน|รายได้)(?:ต่อเดือน|เดือนละ)?\s*(?:ประมาณ|ราวๆ|ราว)?\s*([\d,.]+\s*(?:k|K|พัน|หมื่น|แสน)?)/)
  const monthlyIncome = inc ? parseIncomeAmount(inc[1]) : 0
  // "เงินเดือน" อย่างเดียวไม่ได้แปลว่าพนักงานเอกชน (ข้าราชการก็มีเงินเดือน) → ถ้าข้อความมีแค่เงินเดือน ไม่ตั้งอาชีพ
  const occOnlyFromSalary = occupation === 'พนักงานบริษัทเอกชน' && !/พนักงาน|มนุษย์เงินเดือน|ลูกจ้าง|บริษัท|เอกชน|โรงงาน/.test(rest)
  const occ = occOnlyFromSalary ? '' : occupation
  if (!occ && !monthlyIncome) return null
  return { q: m[1], occupation: occ, monthlyIncome }
}
