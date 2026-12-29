// (v1.0.3319) สร้างรายงานเอง: เลือกเรื่อง → แยกตาม → ตัวเลขที่อยากดู → ช่วงเวลา ได้กราฟกับตารางจากข้อมูลจริง
// เดิมหน้านี้ "กราฟ" เป็นแค่รูปไอคอน และช่องที่ไม่มีข้อมูลขึ้น N/A
import { finName } from './bookingQuestions.js'
import { modelOf } from './carLabel.js'
import { isCancelled, isDelivered } from './bookingStatus.js'
import { isClosedJob, closedDay } from './serviceRev.js'
import { knownGross } from './saleCost.js'
import { jobTotal } from './partsFlow.js'
import { normSource, SOURCE_INFO, reachedOf, liveBookings } from './sourcePerformance.js'
import { carLabel } from './carLabel.js'
import { ymdBangkok } from './format.js'

const TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
export const monthName = ym => { const [y, m] = String(ym).split('-').map(Number); return TH_M[m - 1] ? `${TH_M[m - 1]} ${String(y + 543).slice(2)}` : 'ไม่ระบุ' }
const sum = f => rows => rows.reduce((a, r) => a + (Number(f(r)) || 0), 0)
const count = f => rows => rows.filter(f).length
const pct = (f, g) => rows => { const d = g(rows); return d ? Math.round(f(rows) / d * 1000) / 10 : null }
const text = v => String(v || '').trim() || 'ไม่ระบุ'
const src = v => (SOURCE_INFO[normSource(v)] || ['', text(v)])[1]
const jobMonth = { month: ['เดือน', r => r.at.slice(0, 7) || 'ไม่ระบุ'] }

/** by = { key: [ชื่อ, แถว → กลุ่ม] } · num = { key: [ชื่อ, หน่วย, แถว[] → ตัวเลข] } */
export const SUBJECTS = {
  sold: {
    label: '🚗 ยอดขาย', from: 'รถที่ส่งมอบหรือตัดตัวเลขแล้ว',
    by: { salesName: ['เซลส์', r => text(r.salesName)], car: ['รุ่นรถ', r => text(modelOf(r))], brand: ['ยี่ห้อ', r => text(r.brand)], ...jobMonth, financeCo: ['ไฟแนนซ์', r => text(finName(r.financeCo))], source: ['ที่มาลูกค้า', r => src(r.source)] },
    num: {
      n: ['จำนวน', 'คัน', r => r.length], sale: ['ยอดขาย', '฿', sum(r => r.salePrice)], avg: ['ราคาเฉลี่ย/คัน', '฿', rows => rows.length ? Math.round(sum(r => r.salePrice)(rows) / rows.length) : null],
      fin: ['ยอดจัดไฟแนนซ์', '฿', sum(r => r.financeAmount)], ins: ['ประกัน', '฿', sum(r => r.insurance)], acc: ['ของแต่ง', '฿', sum(r => r.accessory)],
      profit: ['กำไรขั้นต้น (คันที่รู้ต้นทุน)', '฿', rows => knownGross(rows).gross], com: ['ค่าคอม', '฿', sum(r => r.com70 + r.comFinance)],
    },
  },
  booking: {
    label: '📝 ใบจอง', from: 'ใบจองทุกใบ นับตามวันจอง',
    by: { salesName: ['เซลส์', r => text(r.salesName)], car: ['รุ่นรถ', r => text(modelOf(r))], color: ['สี', r => text(r.colorOut || r.color)], ...jobMonth, status: ['สถานะ', r => text(r.status)], financeCo: ['ไฟแนนซ์', r => text(finName(r.financeCo))], source: ['ที่มาลูกค้า', r => src(r.source || r.leadSource || r.channel)] },
    num: {
      n: ['จองทั้งหมด', 'ใบ', r => r.length], got: ['ส่งมอบแล้ว', 'ใบ', count(isDelivered)], gone: ['ถอนจอง', 'ใบ', count(isCancelled)], wait: ['ยังรอ', 'ใบ', count(r => !isCancelled(r) && !isDelivered(r))],
      gonePct: ['อัตราถอนจอง', '%', pct(count(isCancelled), r => r.length)], value: ['มูลค่า (ไม่รวมถอนจอง)', '฿', sum(r => isCancelled(r) ? 0 : r.price)],
    },
  },
  lead: {
    label: '🧲 ลูกค้า', from: 'ลูกค้าที่เข้ามาในช่วงที่เลือก',
    by: { source: ['ที่มา', r => src(r.source)], assignedTo: ['เซลส์ที่ดูแล', r => text(r.assignedTo)], car: ['รุ่นที่สนใจ', r => text(r.interestedModel)], province: ['จังหวัด', r => text(r.province)], ...jobMonth, lost: ['เหตุผลที่ไม่ซื้อ', r => r.isLost ? text(r.lostReason) : 'ยังไม่หลุด'] },
    num: { n: ['ลูกค้า', 'คน', r => r.length], booked: ['จองแล้ว', 'คน', count(r => r._reach.booked)], got: ['รับรถแล้ว', 'คน', count(r => r._reach.delivered)], lost: ['ไม่ซื้อ', 'คน', count(r => r.isLost)], rate: ['อัตราจอง', '%', pct(count(r => r._reach.booked), r => r.length)] },
  },
  service: {
    label: '🔧 งานซ่อม', from: 'ใบงานที่ปิดแล้ว นับตามวันที่เสร็จ',
    by: { techName: ['ช่าง', r => text(r.techName)], car: ['รุ่นรถ', r => text(modelOf(r))], type: ['ประเภทงาน', r => text(r.type)], ...jobMonth },
    num: { n: ['งาน', 'งาน', r => r.length], money: ['รายได้', '฿', sum(jobTotal)], labor: ['ค่าแรง', '฿', sum(r => r.labor)], avg: ['เฉลี่ยต่องาน', '฿', rows => rows.length ? Math.round(sum(jobTotal)(rows) / rows.length) : null] },
  },
}

