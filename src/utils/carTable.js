// (v1.0.2878) ไฟล์ตารางรถ/ใบจองยาวๆ (Excel/CSV): ใบแจ้งรถเข้า · รายการจอง · ตารางนัดส่งมอบ · ป้ายทะเบียน
// AI ตอบได้ครั้งละไม่กี่สิบแถว แถวที่เหลือหายไปเงียบๆ → หัวตารางชัดเจนและเกิน 40 แถว อ่านจากตารางตรงๆ ครบทุกแถว
// ไม่มั่นใจว่าเป็นตารางแบบไหน = null (ให้ AI อ่านตามเดิม) · ฟังก์ชันล้วน ใช้ทั้งเว็บและ LINE
import { cells, TABLE_MIN, TABLE_MAX } from './leadTable.js'

const norm = s => String(s ?? '').toLowerCase().replace(/[\s_\-.*:/()#]/g, '')
const COLS = Object.fromEntries(Object.entries({
  no: ['ลำดับ', 'ที่', 'no', 'no.', 'ลำดับที่'],
  vin: ['vin', 'vin no', 'vin number', 'เลขตัวถัง', 'เลขที่ตัวถัง', 'หมายเลขตัวถัง', 'เลขถัง', 'ตัวถัง', 'chassis', 'chassis no', 'chassis number'],
  custName: ['ชื่อลูกค้า', 'ลูกค้า', 'ชื่อ-นามสกุล', 'ชื่อ - สกุล', 'ชื่อสกุล', 'ชื่อผู้จอง', 'ผู้จอง', 'ชื่อ', 'ชื่อผู้ซื้อ', 'ผู้ซื้อ', 'customer', 'customer name', 'name'],
  bookingNo: ['เลขใบจอง', 'เลขที่ใบจอง', 'ใบจอง', 'เลขจอง', 'เลขที่จอง', 'เลขที่การจอง', 'booking no', 'booking id', 'booking number', 'booking'],
  phone: ['เบอร์', 'เบอร์โทร', 'เบอร์โทรศัพท์', 'โทรศัพท์', 'โทร', 'เบอร์ติดต่อ', 'เบอร์มือถือ', 'phone', 'mobile', 'tel'],
  brand: ['ยี่ห้อ', 'แบรนด์', 'brand', 'make'], model: ['รุ่น', 'รุ่นรถ', 'model', 'รถ', 'รถรุ่น'], variant: ['รุ่นย่อย', 'เกรด', 'variant', 'grade', 'trim'],
  color: ['สี', 'สีรถ', 'สีภายนอก', 'สีตัวรถ', 'color', 'colour', 'exterior color'],
  bookDate: ['วันที่จอง', 'วันจอง', 'booking date'], status: ['สถานะ', 'status', 'สถานะใบจอง', 'สถานะการจอง'],
  delDate: ['วันส่งมอบ', 'วันที่ส่งมอบ', 'วันนัดส่งมอบ', 'นัดส่งมอบ', 'วันที่นัดส่งมอบ', 'วันรับรถ', 'วันที่รับรถ', 'นัดรับรถ', 'วันนัดรับรถ', 'กำหนดส่งมอบ', 'delivery date', 'วันที่นัดรับรถ'],
  time: ['เวลา', 'เวลานัด', 'เวลาส่งมอบ', 'เวลารับรถ', 'time'],
  plate: ['ทะเบียน', 'เลขทะเบียน', 'ป้ายขาว', 'ทะเบียนรถ', 'ป้ายทะเบียน', 'หมายเลขทะเบียน', 'plate', 'plate no'], province: ['จังหวัด', 'province'],
  eta: ['วันที่รถเข้า', 'วันรถเข้า', 'eta', 'วันที่ถึง', 'วันถึง', 'กำหนดถึง', 'วันที่มาถึง', 'คาดว่าถึง', 'arrival date', 'วันที่รับเข้า', 'วันรับเข้า', 'วันที่รถถึง'],
  sales: ['เซลส์', 'เซลล์', 'เซล', 'พนักงานขาย', 'ผู้ขาย', 'ที่ปรึกษาการขาย', 'sales', 'sales name', 'sc'], price: ['ราคา', 'ราคารถ', 'ราคาขาย', 'ราคาสุทธิ', 'price'],
}).map(([k, v]) => [k, v.map(norm)]))
// ตารางเรื่องอื่นที่มีรถ+ชื่อเหมือนกัน (คอม ประกัน ซ่อม รถเทิร์น ไฟแนนซ์) → ให้ AI จัดประเภทเอง
const OTHER = /ค่าคอม|คอมมิช|commission|กรมธรรม์|เบี้ย|ซ่อม|เลขไมล์|ระยะไมล์|mileage|เทิร์น|ราคาประเมิน|ยอดจัด|ค่างวด/i

const LABEL = { stock_list: 'รายการรถเข้า', booking_list: 'รายการจองรถ', delivery_plan: 'ตารางนัดส่งมอบ', plate_list: 'รายการป้ายทะเบียน' }

function kindOf(m) {
  const has = k => m[k] >= 0, who = has('custName') || has('bookingNo')
  if (who && (has('bookDate') || (has('bookingNo') && has('status')))) return 'booking_list'
  if (has('plate') && (who || has('vin'))) return 'plate_list'
  if (who && has('delDate')) return 'delivery_plan'
  if (has('vin') && has('model') && !who) return 'stock_list'
  return ''
}

/** ข้อความตาราง → คำตอบรูปแบบเดียวกับ AI { category, cars, table:true } · null = ไม่ใช่/ไม่มั่นใจ */
export function carTableFromText(text, { fileName = '', min = TABLE_MIN, max = TABLE_MAX } = {}) {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/)
  if (lines.length < min) return null
  let head = null, sep = '', kind = '', cars = [], total = 0
  for (const line of lines) {
    if (/^=== ชีต: /.test(line)) { head = null; continue }
    if (!line.trim() || /^\(ต่อ\)$|^… \(/.test(line)) continue
    if (!head) {
      const s = line.includes(' | ') ? ' | ' : line.includes('\t') ? '\t' : ','
      const h = cells(line, s), z = h.map(norm)
      const m = Object.fromEntries(Object.keys(COLS).map(k => [k, z.findIndex(c => c && COLS[k].includes(c))]))
      const k = kindOf(m)
      if (!k) continue
      if (h.some(x => OTHER.test(x)) || (kind && kind !== k)) return null // ชีตคนละเรื่องในไฟล์เดียว
      head = m; sep = s; kind = k
      continue
    }
    const c = cells(line, sep), g = k => head[k] >= 0 ? String(c[head[k]] || '').trim() : ''
    if (['vin', 'custName', 'bookingNo', 'model'].some(k => g(k) && COLS[k].includes(norm(g(k))))) continue // หัวตารางซ้ำ
    if (/^(?:รวม|ยอดรวม|total|หมายเหตุ)/i.test(c.find(Boolean) || '')) continue
    const base = { custName: g('custName'), bookingNo: g('bookingNo'), vin: g('vin'), model: g('model'), color: g('color') }
    let row = null
    if (kind === 'stock_list') row = (g('vin') || g('model')) && { brand: g('brand'), model: g('model'), variant: g('variant'), color: g('color'), vin: g('vin'), eta: g('eta'), arrived: /ถึงแล้ว|เข้าแล้ว|รับแล้ว|พร้อม|arrived|in ?stock/i.test(g('status')) && !/ยัง|ไม่|รอ/.test(g('status')) }
    else if (kind === 'booking_list') row = (base.custName || base.bookingNo) && { ...base, phone: g('phone'), date: g('bookDate'), delivery: g('delDate'), status: g('status'), price: g('price'), sales: g('sales') }
    else if (kind === 'plate_list') row = g('plate') && { ...base, plate: g('plate'), province: g('province') }
    else row = g('delDate') && { ...base, date: g('delDate'), time: g('time'), sales: g('sales') }
    if (!row) continue
    total++
    if (cars.length < max) cars.push(row)
  }
  if (total < min) return null
  const more = total - cars.length, name = String(fileName).replace(/\.\w+$/, '').slice(0, 40)
  return { category: kind, title: `${LABEL[kind]} ${total} คัน${name ? ` (${name})` : ''}`, summary: `อ่านจากตารางตรงๆ ครบทุกแถว ${cars.length} คัน${more > 0 ? ` · เกิน ${max} คัน อีก ${more} คันให้แยกไฟล์แล้วโยนอีกครั้ง` : ''}`, cars, table: true }
}
