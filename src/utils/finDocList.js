import { dmy } from './format.js'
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
  if (!t || t.length > 80 || /^(?:จด|บันทึก|โน้ต)\s/.test(t)) return null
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
  if (/^(?:คน|ผู้)?ค้ำ(?:ประกัน)?(?:ต้อง)?(?:ใช้|เตรียม|มี)(?:เอกสาร)?อะไร(?:บ้าง)?$/.test(u)) return { occupation: occ } // (v1.0.2875)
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

// (v1.0.2079) ข้อความขอเฉพาะเอกสารที่ยังขาด (หน้า ยื่นไฟแนนซ์ + LINE)
export function finDocsMissingText(missing, name = '') {
  const who = String(name || '').trim().replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').split(/\s+/)[0]
  return `สวัสดีครับ${who ? 'คุณ' + who : ''} ยื่นไฟแนนซ์ยังขาดเอกสารอีก ${missing.length} อย่างครับ\n` + missing.map((d, i) => `${i + 1}. ${d}`).join('\n') + '\n\nถ่ายรูปชัดๆ ส่งทาง LINE นี้ได้เลยครับ 🙏'
}

// คำที่เซลส์พิมพ์ → ชื่อเอกสารในรายการ (เทียบกับ need ของใบนั้น ใช้คำสั้นๆ ได้ "บัตร" "สลิป" "สเตท")
const DOC_KEYS = [
  [/บัตร(?:ประชาชน|ปชช)?|สำเนาบัตร/, /^บัตรประชาชน/],
  [/ทะเบียนบ้าน|ทบ\.?บ้าน/, /^ทะเบียนบ้าน/],
  [/สลิป|หนังสือรับรองเงินเดือน|รับรองเงินเดือน/, /สลิปเงินเดือน/],
  [/statement|สเตท(?:เม้น|เมนท์|เมนต์|เม้นท์)?|สเตทเม้นท์|เดินบัญชี|รายการบัญชี|บุ๊คแบงก์|บุคแบงค์|สมุดบัญชี/i, /^Statement/],
  [/หนังสือรับรองบริษัท|รับรองบริษัท|ทะเบียนการค้า|ทะเบียนพาณิชย์|ภ\.?\s*พ\.?\s*20|ทะเบียนภาษีมูลค่าเพิ่ม/, /หนังสือรับรองบริษัท/],
  [/รูป(?:ถ่าย)?(?:ร้าน|กิจการ|สถานที่)/, /^รูปถ่ายร้าน/],
  [/50\s*ทวิ|ทวิ\s*50|สัญญาจ้าง|ใบแจ้งหนี้|หัก(?:ภาษี)?\s*ณ\s*ที่จ่าย|หลักฐานรายได้/, /^หลักฐานรายได้/],
  [/ทะเบียนเกษตรกร|เอกสารสิทธิ์|โฉนด|น\.?\s*ส\.?\s*[34]/, /^ทะเบียนเกษตรกร/],
]
export function matchDocNames(text, need) {
  const t = String(text || '')
  const out = []
  for (const [said, doc] of DOC_KEYS) {
    if (!said.test(t)) continue
    const hit = need.find(d => doc.test(d))
    if (hit && !out.includes(hit)) out.push(hit)
  }
  return out.sort((a, b) => need.indexOf(a) - need.indexOf(b))
}