/** ข้อมูลดิบ → แถวพร้อมวันที่ (at) ของแต่ละเรื่อง */
export function subjectRows(subject, { sold = [], bookings = [], customers = [], jobs = [] } = {}) {
  const live = l => l.filter(r => r && !r.deleted), day = v => ymdBangkok(v) || ''
  if (subject === 'sold') return sold.map(r => ({ ...r, at: r.date || '' }))
  if (subject === 'booking') return live(bookings).map(r => ({ ...r, at: day(r.bookingDate || r.createdAt) }))
  if (subject === 'service') return live(jobs).filter(isClosedJob).map(r => ({ ...r, at: closedDay(r) }))
  const byCust = liveBookings(bookings)
  return live(customers).map(r => ({ ...r, at: day(r.createdAt), _reach: reachedOf(r, byCust.get(r.id) || []) }))
}

/** @returns {{ groups: [{ key, name, rows, vals }], total: { vals }, n }} · เดือนเรียงเก่าไปใหม่ อย่างอื่นเรียงมากไปน้อยตามตัวเลขแรก */
export function makeReport(rows, { subject, by, nums, from = '', to = '' }) {
  const S = SUBJECTS[subject], pick = S.by[by][1], map = new Map()
  const list = rows.filter(r => (!from || r.at >= from) && (!to || (r.at && r.at <= to)))
  for (const r of list) { const k = pick(r); if (!map.has(k)) map.set(k, []); map.get(k).push(r) }
  const vals = l => Object.fromEntries(nums.map(n => [n, S.num[n][2](l)]))
  const groups = [...map].map(([key, l]) => ({ key, name: by === 'month' ? monthName(key) : key, rows: l, vals: vals(l) }))
  groups.sort(by === 'month' ? (a, b) => a.key.localeCompare(b.key) : (a, b) => (b.vals[nums[0]] ?? -Infinity) - (a.vals[nums[0]] ?? -Infinity) || a.name.localeCompare(b.name, 'th'))
  return { groups, total: vals(list), n: list.length }
}

export const showNum = (v, unit) => v === null || v === undefined ? '—' : unit === '฿' ? '฿' + Math.round(v).toLocaleString('en-US') : unit === '%' ? `${v}%` : `${v.toLocaleString('en-US')} ${unit}`

export const READY = [
  { name: 'ผลงานเซลส์', subject: 'sold', by: 'salesName', nums: ['n', 'sale', 'fin'] }, { name: 'รุ่นไหนขายดี', subject: 'sold', by: 'car', nums: ['n', 'sale', 'avg'] },
  { name: 'ยอดจองรายเดือน', subject: 'booking', by: 'month', nums: ['n', 'got', 'gone'], span: 'year' }, { name: 'ใครถอนจองบ่อย', subject: 'booking', by: 'salesName', nums: ['gone', 'n', 'gonePct'] },
  { name: 'ลูกค้ามาจากไหน', subject: 'lead', by: 'source', nums: ['n', 'booked', 'rate'] }, { name: 'ไม่ซื้อเพราะอะไร', subject: 'lead', by: 'lost', nums: ['n'] },
  { name: 'ไฟแนนซ์ไหนใช้มาก', subject: 'sold', by: 'financeCo', nums: ['n', 'fin'] }, { name: 'ผลงานช่าง', subject: 'service', by: 'techName', nums: ['n', 'money', 'labor'] },
]
/** รายงานที่บันทึกไว้ก่อนรุ่นนี้เก็บเป็นชื่อช่อง ไม่มี subject = เปิดด้วยรายงานใหม่ไม่ได้ */
export const isUsable = r => !!r && !r.deleted && !!SUBJECTS[r.subject]?.by[r.by] && (r.nums || []).length > 0 && r.nums.every(n => SUBJECTS[r.subject].num[n])

export const SPANS = { month: 'เดือนนี้', last: 'เดือนก่อน', q: '3 เดือน', year: 'ปีนี้', all: 'ทั้งหมด' }
export function spanRange(span, today) {
  const [y, m] = today.split('-').map(Number), first = n => new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10)
  if (span === 'last') return { from: first(-1), to: new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10) }
  return span === 'all' ? {} : { from: span === 'q' ? first(-2) : span === 'year' ? `${y}-01-01` : first(0), to: today }
}
