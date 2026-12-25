// ไม่ import อะไร — ใช้ได้ทั้งเว็บและ worker
// (v1.0.1539) คอลัมน์ Y/N ของ Sheet ที่ถามได้ว่า "ใบไหนยังไม่ได้…"
const YN_ASK = [
  { re: /ส่ง\s*มอบ\s*(?:ใน|ลง)?\s*dms|(?:ลง|คีย์)\s*(?:ส่งมอบ)?\s*(?:ใน)?\s*dms\s*(?:ว่า)?\s*ส่งมอบ/i, f: 'dmsDelivered', h: 'ส่งมอบDMS', label: 'ส่งมอบใน DMS', delivered: true },
  { re: /^(?:จ่าย|เบิก|รับ|โอน)?\s*(?:ค่า)?\s*คอม(?!พิว|เพล)/, f: 'comPaid', h: 'ค่าคอม', label: 'จ่ายค่าคอม', delivered: true },
  { re: /เบิก\s*สาย\s*ชาร์จ/, f: 'chargerRequested', h: 'เบิกสายชาร์จ', label: 'เบิกสายชาร์จ' },
  { re: /สาย\s*ชาร์จ/, f: 'chargerGiven', h: 'ให้สายชาร์จ', label: 'ให้สายชาร์จ' },
  { re: /(?:แจ้ง|ทำ|ส่ง|เลือก)\s*ประกัน|^ประกัน/, f: 'insuranceNotified', h: 'แจ้งประกัน', label: 'แจ้งประกัน', not: /ต่อ\s*ประกัน|หมด/ },
  { re: /allocate|อัลโล\S*|แอลโล\S*/i, f: 'allocated', h: 'Allocate', label: ' Allocate' },
  { re: /ชุด\s*ขาย/, f: 'salesKit', h: 'ชุดขาย', label: 'ให้ชุดขาย' },
  { re: /เช็ค\s*รายการ|checklist|เช็คลิสต์/i, f: 'checklistDone', h: 'เช็ครายการ', label: 'เช็ครายการ' },
  { re: /(?:จอง|ลง|คีย์)\s*(?:ใน)?\s*dms/i, f: 'dmsBooked', h: 'จองDMS', label: 'จองใน DMS' },
  { re: /^ส่ง\s*(?:ใบ)?\s*จอง/, f: 'bookingSent', h: 'ส่งจอง', label: 'ส่งจอง' },
  { re: /^แจ้ง\s*ลูกค้า/, f: 'customerNotified', h: 'แจ้งลูกค้า', label: 'แจ้งลูกค้า' },
]
// (v1.0.1554) ช่องที่ควรกรอกแต่ยังว่าง: "ใบจองไหนยังไม่ได้ใส่ราคา" · "ใบจองที่ยังไม่ได้ใส่ไฟแนนซ์"
const MISSING_ASK = [
  { re: /^(?:ใส่|กรอก|มี)\s*ราคา/, f: 'price', h: 'ราคา', label: 'ใส่ราคา' },
  { re: /^(?:ใส่|กรอก|ระบุ|มี)\s*(?:ชื่อ)?\s*(?:ไฟแนนซ์|ไฟแนนท์|บริษัทไฟแนนซ์)/, f: 'financeCo', h: 'ไฟแนนซ์', label: 'ใส่ไฟแนนซ์' },
  { re: /^(?:ใส่|กรอก|ระบุ|มี)\s*(?:ชื่อ)?\s*(?:เซลส์|เซล|ผู้ขาย|คนขาย)/, f: 'salesName', h: 'เซลส์', label: 'ใส่ชื่อเซลส์' },
  // (v1.0.1601) ช่องฟิล์ม (ข้อความ) — ถามได้แม้ไม่มีคำว่าจอง: "รถที่ยังไม่ได้ติดฟิล์ม"
  { re: /^(?:ติด|ใส่|ทำ|กรอก)?\s*ฟิล์ม/, f: 'film', h: 'ฟิล์ม', label: 'ติดฟิล์ม', any: true },
  { re: /^(?:ใส่|กรอก|ระบุ|มี)\s*วัน\s*(?:ที่)?\s*จอง/, f: 'bookingDate', h: 'วันที่จอง', label: 'ใส่วันที่จอง' },
]
export function bookingYnColumn(s) {
  const m = String(s || '').match(/ยัง\s*ไม่(?:ได้)?\s*(?:มี|ให้|รับ|ได้|ทำ)?\s*(.{0,30})/)
  if (!m) {
    // (v1.0.1589) "ใบจองไหนไม่มีเซลส์" (ไม่มีคำว่า "ยัง") — เฉพาะช่องข้อมูลที่ขาดในใบจอง
    const r2 = /จอง/.test(String(s || '')) && String(s).match(/ไม่(?:ได้)?\s*(.{0,30})/)
    const miss2 = r2 && MISSING_ASK.find(x => x.re.test(r2[1]))
    return miss2 ? { f: miss2.f, h: miss2.h, label: miss2.label, missing: true } : null
  }
  const raw = String(s).match(/ยัง\s*ไม่(?:ได้)?\s*(.{0,30})/)
  const miss = raw && MISSING_ASK.find(x => x.re.test(raw[1]) && (x.any || /จอง/.test(s)))
  if (miss) return { f: miss.f, h: miss.h, label: miss.label, missing: true }
  // (v1.0.1587) "ค่าคอมใครยังไม่จ่าย" — คำว่าค่าคอมอยู่ก่อน "ยังไม่"
  if ((/ค่า\s*คอม(?!พิว|เพล)/.test(s) || /^คอม(?:มิชชั่น)?\s*(?:ที่|ใคร|ของใคร)?\s*ยัง/.test(s)) && /ยัง\s*ไม่(?:ได้)?\s*(?:จ่าย|เบิก|โอน|ได้|รับ)/.test(s)) { const c = YN_ASK.find(x => x.f === 'comPaid'); return { f: c.f, h: c.h, label: c.label, delivered: true } }
  const y = YN_ASK.find(x => x.re.test(m[1]) && !(x.not && x.not.test(s)))
  return y ? { f: y.f, h: y.h, label: y.label, ...(y.delivered ? { delivered: true } : {}) } : null
}
