// (v1.0.2876) ไฟล์ตารางรายชื่อลูกค้ายาวๆ (Excel/CSV) — AI ตอบได้ครั้งละ 50 คน แถวที่เหลือหายไปเงียบๆ
// มีหัวตาราง ชื่อ + เบอร์ ชัดเจน และเกิน 40 แถว → อ่านจากตารางตรงๆ ครบทุกแถว ไม่ต้องส่งข้อมูลลูกค้าให้ AI
// ฟังก์ชันล้วน ใช้ทั้งเว็บ (DocReader.js) และ LINE (workers/lineDoc.js)
import { LEAD_COLUMNS } from './leadColumns.js'

export const TABLE_MIN = 41, TABLE_MAX = 500
const norm = s => String(s ?? '').toLowerCase().replace(/[\s_\-.*:]/g, '')
const MORE = {
  phone: ['เบอร์ติดต่อ', 'เบอร์มือถือ', 'โทร', 'หมายเลขโทรศัพท์', 'telephone', 'เบอร์ลูกค้า'], fullName: ['รายชื่อ', 'ชื่อผู้ติดต่อ', 'ชื่อ-สกุล', 'ชื่อ สกุล', 'ชื่อสกุล', 'customer', 'customer name', 'ชื่อผู้สนใจ'],
  interestedModel: ['รุ่นรถ', 'รถที่สนใจ', 'สนใจรุ่น', 'สนใจ'], notes: ['ผลการติดตาม', 'ผลการโทร', 'ผลคุย', 'สถานะ', 'รายละเอียด', 'ผลติดตาม', 'comment', 'remark', 'บันทึก'],
  next: ['นัดครั้งต่อไป', 'นัดครั้งหน้า', 'วันนัด', 'นัดติดตาม', 'วันที่นัด', 'โทรกลับ', 'วันโทรกลับ', 'ติดตามครั้งต่อไป', 'next', 'next follow up', 'follow up date'],
}
const COLS = Object.fromEntries(['firstName', 'lastName', 'fullName', 'phone', 'lineId', 'interestedModel', 'notes', 'next'].map(k => [k, [...(LEAD_COLUMNS[k] || []), ...(MORE[k] || [])].map(norm)]))
// ตารางของงานอื่น (ใบจอง ส่งมอบ ป้าย รถเข้า คอม) มีชื่อ+เบอร์เหมือนกัน — ให้ AI จัดประเภทเอง
const OTHER = /จอง|ตัวถัง|vin|ส่งมอบ|รับรถ|ป้าย|ทะเบียน|ไฟแนนซ์|ค่าคอม|กรมธรรม์|เลขบัตร|ใบเสนอ/i

export function cells(line, sep) {
  if (sep !== ',') return line.split(sep).map(x => x.trim())
  const out = []; let cur = '', q = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++ } else q = false } else cur += ch } else if (ch === '"') q = true
    else if (ch === ',') { out.push(cur.trim()); cur = '' } else cur += ch
  }
  out.push(cur.trim())
  return out
}

/** ข้อความตาราง → { category:'lead_list', leads, more } รูปแบบเดียวกับคำตอบ AI · ไม่ใช่รายชื่อยาว/ไม่มั่นใจ = null */
export function leadTableFromText(text, { fileName = '', min = TABLE_MIN, max = TABLE_MAX } = {}) {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/)
  if (lines.length < min) return null
  let head = null, sep = '', leads = [], total = 0
  for (const line of lines) {
    if (/^=== ชีต: /.test(line)) { head = null; continue }
    if (!line.trim() || /^\(ต่อ\)$|^… \(/.test(line)) continue
    if (!head) {
      const s = line.includes(' | ') ? ' | ' : line.includes('\t') ? '\t' : ','
      const h = cells(line, s), z = h.map(norm), at = k => z.findIndex(c => c && COLS[k].includes(c))
      const m = Object.fromEntries(Object.keys(COLS).map(k => [k, at(k)]))
      if ((m.fullName >= 0 || m.firstName >= 0) && (m.phone >= 0 || m.lineId >= 0)) {
        if (h.some(x => OTHER.test(x))) return null
        head = m; sep = s
      }
      continue
    }
    const c = cells(line, sep), g = k => head[k] >= 0 ? String(c[head[k]] || '').trim() : ''
    const name = (g('fullName') || [g('firstName'), g('lastName')].filter(Boolean).join(' ')).trim()
    if (!name || COLS.fullName.includes(norm(name)) || COLS.firstName.includes(norm(name))) continue
    if (!g('phone') && !g('lineId') && !g('notes') && !g('next')) continue
    total++
    if (leads.length < max) leads.push({ name, phone: g('phone'), lineId: g('lineId'), model: g('interestedModel'), note: g('notes'), next: g('next') })
  }
  if (total < min) return null
  const more = total - leads.length
  return { category: 'lead_list', title: `รายชื่อลูกค้า ${total} คน${fileName ? ` (${String(fileName).replace(/\.\w+$/, '').slice(0, 40)})` : ''}`, summary: `อ่านจากตารางตรงๆ ครบทุกแถว ${leads.length} คน (ไม่ได้ส่งให้ AI)${more ? ` · เหลืออีก ${more} คน แยกเป็นไฟล์ถัดไป` : ''}`, keyPoints: [], leads, table: true }
}
