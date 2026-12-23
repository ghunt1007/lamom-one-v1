// (v1.0.2882) ไฟล์ราคาของแต่ง / ใบแจ้งค่าคอม ที่เป็นตารางยาว (Excel/CSV) → อ่านจากตารางตรงๆ ครบทุกแถว
// เดิม AI ตอบของแต่งได้ 60 รายการแรก และตัวเลขค่าคอมหลายสิบแถวเสี่ยงอ่านคลาดเคลื่อน
// ไม่มั่นใจว่าเป็นตารางแบบนี้ = null (ให้ AI อ่านตามเดิม) · ฟังก์ชันล้วน ใช้ทั้งเว็บและ LINE
import { cells, TABLE_MIN, TABLE_MAX } from './leadTable.js'
import { looseNum } from './looseRead.js'

const norm = s => String(s ?? '').toLowerCase().replace(/[\s_\-.*:/()#฿]/g, '').replace(/บาท$/, '')
const col = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.map(norm)]))
const ACC = col({
  name: ['รายการ', 'ชื่อสินค้า', 'สินค้า', 'ชื่ออุปกรณ์', 'อุปกรณ์', 'ของแต่ง', 'ชื่อของแต่ง', 'รายการอุปกรณ์', 'รายการของแต่ง', 'รายละเอียด', 'รายละเอียดสินค้า', 'item', 'item name', 'description', 'accessory', 'accessories', 'product', 'product name'],
  price: ['ราคาขายรวมติดตั้ง', 'ราคารวมติดตั้ง', 'ราคาขาย', 'ราคาขายปลีก', 'ราคาปลีก', 'ราคา', 'ราคาต่อชุด', 'ราคาชุดละ', 'retail price', 'selling price', 'price', 'srp'],
  cost: ['ราคาทุน', 'ต้นทุน', 'ทุน', 'ราคาส่ง', 'cost', 'dealer price', 'dealer cost'],
  cat: ['หมวด', 'หมวดหมู่', 'ประเภท', 'category', 'group', 'กลุ่ม'],
  model: ['รุ่น', 'รุ่นรถ', 'ใช้กับรุ่น', 'สำหรับรุ่น', 'model'],
})
const COMM = col({
  custName: ['ชื่อลูกค้า', 'ลูกค้า', 'ชื่อ-นามสกุล', 'ชื่อ - สกุล', 'ชื่อผู้จอง', 'ผู้จอง', 'ชื่อผู้ซื้อ', 'customer', 'customer name'],
  bookingNo: ['เลขใบจอง', 'เลขที่ใบจอง', 'ใบจอง', 'เลขจอง', 'เลขที่จอง', 'booking no', 'booking id', 'booking number'],
  vin: ['vin', 'vin no', 'เลขตัวถัง', 'เลขที่ตัวถัง', 'หมายเลขตัวถัง', 'เลขถัง', 'ตัวถัง', 'chassis no', 'chassis number'],
  model: ['รุ่น', 'รุ่นรถ', 'model', 'รถ'], sales: ['เซลส์', 'เซลล์', 'เซล', 'พนักงานขาย', 'ผู้ขาย', 'ที่ปรึกษาการขาย', 'sales', 'sales name', 'sc'],
  month: ['เดือน', 'งวด', 'ประจำเดือน', 'month', 'period'],
  total: ['รวม', 'รวมทั้งสิ้น', 'รวมค่าคอม', 'ค่าคอมรวม', 'ค่าคอมมิชชั่นรวม', 'รวมเงินได้', 'เงินได้รวม', 'ยอดรวม', 'total', 'total commission'],
})
const COMM_AMT = /^(?:ค่า)?คอม(?:มิชชั่น|มิชชัน)?|^commission|^เงินได้|^incentive|^อินเซนทีฟ/
const ACC_WORD = /ของแต่ง|อุปกรณ์(?:ตกแต่ง|เสริม)?|ชุดแต่ง|accessor/i
// มีคอลัมน์พวกนี้ = ใบแจ้งหนี้/สต็อก/ใบสั่งซื้อ ไม่ใช่ใบราคา
const NOT_ACC = /จำนวน|qty|quantity|คงเหลือ|วันที่|date|ลูกค้า|ตัวถัง|vin|ค่าแรง|เลขที่ใบ|ยอดรวม/i

/** หมวดของแต่งจากชื่อ (ชุดเดียวกับที่ AI ใช้) */
export function accCat(s = '') {
  const t = String(s)
  if (/ชาร์จ|charg|v2l/i.test(t)) return 'charging'
  if (/ฟิล์ม|เคลือบ|กันชน|พรม|ยางปู|ผ้ายาง|ถาด|กันรอย|บังโคลน|กันโคลน|ผ้าคลุม|film|mat\b|coating/i.test(t)) return 'protect'
  if (/(?<!ก)ล้อ|แม็ก|สปอยเลอร์|สเกิร์ต|คิ้ว|ชุดแต่ง|แร็ค|แรค|หลังคา|บันได|ไฟหน้า|ไฟท้าย|โลโก้|wheel|spoiler|skirt|rack/i.test(t)) return 'exterior'
  return 'comfort'
}