// "วิภาได้บัตรประชาชนแล้ว" / "วิภาส่งสลิป สเตทเม้นแล้ว" → { q, said } · "เอกสารวิภาครบแล้ว" → { q, all:true }
// "วิภาขาดเอกสารอะไร" / "เอกสารวิภาขาดอะไร" / "วิภายังขาดเอกสารอะไรบ้าง" → { q, ask:true }
const DOC_WORD = /บัตร|ทะเบียนบ้าน|ทบ\.?บ้าน|สลิป|รับรองเงินเดือน|statement|สเตท|เดินบัญชี|บุ๊คแบงก์|บุคแบงค์|สมุดบัญชี|รับรองบริษัท|ทะเบียนการค้า|ทะเบียนพาณิชย์|รูป(?:ถ่าย)?(?:ร้าน|กิจการ)|50\s*ทวิ|สัญญาจ้าง|ทะเบียนเกษตรกร|โฉนด/i
const GOT_NOT_NAME = /^(?:ลูกค้า|ใคร|คนไหน|ยัง|ผม|ฉัน|หนู|เรา|เขา|เค้า|ได้|ส่ง|เอกสาร|ไฟแนนซ์|ทุกคน)/
export function parseFinDocsGot(t = '') {
  const s = String(t).replace(/\s+/g, ' ').trim()
  if (!s || s.length > 100) return null
  let m
  if (/ต้องทำ|กี่\s*งวด|(?:ส่ง|ได้|ให้)(?:มา)?\s*สลิป(?:โอน(?:เงิน)?|จอง|มัดจำ)?\s*(?:มา)?(?:ให้)?แล้ว/.test(s)) return null // (v1.0.2913) งานที่ต้องทำต่อ / สลิปโอนเงิน ไม่ใช่เอกสารไฟแนนซ์
  // ถามว่าขาดอะไร
  if ((m = s.match(/^(?:เอกสาร(?:ไฟแนนซ์)?\s*(?:ของ)?\s*)?(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(?:ยัง)?\s*(?:ขาด|เหลือ)\s*(?:เอกสาร(?:ไฟแนนซ์)?)?\s*(?:อะไร|อีกกี่|กี่อย่าง|ไหม|มั้ย)/))
    || (m = s.match(/^(?:คุณ\s*)?([^\s\d]{2,20}?)\s*เอกสาร(?:ไฟแนนซ์)?\s*(?:ยัง)?\s*(?:ขาด|เหลือ|ครบ(?:ยัง|หรือยัง|ไหม|มั้ย))/))
    || (m = s.match(/^เอกสาร(?:ไฟแนนซ์)?\s*(?:ของ)?\s*(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(?:ครบ(?:ยัง|หรือยัง|ไหม|มั้ย)|ถึงไหน(?:แล้ว)?)/))) {
    if (GOT_NOT_NAME.test(m[1]) || /เอกสาร/.test(m[1])) return null
    return { q: m[1], ask: true }
  }
  if (/[?？]|ใคร|ไหม|มั้ย|อะไร|กี่/.test(s)) return null
  // ครบแล้ว
  if ((m = s.match(/^(?:เอกสาร(?:ไฟแนนซ์)?\s*(?:ของ)?\s*)?(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(?:ส่ง)?\s*(?:เอกสาร(?:ไฟแนนซ์)?)?\s*ครบแล้ว$/))) {
    if (GOT_NOT_NAME.test(m[1]) || /เอกสาร/.test(m[1])) return null
    return { q: m[1], all: true }
  }
  // ได้ <เอกสาร> แล้ว
  if ((m = s.match(/^(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(?:ส่ง|ได้|ให้)(?:มา)?\s*(.{2,70}?)\s*(?:มา)?แล้ว$/))) {
    if (GOT_NOT_NAME.test(m[1]) || !DOC_WORD.test(m[2]) || /เอกสารไฟแนนซ์$/.test(m[2].trim())) return null
    return { q: m[1], said: m[2] }
  }
  return null
}

// เลือกใบยื่นไฟแนนซ์ของลูกค้าคนนี้ (customerId ก่อน แล้วชื่อ) ที่ยังไม่จบ · ล่าสุดก่อน
export function pickFinApp(apps, c, { withRejected = false } = {}) {
  const open = (apps || []).filter(a => a && !a.deleted && !['cancelled', ...(withRejected ? [] : ['rejected'])].includes(a.status))
  const full = [c.firstName, c.lastName].filter(Boolean).join(' ').trim()
  const norm = x => String(x || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/\s+/g, '')
  const byId = open.filter(a => a.customerId && a.customerId === c.id)
  const byName = byId.length ? byId : open.filter(a => !a.customerId && full && norm(a.custName) === norm(full))
  const p9 = String(c.phone || '').replace(/\D/g, '').slice(-9)
  const list = byName.length ? byName : (p9.length === 9 ? open.filter(a => String(a.phone || '').replace(/\D/g, '').slice(-9) === p9) : [])
  return list.sort((a, b) => String(b.submittedDate || '').localeCompare(String(a.submittedDate || '')))[0] || null
}

// ใบที่เอกสารยังไม่ครบ (สำหรับรายงาน 09:00) — เฉพาะที่ยังรอผล (ร่าง/ส่งแล้ว/รออนุมัติ)
export function finDocsPending(apps) {
  return (apps || []).filter(a => a && !a.deleted && ['draft', 'submitted', 'pending'].includes(a.status))
    .map(a => ({ a, pg: docsProgress(a.documents, a.occupation) }))
    .filter(x => x.pg.missing.length)
}

// (v1.0.2632) ใบยื่นไฟแนนซ์ฉบับร่างที่เอกสารครบแล้ว (ติ๊กครบ เช่น จากการโยนเอกสารให้ AI) แต่ยังไม่ได้ส่งธนาคาร
// days = ร่างมาแล้วกี่วัน (นับจาก submittedDate/createdAt)
export function finDocsReady(apps, today = '') {
  const day = v => { const t = typeof v === 'string' ? v.slice(0, 10) : v?.toDate ? v.toDate().toISOString().slice(0, 10) : v?.seconds ? new Date(v.seconds * 1000).toISOString().slice(0, 10) : ''; return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : '' }
  return (apps || []).filter(a => a && !a.deleted && (a.status || 'draft') === 'draft' && Array.isArray(a.documents) && a.documents.length)
    .map(a => ({ a, pg: docsProgress(a.documents, a.occupation) }))
    .filter(x => x.pg.need.length && !x.pg.missing.length)
    .map(x => { const d = day(x.a.submittedDate) || day(x.a.createdAt); return { ...x, days: d && today ? Math.max(0, Math.round((Date.parse(today) - Date.parse(d)) / 86400000)) : 0 } })
}

// (v1.0.2081) LAMI ในแอป: ติ๊ก/ดูเอกสารของลูกค้าคนนี้ — save(id, data) เขียนจริง (แยกไว้ให้ทดสอบได้)
export async function finDocsGotApply({ got, c, apps, save }) {
  const name = [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || c.name || got.q
  const first = String(name).split(/\s+/)[0]
  const app = pickFinApp(apps, c)
  if (!app) { // (v1.0.3123) ยังไม่มีใบยื่น → บอกรายการเอกสารตามอาชีพลูกค้าเลย (ไม่ใช่แค่ "ยังไม่มีใบ") + ข้อความส่งลูกค้า
    const occ0 = OCC_DOCS[c.occupation] ? c.occupation : ''
    const ask = !!got.ask
    return { text: [`📄 ยังไม่มีใบยื่นไฟแนนซ์ของ ${name}`, ...(ask ? [`📋 เอกสารที่ต้องเตรียม${occ0 ? ` (${occ0})` : ' (ยังไม่รู้อาชีพ ใช้ชุดพนักงานประจำ)'}`, ...docsFor(occ0).map(d => '☐ ' + d), ...(occ0 ? [] : [`💡 บอกอาชีพได้ เช่น "${first}ค้าขาย" รายการจะตรงขึ้น`])] : []), `👉 เปิดใบยื่นที่ใบจอง → 🏦 ยื่นไฟแนนซ์ หรือพิมพ์ "ยื่นไฟแนนซ์ให้ ${first}" แล้วพิมพ์ "${first}ได้บัตรประชาชนแล้ว" อีกครั้ง`].join('\n'), ...(ask ? { copy: finDocsCustomerText(occ0, first) } : {}) }
  }
  const occ = app.occupation || c.occupation || ''
  const need = docsFor(occ)
  let docs = Array.isArray(app.documents) ? app.documents.slice() : []
  let added = []
  if (got.all) added = need.filter(d => !docs.includes(d))
  else if (got.said) {
    const hit = matchDocNames(got.said, need)
    if (!hit.length) return { text: `🤔 ไม่แน่ใจว่า "${got.said}" คือเอกสารไหนของ ${name}\nรายการ: ${need.join(' · ')}` }
    added = hit.filter(d => !docs.includes(d))
  }
  const data = {}
  if (added.length) { docs = [...docs, ...added]; data.documents = docs }
  if (!app.occupation && c.occupation) data.occupation = c.occupation
  if (Object.keys(data).length) await save(app.id, data)
  const pg = docsProgress(docs, occ)
  const lines = []
  if (added.length) lines.push(`✅ ติ๊กเอกสาร ${name}: ${added.join(' · ')}`)
  else if (!got.ask) lines.push(`ℹ️ ${name}: ติ๊กไว้ครบตามที่บอกอยู่แล้ว`)
  lines.push(`📄 ${name}${app.bank ? ` (${app.bank})` : ''} · เอกสาร ${pg.have.length}/${pg.need.length}${occ ? ` · ${occ}` : ' · ยังไม่ระบุอาชีพ'}`)
  lines.push(pg.missing.length ? 'ยังขาด: ' + pg.missing.join(' · ') : '🎉 เอกสารครบแล้ว — ส่งไฟแนนซ์ได้เลย')
  return { text: lines.join('\n'), copy: pg.missing.length ? finDocsMissingText(pg.missing, name) : '', appId: app.id, saved: data }
}

/** (v1.0.2947) "อนุมัติแต่ขอดาวน์เพิ่ม 10%" = ผ่านแบบมีเงื่อนไข ลูกค้ายังไม่ตกลง → ยังไม่ลงว่าอนุมัติ */
export const finConditional = (t = '') => { const s = String(t).replace(/\s+/g, ''); return /ผ่าน|อนุมัติ/.test(s) && !/ไม่ผ่าน|ไม่อนุมัติ/.test(s) && (/มีเงื่อนไข/.test(s) || (/(?:แต่|โดย)(?:\S{0,12})?(?:ต้อง|ขอ|ให้)\S{0,8}(?:ดาวน์เพิ่ม|เพิ่มดาวน์|วางดาวน์)/.test(s) && !/ลูกค้าขอ/.test(s))) }

// (v1.0.2082) เซลส์เล่าผลไฟแนนซ์ใน LINE ("วิภาไฟแนนซ์ผ่านแล้ว" / "วิภาไฟแนนซ์ไม่ผ่าน ติดบูโร") → สถานะใบยื่นไฟแนนซ์
// คืน 'approved' | 'rejected' | '' (ยังไม่ชัด เช่น รอผล / ขอผู้ค้ำ / ขอเอกสารเพิ่ม)
export function finResultFromText(t = '') {
  const s = String(t).replace(/\s+/g, '')
  // (v1.0.2875) "วิภากู้ไม่ผ่าน" / "จัดไม่ผ่าน" / "กู้ผ่านแล้ว"
  const lend = /(?:กู้|จัด)(?:ไฟแนนซ์)?(?:ไม่)?ผ่าน/.test(s)
  if (!lend && !/ไฟแนนซ์|ไฟแนน|แบงก์|แบงค์|ธนาคาร|สินเชื่อ|เคส|อนุมัติ|บูโร/.test(s)) return ''
  if (/รอ(?:ผล|อนุมัติ|แบงก์|แบงค์)|ยังไม่(?:รู้|ทราบ|ออก|ผ่าน|อนุมัติ)|ขอ(?:ผู้)?ค้ำ|ขอเอกสาร|ผ่านไหม|ผ่านมั้ย|ผ่านยัง|[?？]/.test(s)) return ''
  if (finConditional(t)) return '' // (v1.0.2947)
  if (/กลัว|ถ้า|อาจจะ|น่าจะ|หรือเปล่า|ทำ(?:ยัง)?ไง|ทำอย่างไร|ยังไง(?:ดี|ต่อ)|ไงดี/.test(s)) return '' // (v1.0.2885) ถามวิธี ≠ แจ้งผล
  // (v1.0.2944) "วิภาติดบูโร" เฉยๆ = ลูกค้าเล่าประวัติ ยังไม่ใช่ผลจากไฟแนนซ์ → ไม่ปิดใบยื่น
  if (/ติด(?:บูโร|เครดิต)/.test(s) && !/ไฟแนน|แบงก์|แบงค์|ธนาคาร|สินเชื่อ|เคส|ผ่าน|อนุมัติ|ปฏิเสธ|ปัด|ตีกลับ/.test(s)) return ''
  if (/ไม่ผ่าน|ไม่อนุมัติ|ปฏิเสธ|ตีกลับ|ติดบูโร|ติดเครดิต|(?:ไฟแนนซ์|ไฟแนน|แบงก์|แบงค์|เคส)ตก|โดนปัด|ปัดตก/.test(s)) return 'rejected'
  if (/ผ่านแล้ว|อนุมัติแล้ว|ผ่าน(?:ไฟแนนซ์|ไฟแนน)|(?:ไฟแนนซ์|ไฟแนน|แบงก์|แบงค์|เคส)(?:อนุมัติ|ผ่าน)|อนุมัติ(?:ไฟแนนซ์|ไฟแนน)/.test(s)) return 'approved'
  return ''
}

// (v1.0.2867) "วิภาเซ็นสัญญาแล้ว" / "วิภาเซ็นไฟแนนซ์แล้วเมื่อวาน" / "วิภาไฟแนนซ์ออก PO แล้ว" → { result:'approved', stage, signDate } · ยังไม่เกิด/ถาม = null
export function finStageFromText(t = '', today = '') {
  const s = String(t).replace(/\s+/g, '')
  if (/[?？]|ไหม|มั้ย|ยัง|ใคร|ไม่|รอ|นัด|จะ|พรุ่งนี้|มะรืน|หน้า|ถ้า|ก่อน/.test(s)) return null
  const po = /(?:ออก|ได้|ส่ง|มี)(?:PO|P\.O\.?|พีโอ|ใบสั่งซื้อ)(?:มา|รถ)*แล้ว|(?:PO|พีโอ|ใบสั่งซื้อ)(?:มา|ออก)แล้ว/i.test(s)
  const signed = /เซ็นต?์?(?:สัญญา|ไฟแนนซ์|เอกสารไฟแนนซ์)(?:ไฟแนนซ์|เช่าซื้อ)?(?:กับ\S{2,20}?)?(?:เรียบร้อย|เสร็จ|ครบ)*(?:แล้ว|เมื่อวาน|เรียบร้อย|เสร็จ)/.test(s)
  if (!po && !signed) return null
  let signDate = ''
  if (signed && /^\d{4}-/.test(today)) {
    const m = s.match(/(\d{1,2})[/.](\d{1,2})/), back = /เมื่อวานซืน/.test(s) ? 2 : /เมื่อวาน/.test(s) ? 1 : 0
    signDate = m && +m[1] <= 31 && +m[2] <= 12 && +m[1] && +m[2] ? `${today.slice(0, 4)}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : new Date(Date.parse(today + 'T00:00:00Z') - back * 864e5).toISOString().slice(0, 10)
    if (signDate > today) signDate = `${+signDate.slice(0, 4) - 1}${signDate.slice(4)}`
  }
  return { result: 'approved', stage: po ? 'po' : 'signed', signDate }
}

// (v1.0.2098) เปิดใบยื่นไฟแนนซ์จาก LINE: "ยื่นไฟแนนซ์ วิภา กสิกร ดาวน์ 20% 60 งวด" / "ยื่นไฟแนนซ์ให้วิภา" → { q, bank, downPct, months }
const FA_NOT_NAME = /^(?:ต้อง|ใช้|เอกสาร|อะไร|ยังไง|แล้ว|ไม่|ยัง|กี่|ที่ไหน|ไหน|ได้|ให้|ของ|คุณ|ลูกค้า|ใคร|ทุก)/
export function parseFinApplyCmd(t = '') {
  const s = String(t).replace(/\s+/g, ' ').trim()
  if (!s || s.length > 90 || /[?？]|ไหม|มั้ย|อะไร|ยังไง|กี่|ต้องใช้|ใคร|บ้าง/.test(s)) return null
  const m = s.match(/^ยื่น\s*(?:ไฟแนนซ์|ไฟแนนท์|สินเชื่อ)\s*(?:ให้|ของ|สำหรับ)?\s*(?:คุณ)?\s*(0\d{8,9}(?!\d)|[^\s\d]{2,20})\s*(.*)$/)
  if (!m || FA_NOT_NAME.test(m[1]) || /แล้ว$/.test(m[1])) return null
  let name = m[1], rest = m[2] || ''
  // (v1.0.3151) ไม่เว้นวรรค: "ยื่นไฟแนนซ์มาลีกับกสิกร" → ชื่อ มาลี · ธนาคาร กสิกร
  { const g = /^0\d/.test(name) ? null : name.match(/^(.{2,}?)(?:กับ|ผ่าน)(?:ธนาคาร|แบงก์|แบงค์)?(.{2,})$/); if (g) { name = g[1]; rest = `${g[2]} ${rest}` } }
  const dp = rest.match(/ดาวน์\s*(\d{1,2}(?:\.\d+)?)\s*%/); if (dp) rest = rest.replace(dp[0], ' ')
  const mo = rest.match(/(\d{2,3})\s*(?:งวด|เดือน)/); if (mo) rest = rest.replace(mo[0], ' ')
  const months = mo ? Number(mo[1]) : null
  if (months != null && (months < 12 || months > 120)) return null
  // (v1.0.2898) "ยื่นไฟแนนซ์ วิภา S05 max ดาวน์ 20%" → รุ่นที่พิมพ์ ไม่ใช่ชื่อธนาคาร
  const car = rest.match(/(?:รุ่น|รถ)?\s*((?:(?:deepal|gac|jaecoo|omoda)\s+)?(?:[A-Za-z]{1,6}\s?\d{1,3}(?![\d,.])|aion\s+[A-Za-z]{1,2}(?:\s\d{3})?(?![A-Za-z]))(?:\s+(?:max|plus|lite|pro|bev|reev|ev|long|range|standard|premium|luxury|(?:ตัว|รุ่น)(?:ท็อป|เริ่มต้น)))*)/i)
  if (car) rest = rest.replace(car[0], ' ')
  const bank = rest.trim().replace(/^(?:ธนาคาร|แบงก์|แบงค์|กับ|ที่|ผ่าน)\s*/, '').replace(/\s+/g, ' ').trim().slice(0, 40)
  return { q: name, bank, downPct: dp ? Number(dp[1]) : null, months, ...(car ? { model: car[1].trim() } : {}) }
}

// (v1.0.2100) ชื่อธนาคารที่พิมพ์ ("กสิกร", "kbank", "กรุงศรี") → ตัวเลือกในรายการธนาคารของฟอร์ม ('KBank Leasing' …)
const BANK_ALIASES = [
  ['กสิกร', 'kbank', 'kasikorn', 'k-bank'], ['กรุงศรี', 'krungsri', 'bay', 'อยุธยา'], ['ไทยพาณิชย์', 'scb'],
  ['ทีทีบี', 'ttb', 'ธนชาต', 'ทหารไทย', 'tmb'], ['ทิสโก้', 'tisco'], ['กรุงไทย', 'ktb'], ['เกียรตินาคิน', 'kkp', 'ภัทร'],
  ['กรุงเทพ', 'bbl'], ['ออมสิน', 'gsb'], ['แลนด์', 'lh bank', 'lhbank'], ['ไอซีบีซี', 'icbc'], ['ซีไอเอ็มบี', 'cimb'], ['ยูโอบี', 'uob'],
]
export function matchBankOption(want, options = []) {
  const sq = v => String(v || '').toLowerCase().replace(/\s+/g, '').replace(/^(?:ธนาคาร|แบงก์|แบงค์)/, '')
  const w = sq(want)
  if (!w) return ''
  const direct = options.find(o => sq(o).includes(w) || (sq(o).length >= 3 && w.includes(sq(o))))
  if (direct) return direct
  const group = BANK_ALIASES.find(g => g.some(a => w.includes(sq(a))))
  if (!group) return ''
  return options.find(o => group.some(a => sq(o).includes(sq(a)))) || ''
}

// (v1.0.2947) เซลส์พิมพ์ผลพร้อมชื่อธนาคาร → ลงผลใบยื่นของธนาคารนั้น ไม่ใช่ใบล่าสุดของลูกค้า
const BANK_WORD = 'กสิกร(?:ไทย)?|กรุงศรี|ไทยพาณิชย์|ทีทีบี|ธนชาต|ทหารไทย|ทิสโก้|กรุงไทย|เกียรตินาคิน|ออมสิน|ไอซีบีซี|ซีไอเอ็มบี|ยูโอบี|(?<![a-z])(?:kbank|krungsri|bay|scb|ttb|tmb|tisco|ktb|kkp|bbl|gsb|icbc|cimb|uob)(?![a-z])'
export const bankNamed = (t = '') => (String(t).match(new RegExp(BANK_WORD, 'i')) || [''])[0]
/** "ttb ไม่ผ่าน scb ผ่าน" → [{ bank:'ttb', result:'rejected' }, { bank:'scb', result:'approved' }] · น้อยกว่า 2 ธนาคาร = [] */
export function bankResults(t = '') {
  if (/[?？]|ไหม|มั้ย|ถ้า|อาจ|น่าจะ|ใคร/.test(t)) return []
  const out = [...String(t).matchAll(new RegExp(`(${BANK_WORD})\\s*(?:ก็|ให้)?\\s*(ไม่ผ่าน|ไม่อนุมัติ|ปฏิเสธ|ผ่าน|อนุมัติ)(?!ไม่|ยัง)`, 'gi'))].map(m => ({ bank: m[1], result: /^(?:ไม่|ปฏิเสธ)/.test(m[2]) ? 'rejected' : 'approved' }))
  return new Set(out.map(x => x.bank.toLowerCase())).size === out.length && out.length > 1 ? out : []
}
/** เหลือเฉพาะใบยื่นของธนาคารที่พูดถึง (ใบที่ยังไม่ระบุธนาคารนับด้วยถ้าไม่มีใบที่ตรงกว่า) */
export function appsOfBank(apps = [], bank = '') {
  if (!bank) return apps
  const same = apps.filter(a => a?.bank && (matchBankOption(bank, [a.bank]) || matchBankOption(a.bank, [bank])))
  return same.length ? same : apps.filter(a => a && !a.bank)
}

// (v1.0.2101) บรรทัดสถานะไฟแนนซ์ของลูกค้าคนนี้ (LINE "หา วิภา" + LAMI "วิภาถึงไหนแล้ว")
// "🏦 ไฟแนนซ์ KBank Leasing · รออนุมัติ · ยื่น 10/12/2026 · เอกสาร 3/5 (ขาด สลิปเงินเดือน, สเตทเมนต์)"
const FIN_ST = { draft: '📝 ร่าง ยังไม่ส่งธนาคาร', submitted: '📤 ส่งแล้ว รอผล', pending: '⏳ รออนุมัติ', approved: '✅ อนุมัติแล้ว', rejected: '⛔ ไม่ผ่าน' }
export function finAppLine(app) {
  if (!app) return ''
  const d = String(app.submittedDate || '').slice(0, 10)
  const dmy = /^\d{4}-\d{2}-\d{2}$/.test(d) ? (([y, m, dd]) => `${dd}/${m}/${+y + 543}`)(d.split('-')) : '' // (v1.0.2142) พ.ศ. เหมือนจุดอื่นในแอป/LINE
  const parts = [`🏦 ไฟแนนซ์${app.bank ? ' ' + app.bank : ''}`, FIN_ST[app.status] || app.status || '']
  if (dmy) parts.push(`ยื่น ${dmy}`)
  if (['draft', 'submitted', 'pending'].includes(app.status)) {
    const pg = docsProgress(app.documents, app.occupation)
    parts.push(pg.missing.length ? `เอกสาร ${pg.have.length}/${pg.need.length} (ขาด ${pg.missing.slice(0, 2).join(', ')}${pg.missing.length > 2 ? ' …' : ''})` : 'เอกสารครบ')
  }
  return parts.filter(Boolean).join(' · ')
}

// (v1.0.2102) "วิภาส่งไฟแนนซ์แล้ว" / "ยื่นแบงก์แล้ว" / "ส่งเอกสารไฟแนนซ์แล้ว" → ใบยื่นไฟแนนซ์ที่ยังเป็นร่าง = ส่งแล้ว
export function finSubmitFromText(t = '') {
  const s = String(t).replace(/\s+/g, '')
  if (/[?？]|ไหม|มั้ย|ยัง|ไม่|จะ|พรุ่งนี้/.test(s)) return false
  return /(?:ส่ง|ยื่น)(?:เอกสาร|เคส)?(?:ไฟแนนซ์|ไฟแนน|ไฟแนนท์|แบงก์|แบงค์|ธนาคาร)(?:ไป)?แล้ว/.test(s)
}

// (v1.0.2103) ลูกค้าตกลงใบเสนอราคาแบบผ่อน → คำสั่งยื่นไฟแนนซ์พร้อมดาวน์ %/งวดจากใบเสนอ ("" = ซื้อสด/ไม่รู้)
export function quoteFinHint(q) {
  const price = Number(q?.finalPrice) || 0, down = Number(q?.downPayment) || 0, term = Number(q?.term) || 0
  if (!price || !(Number(q?.monthlyPayment) > 0 || (down > 0 && down < price))) return ''
  const first = String(q?.customerName || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)[0]
  if (!first) return ''
  const pct = down > 0 ? Math.round(down / price * 100) : null
  return `ยื่นไฟแนนซ์ ${first}${pct != null && pct < 100 ? ` ดาวน์ ${pct}%` : ''}${term >= 12 && term <= 120 ? ` ${term} งวด` : ''}`
}

// (v1.0.2104) ข้อความแจ้งลูกค้าเมื่อไฟแนนซ์อนุมัติ / ไม่ผ่าน (กดคัดลอกในหน้าไฟแนนซ์ + กล่องแยกใน LINE)
const bahtTxt = n => '฿' + Math.round(Number(n) || 0).toLocaleString('en-US')
const whoOf = name => String(name || '').trim().replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').split(/\s+/)[0]
export function finApprovedText(a = {}) {
  const who = whoOf(a.custName)
  const lines = [`${who ? `สวัสดีครับคุณ${who}` : 'สวัสดีครับ'} 🎉 ข่าวดีครับ ไฟแนนซ์${a.bank ? ` ${a.bank} ` : ''}อนุมัติแล้วครับ`]
  const nums = [Number(a.loanAmount) > 0 && `วงเงิน ${bahtTxt(a.loanAmount)}`, Number(a.monthlyPayment) > 0 && `ค่างวด ${bahtTxt(a.monthlyPayment)}/เดือน${Number(a.tenure) > 0 ? ` × ${a.tenure} งวด` : ''}`].filter(Boolean)
  if (nums.length) lines.push(nums.join(' · '))
  // (v1.0.2835) ให้วงเงินน้อยกว่าที่ขอ → บอกเงินดาวน์ที่ต้องเตรียมจริง
  if (Number(a.askedLoan) - Number(a.approvedLoan) >= 1000 && Number(a.downPayment) > 0) lines.push(`เงินดาวน์ที่ต้องเตรียม ${bahtTxt(a.downPayment)} (เพิ่มจากเดิม ${bahtTxt(a.askedLoan - a.approvedLoan)} เพราะไฟแนนซ์ให้วงเงินต่ำกว่าที่ขอครับ)`)
  if (a.vehicle) lines.push(`รถ ${a.vehicle}`)
  lines.push('', 'ขั้นต่อไป: นัดวันเซ็นสัญญาไฟแนนซ์ (ใช้บัตรประชาชนตัวจริง) สะดวกวันไหนแจ้งผมได้เลยครับ 🙏')
  return lines.join('\n')
}
// (v1.0.2864) เซ็นสัญญาแล้ว / ไฟแนนซ์ออก PO แล้ว → ไม่ส่ง "ข่าวดี อนุมัติแล้ว นัดเซ็น" ซ้ำ
export function finSignedText(a = {}, stage = 'signed') {
  const who = whoOf(a.custName)
  return `${who ? `สวัสดีครับคุณ${who}` : 'สวัสดีครับ'} 😊 ${stage === 'po' ? `ไฟแนนซ์${a.bank ? ` ${a.bank}` : ''} เรียบร้อยครบทุกขั้นแล้วครับ` : `ได้รับสัญญาไฟแนนซ์${a.bank ? ` ${a.bank} ` : ''}ที่เซ็นเรียบร้อยแล้วครับ`}${a.vehicle ? `\nรถ ${a.vehicle}` : ''}${a.firstDueDate ? `\nงวดแรก ${dmy(a.firstDueDate)}${Number(a.monthlyPayment) > 0 ? ` งวดละ ${Number(a.monthlyPayment).toLocaleString('en-US')} บาท` : ''}` : ''}\n\nขั้นต่อไป: เตรียมรถและนัดวันรับรถ สะดวกวันไหนแจ้งผมได้เลยครับ 🙏`
}
export function finRejectedText(a = {}) {
  const who = whoOf(a.custName)
  return `${who ? `สวัสดีครับคุณ${who}` : 'สวัสดีครับ'} ผลไฟแนนซ์${a.bank ? ` ${a.bank} ` : ''}รอบนี้ยังไม่ผ่านครับ\nไม่ต้องกังวลครับ ผมยังมีทางเลือกให้ เช่น ยื่นธนาคารอื่น เพิ่มเงินดาวน์ หรือเพิ่มผู้กู้ร่วม/ผู้ค้ำ\nสะดวกคุยรายละเอียดช่วงไหน แจ้งผมได้เลยครับ 🙏`
}

// (v1.0.2107) ส่งแล้ว/รออนุมัติมากี่วัน (null = ไม่ได้รอผล) — หน้าไฟแนนซ์: ชิป ⏳ รอผลนาน + ป้ายบนการ์ด
export const FIN_WAIT_DAYS = 5
export function finWaitDays(a, today) {
  if (!a || a.deleted || !['submitted', 'pending'].includes(a.status)) return null
  const t = Date.parse(String(a.submittedDate || '').slice(0, 10)), n = Date.parse(String(today || '').slice(0, 10))
  return Number.isFinite(t) && Number.isFinite(n) ? Math.max(0, Math.round((n - t) / 86400000)) : null
}
export const finWaitingLong = (apps, today, min = FIN_WAIT_DAYS) => (apps || []).filter(a => (finWaitDays(a, today) ?? -1) >= min)

// (v1.0.2116) ป้ายไฟแนนซ์บนการ์ดลูกค้า (Pipeline) — null = ไม่มีใบยื่น
export function finCardBadge(app, today = '') {
  if (!app) return null
  const bank = app.bank ? ` ${app.bank}` : ''
  if (app.status === 'approved') return { text: '🏦 ไฟแนนซ์ผ่าน', color: 'success', title: `ไฟแนนซ์${bank} อนุมัติแล้ว — นัดเซ็นสัญญา` }
  if (app.status === 'rejected') return { text: '🏦 ไฟแนนซ์ไม่ผ่าน', color: 'danger', title: `ไฟแนนซ์${bank} ไม่ผ่าน — ลองธนาคารอื่น/เพิ่มดาวน์` }
  if (app.status === 'draft') return { text: '🏦 ร่าง ยังไม่ส่งแบงก์', color: 'warning', title: `ใบยื่นไฟแนนซ์${bank} ยังเป็นร่าง` }
  if (['submitted', 'pending'].includes(app.status)) {
    const pg = docsProgress(app.documents, app.occupation)
    if (pg.missing.length) return { text: `📄 เอกสารขาด ${pg.missing.length}`, color: 'warning', title: `ไฟแนนซ์${bank} รอผล · ขาด ${pg.missing.join(', ')}` }
    const w = finWaitDays(app, today)
    return { text: `🏦 รอผล${w != null ? ` ${w} วัน` : ''}`, color: w != null && w >= FIN_WAIT_DAYS ? 'danger' : 'primary', title: `ไฟแนนซ์${bank} ส่งแล้ว รอผล` }
  }
  return null
}

// (v1.0.2118) LINE "ไฟแนนซ์" / "ใครยื่นไฟแนนซ์บ้าง" → ต่อท้ายด้วยใบยื่นไฟแนนซ์ในแอป (ที่ยังเปิด นานสุดก่อน + ผลล่าสุด 30 วัน)
export function finAppsSummaryLines(apps = [], today = '', max = 8) {
  const live = (apps || []).filter(a => a && !a.deleted && a.status !== 'cancelled')
  if (!live.length) return []
  const n0 = Date.parse(String(today).slice(0, 10))
  const recent = d => { const t = Date.parse(String(d || '').slice(0, 10)); return Number.isFinite(t) && Number.isFinite(n0) && n0 - t <= 30 * 86400000 }
  const open = live.filter(a => ['draft', 'submitted', 'pending'].includes(a.status))
  const ok = live.filter(a => a.status === 'approved' && recent(a.approvedDate || a.submittedDate)).length
  const no = live.filter(a => a.status === 'rejected' && recent(a.rejectedDate || a.submittedDate)).length
  const draft = open.filter(a => a.status === 'draft').length
  if (!open.length && !ok && !no) return []
  const first = n => String(n || 'ลูกค้า').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)[0]
  const head = `📋 ใบยื่นไฟแนนซ์ในแอป: ${[draft && `ร่าง ${draft}`, open.length - draft && `รอผล ${open.length - draft}`, ok && `ผ่าน ${ok}`, no && `ไม่ผ่าน ${no}`].filter(Boolean).join(' · ')}${ok || no ? ' (ผล 30 วัน)' : ''}`
  const rows = open.map(a => ({ a, w: finWaitDays(a, today), pg: docsProgress(a.documents, a.occupation) }))
    .sort((x, y) => (y.w ?? -1) - (x.w ?? -1)).slice(0, max)
    .map(({ a, w, pg }) => `  • ${first(a.custName)}${a.bank ? ' · ' + a.bank : ''} · ${a.status === 'draft' ? 'ร่าง' : `รอผล${w != null ? ` ${w} วัน` : ''}`}${pg.missing.length ? ` · ขาดเอกสาร ${pg.missing.length}` : ''}`)
  return [head, ...rows, ...(open.length > max ? [`  …อีก ${open.length - max} ใบ`] : [])]
}

// (v1.0.2120) ไฟแนนซ์อนุมัติแล้วแต่ลูกค้ายังไม่มีใบจอง — ดีลที่ใกล้ปิดที่สุด หลุดไม่ได้
// ใบจองที่ไม่ถอน ลงวันตั้งแต่ยื่น−30 วัน จับด้วย customerId / เบอร์ 9 หลัก / ชื่อเต็ม · ลูกค้า stage booking/delivered = จองแล้ว
// เฉพาะที่อนุมัติภายใน days วัน (ไม่มีวันอนุมัติ ใช้วันยื่น) · คืน [{ a, d }] d = อนุมัติมากี่วัน นานสุดก่อน
export function finApprovedNoBooking(apps = [], { bookings = [], customers = [], today = '', days = 45 } = {}) {
  const ph = x => String(x || '').replace(/\D/g, '').slice(-9)
  const nm = x => String(x || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/\s+/g, '').toLowerCase()
  const n0 = Date.parse(today)
  const ago = d => { const t = Date.parse(String(d || '').slice(0, 10)); return Number.isFinite(t) && Number.isFinite(n0) ? Math.round((n0 - t) / 864e5) : null }
  const live = (bookings || []).filter(b => b && !b.deleted && !/ถอน|ยกเลิก|cancel/i.test(String(b.status || '')))
  const custs = new Map((customers || []).filter(c => c && c.id).map(c => [c.id, c]))
  return (apps || []).filter(a => a && !a.deleted && a.status === 'approved' && !a.bookingId)
    .map(a => ({ a, d: ago(a.approvedDate || a.submittedDate) }))
    .filter(({ a, d }) => {
      if (d == null || d < 0 || d > days) return false
      const c = a.customerId ? custs.get(a.customerId) : null
      if (c && (c.bookingId || ['booking', 'delivered'].includes(c.stage))) return false
      const since = ago(a.submittedDate || a.approvedDate)
      const ids = new Set([a.customerId].filter(Boolean)), phs = new Set([ph(a.phone), ph(c?.phone)].filter(p => p.length === 9)), name = nm(a.custName)
      return !live.some(b => {
        const bd = ago(b.bookingDate || b.createdAt)
        if (bd != null && since != null && bd > since + 30) return false
        return (b.customerId && ids.has(b.customerId)) || phs.has(ph(b.phone)) || (name.length >= 4 && nm(b.custName) === name)
      })
    }).sort((x, y) => y.d - x.d)
}

export function finApprovedNoBookingLines(list = [], max = 6) {
  if (!list.length) return []
  const first = n => String(n || 'ลูกค้า').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)[0]
  return [`✅ ไฟแนนซ์ผ่านแล้ว ยังไม่ทำใบจอง ${list.length} ราย — โทรนัดเซ็นจองวันนี้`, ...list.slice(0, max).map(({ a, d }) => `  • ${first(a.custName)}${a.bank ? ` (${a.bank})` : ''}${a.vehicle ? ` · ${a.vehicle}` : ''} · ผ่านมา ${d} วัน`),
    ...(list.length > max ? [`  …อีก ${list.length - max} ราย`] : [])]
}

// (v1.0.2122) "ใครไฟแนนซ์ผ่านแล้วบ้าง" / "ไฟแนนซ์ผ่านแล้วยังไม่จอง" / "ใครผ่านไฟแนนซ์แล้ว" (ไม่มีชื่อลูกค้านำหน้า) — LINE + LAMI ใช้ร่วมกัน
export function isFinOkQuestion(t = '') {
  const z = String(t || '').replace(/\s+/g, '').replace(/(?:ครับ|คะ|ค่ะ|(?<!มา|ถา|[ชธฒต])นะ|จ้า)+$/, '').replace(/[?？]+$/, '')
  if (!z || z.length > 50) return false
  return /^(?:มี)?(?:ใคร|ลูกค้า|คน)?(?:ไหน|ที่)?ไฟแนน(?:ซ์|ท์)(?:ผ่าน|อนุมัติ)(?:แล้ว)?(?:แต่)?(?:ยังไม่(?:ได้)?(?:ทำ)?(?:ใบ)?จอง)?(?:กี่คน|กี่ราย|ใครบ้าง|บ้าง)?$/.test(z) || /^(?:ลูกค้า)?(?:ใคร|คนไหน)(?:ผ่าน|ได้)ไฟแนน(?:ซ์|ท์)(?:แล้ว)?(?:บ้าง)?$/.test(z)
}

// (v1.0.2124) ไฟแนนซ์ไม่ผ่าน → บอกเซลส์ทางไปต่อทันที: ธนาคารอื่นที่ตั้งเรทไว้ (ไม่รวมแบงก์ที่เพิ่งตก) + คำสั่งยื่นใหม่พร้อมดาวน์สูงขึ้น
/** (v1.0.2924) ธนาคารที่ยื่นต่อได้ เรียงผ่านบ่อยสุดก่อน → [{ n, label }] · who = ใบที่ไม่ผ่าน (ตัดธนาคารที่คนเดียวกันยื่นค้าง/ไม่ผ่านใน 90 วัน) */
export function finNextBanks(rejectedBank = '', banks = [], apps = null, who = null) {
  const names = [...new Set((banks || []).map(b => typeof b === 'string' ? { name: b } : b).filter(b => b && !b.deleted && String(b.name || '').trim()).map(b => String(b.name).trim()))]
  const same = a => who && (a.customerId && who.customerId ? a.customerId === who.customerId : a.custName && a.custName === who.custName)
  const at = Date.parse(String(who?.rejectedDate || who?.submittedDate || '').slice(0, 10)) || 0
  const near = a => { const t = Date.parse(String(a.submittedDate || '').slice(0, 10)); return !at || !t || Math.abs(at - t) <= 90 * 864e5 }
  const tried = [rejectedBank, ...(who ? (apps || []).filter(a => a && !a.deleted && a.bank && same(a) && near(a) && a.status !== 'draft').map(a => a.bank) : [])].filter(Boolean)
  let others = names.filter(n => !tried.some(t => matchBankOption(t, [n])))
  // (v1.0.2133) มีประวัติใบยื่นในแอป → เรียงธนาคารที่ผ่านบ่อยสุดก่อน (≥2 ใบที่รู้ผล) พร้อม %
  const rate = {}
  if (apps) others.forEach(n => { const done = (apps || []).filter(a => a && !a.deleted && ['approved', 'rejected'].includes(a.status) && matchBankOption(a.bank || '', [n])); if (done.length >= 2) rate[n] = done.filter(a => a.status === 'approved').length / done.length })
  others = [...others].sort((a, b) => (rate[b] ?? -1) - (rate[a] ?? -1))
  return others.map(n => ({ n, label: rate[n] != null ? `${n} (ผ่าน ${Math.round(rate[n] * 100)}%)` : n }))
}
/** ใบที่ไม่ผ่าน → ค่าเริ่มต้นฟอร์มยื่นธนาคารใหม่ (ข้อมูล + เอกสารเดิม) */
export const finRetryPrefill = (a, bank = '') => ({ customerId: a.customerId || null, bookingId: a.bookingId || null, custName: a.custName, phone: a.phone, occupation: a.occupation, vehicle: a.vehicle, vehiclePrice: a.vehiclePrice, downPayment: a.downPayment, tenure: a.tenure, bank, documents: a.documents || [], note: `ยื่นใหม่หลัง ${a.bank || 'ธนาคารเดิม'} ไม่ผ่าน` })
export function finRetryHint(first = '', rejectedBank = '', banks = [], apps = null, app = null) {
  const others = finNextBanks(rejectedBank, banks, apps, app)
  const who = String(first || '').trim() || '<ชื่อ>'
  const lines = [`🔁 ทางไปต่อ: ยื่นธนาคารอื่น · เพิ่มดาวน์ · เพิ่มผู้กู้ร่วม/ผู้ค้ำ`]
  if (others.length) lines.push(`🏦 ธนาคารอื่นในระบบ: ${others.slice(0, 5).map(x => x.label).join(', ')}${others.length > 5 ? ' …' : ''}`)
  lines.push(`💡 ยื่นใหม่พิมพ์: "ยื่นไฟแนนซ์ ${who} ${others[0]?.n || '<ธนาคารอื่น>'} ดาวน์ 30%"`)
  return lines.join('\n')
}

// (v1.0.2127) รายงาน 18:00: ไฟแนนซ์วันนี้ — ยื่น / ผ่าน (ชื่อ) / ไม่ผ่าน (ใบยื่นในแอป) · ไม่มีอะไร = null
export function finDayLine(apps = [], today = '') {
  const live = (apps || []).filter(a => a && !a.deleted)
  const d = v => String(v || '').slice(0, 10)
  const first = n => String(n || 'ลูกค้า').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)[0]
  const sub = live.filter(a => d(a.submittedDate) === today && ['submitted', 'pending', 'approved', 'rejected'].includes(a.status)).length
  const ok = live.filter(a => a.status === 'approved' && d(a.approvedDate) === today)
  const no = live.filter(a => a.status === 'rejected' && d(a.rejectedDate) === today)
  if (!sub && !ok.length && !no.length) return null
  return `  • 🏦 ไฟแนนซ์วันนี้: ยื่น ${sub} · ผ่าน ${ok.length}${ok.length ? ` (${ok.slice(0, 4).map(a => first(a.custName)).join(', ')}${ok.length > 4 ? ' …' : ''})` : ''} · ไม่ผ่าน ${no.length}`
}

// (v1.0.2130) สรุปวันจันทร์: ไฟแนนซ์สัปดาห์ที่แล้ว (ยื่น/ผ่าน/ไม่ผ่าน) + อัตราผ่าน 90 วันแยกธนาคาร (ธนาคารละ ≥2 ใบที่รู้ผล)
export function finWeekLines(apps, { range, today } = {}) {
  if (!Array.isArray(apps) || !range) return []
  const live = apps.filter(a => a && !a.deleted)
  const d = v => String(v || '').slice(0, 10)
  const inR = (v, r) => { const x = d(v); return !!x && x >= r[0] && x <= r[1] }
  const sub = live.filter(a => inR(a.submittedDate, range) && a.status !== 'draft').length
  const ok = live.filter(a => a.status === 'approved' && inR(a.approvedDate, range)).length
  const no = live.filter(a => a.status === 'rejected' && inR(a.rejectedDate, range)).length
  const d90 = today ? new Date(Date.parse(today + 'T00:00:00Z') - 90 * 864e5).toISOString().slice(0, 10) : range[0]
  const r90 = [d90, range[1]]
  const decided = live.filter(a => (a.status === 'approved' && inR(a.approvedDate || a.submittedDate, r90)) || (a.status === 'rejected' && inR(a.rejectedDate || a.submittedDate, r90)))
  if (!sub && !ok && !no && !decided.length) return []
  const byBank = {}
  decided.forEach(a => { const k = String(a.bank || 'ไม่ระบุ').trim() || 'ไม่ระบุ'; const r = byBank[k] ||= { n: 0, ok: 0 }; r.n++; if (a.status === 'approved') r.ok++ })
  const bankTxt = Object.entries(byBank).filter(([, r]) => r.n >= 2).sort((x, y) => y[1].ok / y[1].n - x[1].ok / x[1].n || y[1].n - x[1].n).slice(0, 4).map(([k, r]) => `${k} ${Math.round(r.ok / r.n * 100)}% (${r.ok}/${r.n})`).join(' · ')
  const okAll = decided.filter(a => a.status === 'approved').length
  return ['', `🏦 ไฟแนนซ์: ยื่น ${sub} · ผ่าน ${ok} · ไม่ผ่าน ${no}`,
    decided.length ? `    ผ่าน (90 วัน): ${Math.round(okAll / decided.length * 100)}% — ${okAll}/${decided.length} ใบที่รู้ผล` : null,
    bankTxt ? `    แยกธนาคาร: ${bankTxt}` : null].filter(x => x != null)
}

// (v1.0.2131) อัตราผ่านไฟแนนซ์แยกธนาคาร จากใบยื่นในแอป (N วัน) — ต่อท้ายคำตอบ "แบงก์ไหนผ่านง่าย" (LINE/LAMI)
export function finBankRateLines(apps = [], today = '', days = 180) {
  const live = (apps || []).filter(a => a && !a.deleted)
  const d = v => String(v || '').slice(0, 10)
  const from = today ? new Date(Date.parse(today + 'T00:00:00Z') - days * 864e5).toISOString().slice(0, 10) : ''
  const rows = {}
  live.forEach(a => {
    const when = d(a.approvedDate || a.rejectedDate || a.submittedDate)
    if (!when || (from && when < from) || a.status === 'draft' || a.status === 'cancelled') return
    const k = String(a.bank || 'ไม่ระบุ').trim() || 'ไม่ระบุ'
    const r = rows[k] ||= { name: k, n: 0, ok: 0, no: 0, wait: 0 }
    r.n++; if (a.status === 'approved') r.ok++; else if (a.status === 'rejected') r.no++; else r.wait++
  })
  const list = Object.values(rows).sort((a, b) => b.ok - a.ok || b.n - a.n)
  if (!list.length) return []
  const pct = r => (r.ok + r.no) ? ` · ผ่าน ${Math.round(r.ok / (r.ok + r.no) * 100)}%` : ''
  const best = list.filter(r => r.ok + r.no >= 3).sort((a, b) => b.ok / (b.ok + b.no) - a.ok / (a.ok + a.no))[0]
  return [`📱 ใบยื่นไฟแนนซ์ในแอป ${days} วัน`, ...list.slice(0, 8).map((r, i) => `${i + 1}. ${r.name} — ยื่น ${r.n} · ✅ ${r.ok} · ❌ ${r.no} · ⏳ ${r.wait}${pct(r)}`),
    ...(best ? [`💡 ในแอป ${best.name} ผ่านง่ายสุด (${Math.round(best.ok / (best.ok + best.no) * 100)}%)`] : [])]
}

// (v1.0.2134) ข้อมูลตั้งต้นฟอร์มยื่นไฟแนนซ์จากใบเสนอราคา (หน้าใบเสนอ + งานของฉันวันนี้ใช้ร่วมกัน)
export function quoteFinPrefill(q = {}) {
  return { customerId: q.customerId || '', custName: q.customerName || '', phone: q.phone || '', vehicle: String(q.vehicleLabel || '').trim(), vehiclePrice: Number(q.finalPrice) || '', downPayment: Number(q.downPayment) || '', ...(Number(q.term) ? { tenure: Number(q.term) } : {}), ...(q.financeCo ? { bank: q.financeCo } : {}) }
}
// ตกลงใบเสนอแบบผ่อนแล้ว แต่ยังไม่มีใบยื่นไฟแนนซ์ของลูกค้าคนนี้ (นับทุกสถานะยกเว้นยกเลิก)
export function quoteNeedsFinApp(q = {}, apps = []) {
  if (!q || q.status !== 'accepted' || !quoteFinHint(q)) return false
  const name = String(q.customerName || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)
  return !pickFinApp(apps, { id: q.customerId || '__none', phone: q.phone, firstName: name[0], lastName: name.slice(1).join(' ') }, { withRejected: true })
}

// (v1.0.2136) LINE "หา วิภา": ขั้นต่อไปด้านไฟแนนซ์ของลูกค้าคนนี้ (1 บรรทัด) · ไม่มีอะไรต้องทำ = ''
export function finNextTip(c = {}, app = null, quotes = []) {
  const first = String(c.firstName || '').trim().split(/\s+/)[0] || 'ลูกค้า'
  const booked = !!c.bookingId || ['booking', 'delivered'].includes(c.stage)
  if (app?.status === 'approved' && !app.bookingId && !booked) return `💡 ไฟแนนซ์ผ่านแล้ว → โทรนัดเซ็นใบจอง${first !== 'ลูกค้า' ? ' ' + first : ''} (ข้อความแจ้งลูกค้าอยู่ในหน้าไฟแนนซ์)`
  if (app?.status === 'rejected' && !booked) return `💡 ไฟแนนซ์${app.bank ? ' ' + app.bank + ' ' : ''}ไม่ผ่าน → ลองธนาคารอื่น: "ยื่นไฟแนนซ์ ${first} <ธนาคารอื่น> ดาวน์ 30%"`
  if (!app && !booked) { const q = (quotes || []).find(x => x && x.status === 'accepted' && quoteFinHint(x)); if (q) return `💡 ตกลงใบเสนอแบบผ่อนแล้ว ยังไม่ยื่นไฟแนนซ์ → พิมพ์: ${quoteFinHint(q)}` }
  return ''
}

// (v1.0.2145) ไฟแนนซ์ไม่ผ่านภายใน N วัน และลูกค้ายังไม่มีใบยื่นใหม่ (ใบที่ยื่นหลังจากนั้น) → ควรลองธนาคารอื่น · [{ a, d }]
export function finRejectedOpen(apps = [], today = '', days = 14) {
  const live = (apps || []).filter(a => a && !a.deleted && a.status !== 'cancelled')
  const n0 = Date.parse(today)
  const p9 = v => String(v || '').replace(/\D/g, '').slice(-9)
  const nm = v => String(v || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/\s+/g, '')
  const same = (x, y) => (x.customerId && x.customerId === y.customerId) || (p9(x.phone).length === 9 && p9(x.phone) === p9(y.phone)) || (nm(x.custName).length >= 2 && nm(x.custName) === nm(y.custName))
  return live.filter(a => a.status === 'rejected').map(a => { const t = Date.parse(String(a.rejectedDate || a.submittedDate || '').slice(0, 10)); return { a, d: Number.isFinite(t) && Number.isFinite(n0) ? Math.round((n0 - t) / 864e5) : null } })
    .filter(({ a, d }) => d != null && d >= 0 && d <= days && !live.some(b => b !== a && b.id !== a.id && same(a, b) && String(b.submittedDate || '') >= String(a.submittedDate || '') && b.status !== 'rejected'))
    .sort((x, y) => x.d - y.d)
}

// (v1.0.2683) เอกสารลูกค้าเข้าแฟ้มแล้ว แต่ยังไม่มีใบยื่นไฟแนนซ์ → ปุ่มเดียวเปิดใบยื่น ติ๊กเอกสารที่ได้แล้ว (ไฟล์นี้ + ที่เคยส่งมา)
export function finAppPrefillFromDoc(c = {}, said = '', earlier = [], occupation = '') {
  const occ = c.occupation || occupation || ''
  const need = docsFor(occ)
  // (v1.0.2717) บัตรประชาชนในแฟ้มหมดอายุแล้ว (customers.idExpiry) → ไม่นับว่าได้บัตรแล้ว
  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
  const documents = matchDocNames([said, ...(earlier || [])].filter(Boolean).join(' '), need).filter(d => !(idExpired(c, today) && d === 'บัตรประชาชน'))
  const custName = [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || c.name || ''
  return {
    custName, phone: c.phone || '', customerId: c.id || null, occupation: occ, vehicle: c.interestedModel || '',
    documents,
    note: documents.length ? `เอกสารที่ได้แล้ว: ${documents.join(' · ')} (จาก 📥 โยนเอกสารให้ AI)` : '',
  }
}

// (v1.0.2704) ยังไม่มีใบยื่นไฟแนนซ์ แต่ถาม "วิภาขาดเอกสารอะไร" → ดูจากเอกสารที่ส่งให้ AI อ่านเข้าแฟ้มแล้ว (ai_documents)
// ไม่นับเอกสารของคนอื่นที่แนบไว้ในแฟ้ม (ผู้ค้ำ/คู่สมรส: savedTo.other) · '' = ยังไม่มีเอกสารที่อ่านเข้าแฟ้ม
export function aiDocsHaveLines(c = {}, docs = [], occupation = '') {
  const texts = (docs || []).filter(d => d && !d.deleted && d.category === 'customer_doc' && d.status === 'saved' && d.savedTo?.customerId === c.id && !d.savedTo?.other).map(d => `${d.title || ''} ${d.summary || ''} ${(d.savedTo?.docTypes || []).join(' ')}`)
  if (!c.id || !texts.length) return []
  const pre = finAppPrefillFromDoc(c, '', texts, occupation)
  const need = docsFor(pre.occupation), have = pre.documents, missing = need.filter(d => !have.includes(d))
  return [
    `📥 จากเอกสารที่ส่งให้ AI อ่านเข้าแฟ้มแล้ว ${texts.length} ไฟล์: ${have.length ? have.map(d => `✅ ${d}`).join(' · ') : 'ยังจับคู่กับรายการเอกสารไม่ได้'}`,
    missing.length ? `⏳ ยังขาด: ${missing.join(' · ')}` : '🎉 ครบตามรายการแล้ว — เปิดใบยื่นไฟแนนซ์ได้เลย (ระบบติ๊กเอกสารให้)',
    ...(pre.occupation ? [] : ['ℹ️ ยังไม่รู้อาชีพลูกค้า — รายการนี้เป็นแบบทั่วไป (บอกอาชีพได้ เช่น "วิภา อาชีพ พนักงานบริษัท")']),
  ]
}

// (v1.0.2707) ลูกค้าที่ส่งเอกสารให้ AI อ่านเข้าแฟ้มครบตามอาชีพแล้ว แต่ยังไม่มีใบยื่นไฟแนนซ์ → เปิดใบยื่นได้เลย (My Day + 09:00)
// ไม่นับลูกค้าที่ปิดไม่ได้/ส่งมอบแล้ว และเอกสารเก่ากว่า days วัน · คืน [{ c, pre, n }] (pre = ค่าที่เติมให้ฟอร์มยื่นไฟแนนซ์)
export function aiDocsReadyNoApp(customers = [], docs = [], apps = [], { today = '', days = 45 } = {}) {
  const since = today ? new Date(Date.parse(today) - days * 86400000).toISOString().slice(0, 10) : ''
  const by = new Map()
  for (const d of docs || []) {
    const id = d?.savedTo?.customerId
    if (!id || d.deleted || d.category !== 'customer_doc' || d.status !== 'saved' || d.savedTo.other) continue
    const at = typeof d.createdAt === 'string' ? d.createdAt.slice(0, 10) : d.createdAt?.toDate ? d.createdAt.toDate().toISOString().slice(0, 10) : d.createdAt?.seconds ? new Date(d.createdAt.seconds * 1000).toISOString().slice(0, 10) : ''
    if (since && at && at < since) continue
    by.set(id, [...(by.get(id) || []), `${d.title || ''} ${d.summary || ''}`])
  }
  const out = []
  for (const c of customers || []) {
    const texts = c && by.get(c.id)
    if (!texts || c.deleted || c.isLost || c.deliveryDate || c.deliveredAt) continue
    if (pickFinApp(apps, c, { withRejected: true })) continue
    const pre = finAppPrefillFromDoc(c, '', texts)
    const need = docsFor(pre.occupation)
    if (need.length && need.every(d => pre.documents.includes(d))) out.push({ c, pre, n: texts.length })
  }
  return out
}

// (v1.0.2715) วันบัตรประชาชนหมดอายุ (AI อ่านจากบัตร) — ใช้ทั้งหน้าโยนเอกสาร LINE และหน้าใบยื่นไฟแนนซ์
const dmyTh = d => /^\d{4}-\d{2}-\d{2}/.test(d || '') ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${+d.slice(0, 4) + 543}` : ''
export function idExpired(c = {}, today = '') {
  return !!(c?.idExpiry && today && c.idExpiry < today)
}
// (v1.0.2715) 🪪 วันบัตรประชาชนหมดอายุ → เตือนก่อนยื่นไฟแนนซ์ (หมดแล้ว / เหลือไม่ถึง 60 วัน)
export function idExpiryLine(c = {}, today = '') {
  const e = c?.idExpiry
  if (!e || !today) return ''
  if (e < today) return `⚠️ บัตรประชาชนหมดอายุแล้ว (${dmyTh(e)}) — ไฟแนนซ์ไม่รับ ให้ลูกค้าทำบัตรใหม่ก่อนยื่น (ยังไม่ติ๊กบัตรประชาชนให้)`
  const days = Math.round((Date.UTC(+e.slice(0, 4), +e.slice(5, 7) - 1, +e.slice(8, 10)) - Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10))) / 86400000)
  return days <= 60 ? `⏳ บัตรประชาชนจะหมดอายุ ${dmyTh(e)} (อีก ${days} วัน) — ถ้าจะยื่นไฟแนนซ์ ยื่นก่อนวันนั้น หรือให้ลูกค้าต่อบัตรก่อน` : ''
}