const short = f => String(f).replace(/\.\w+$/, '').slice(0, 40)
const sepOf = l => l.includes(' | ') ? ' | ' : l.includes('\t') ? '\t' : ','
const find = (h, words) => { for (const w of words) { const i = h.indexOf(w); if (i >= 0) return i } return -1 }

function readTable(text, { headOf, rowOf, max }) {
  const rows = []; let head = null, sep = '', total = 0
  for (const line of String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (/^=== ชีต: /.test(line)) { head = null; continue }
    if (!line.trim() || /^\(ต่อ\)$|^… \(/.test(line)) continue
    const sp = head ? sep : sepOf(line), c = cells(line, sp), z = c.map(norm)
    const h = headOf(z, c)
    if (h === false) return null // ตารางเรื่องอื่น
    if (h) { head = h; sep = sp; continue }
    if (!head || /^(?:รวม|ยอดรวม|total|grand total|หมายเหตุ)/i.test(c.find(Boolean) || '')) continue
    const row = rowOf(k => head[k] >= 0 ? String(c[head[k]] || '').trim() : '')
    if (!row) continue
    total++
    if (rows.length < max) rows.push(row)
  }
  return { rows, total }
}

/** ใบราคาของแต่งยาว → { category:'accessory_list', accs, table:true } · null = ไม่ใช่/ไม่มั่นใจ */
export function accTableFromText(text, { fileName = '', min = TABLE_MIN, max = TABLE_MAX } = {}) {
  const src = String(text || '')
  if (src.split('\n').length < min || !(ACC_WORD.test(fileName) || ACC_WORD.test(src.slice(0, 600)))) return null
  const r = readTable(src, { max, headOf: (z, c) => {
    const m = Object.fromEntries(Object.entries(ACC).map(([k, w]) => [k, find(z, w)]))
    if (m.name < 0 || m.price < 0) return null
    return c.some(x => NOT_ACC.test(x)) ? false : m
  }, rowOf: g => {
    const price = looseNum(g('price')), name = g('name')
    return name && price >= 50 ? { name, price, cost: looseNum(g('cost')) || 0, cat: accCat(`${name} ${g('cat')}`), model: g('model') } : null
  } })
  if (!r || r.total < min) return null
  const more = r.total - r.rows.length
  return { category: 'accessory_list', table: true, accs: r.rows, title: `ราคาของแต่ง ${r.total} รายการ${fileName ? ` (${short(fileName)})` : ''}`,
    summary: `อ่านจากตารางตรงๆ ครบทุกแถว ${r.rows.length} รายการ${more > 0 ? ` · เกิน ${max} รายการ อีก ${more} รายการให้แบ่งไฟล์แล้วโยนใหม่` : ''}` }
}

/** ใบแจ้งค่าคอมยาว → { category:'commission_list', cars, table:true } · คอลัมน์เงินหลายช่องแต่ไม่มีช่องรวม = null */
export function commTableFromText(text, { fileName = '', min = 16, max = TABLE_MAX } = {}) {
  const src = String(text || '')
  if (src.split('\n').length < min) return null
  const r = readTable(src, { max, headOf: z => {
    const m = Object.fromEntries(Object.entries(COMM).map(([k, w]) => [k, find(z, w)]))
    const amts = z.map((x, i) => COMM_AMT.test(x) && i !== m.total ? i : -1).filter(i => i >= 0)
    if ((m.custName < 0 && m.bookingNo < 0 && m.vin < 0) || (!amts.length && !(m.total >= 0 && /ค่าคอม|commission/i.test(fileName)))) return null
    if (m.total < 0 && amts.length > 1) return false // ไม่รู้ว่าช่องไหนคือยอดที่ได้จริง
    if (z.some(x => /หัก|ภาษี|สุทธิ|net|tax/.test(x))) return false // มียอดหัก ให้ AI ดูว่าช่องไหนคือยอดก่อนหัก
    return { ...m, amount: m.total >= 0 ? m.total : amts[0] }
  }, rowOf: g => {
    const amount = looseNum(g('amount'))
    return amount && (g('custName') || g('bookingNo') || g('vin')) ? { custName: g('custName'), bookingNo: g('bookingNo'), vin: g('vin'), model: g('model'), sales: g('sales'), month: g('month'), amount } : null
  } })
  if (!r || r.total < min) return null
  const more = r.total - r.rows.length
  return { category: 'commission_list', table: true, cars: r.rows, ...(more > 0 ? { partial: true } : {}), title: `ใบแจ้งค่าคอม ${r.total} แถว${fileName ? ` (${short(fileName)})` : ''}`,
    summary: `อ่านจากตารางตรงๆ ครบทุกแถว ${r.rows.length} แถว${more > 0 ? ` · เกิน ${max} แถว อีก ${more} แถวให้แบ่งไฟล์แล้วโยนใหม่` : ''}` }
}
/** ลองทีละแบบ */
export const priceTableFromText = (text, o) => accTableFromText(text, o) || commTableFromText(text, o)
