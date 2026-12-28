// ลูกค้าแยกจังหวัดจากใบจอง — นับ "คน" ไม่ใช่จำนวนใบ (คนเดียวจองสองคัน = ลูกค้า 1 ราย)
// ใช้ร่วมกันทั้งหน้าแผนที่ลูกค้าและหน้าแบ่งกลุ่มลูกค้า ตัวเลขจึงตรงกันเสมอ
import { toDate } from './format.js'

const digits = v => String(v || '').replace(/\D/g, '')
export const buyerKey = b => {
  const phone = digits(b.phone || b.custPhone || b.customerPhone)
  if (phone.length >= 9) return 'p' + phone.slice(-9)
  const name = String(b.custName || b.customerName || '').replace(/\s+/g, ' ').trim()
  return name ? 'n' + name : 'b' + (b.id || '')
}

const NO_PROVINCE = 'ไม่ระบุจังหวัด'
const mdOf = d => (d.getMonth() + 1) * 100 + d.getDate()

export function provinceRows(bookings, now = new Date()) {
  const year = now.getFullYear()
  const today = mdOf(now)
  const by = {}
  for (const b of bookings || []) {
    if (b.deleted || b.status === 'ถอนจอง') continue
    const name = String(b.province || '').trim() || NO_PROVINCE
    const g = by[name] ||= { name, people: new Set(), bookings: 0, revenue: 0, thisYear: 0, lastYear: 0 }
    g.people.add(buyerKey(b))
    g.bookings++
    g.revenue += Number(b.price) || 0
    const d = toDate(b.bookingDate) || toDate(b.createdAt)
    const y = d?.getFullYear()
    if (y === year) g.thisYear++
    else if (y === year - 1 && mdOf(d) <= today) g.lastYear++ // เทียบช่วงเดียวกันของปีก่อน
  }
  return Object.values(by).map(({ people, thisYear, lastYear, ...g }) => ({
    ...g,
    customers: people.size,
    growth: lastYear > 0 ? Math.round((thisYear - lastYear) / lastYear * 100) : null,
  })).sort((a, b) => b.customers - a.customers || b.bookings - a.bookings)
}

// จำนวนคนทั้งร้าน (คนเดียวที่จองจากสองจังหวัดนับครั้งเดียว)
export const buyerCount = bookings =>
  new Set((bookings || []).filter(b => !b.deleted && b.status !== 'ถอนจอง').map(buyerKey)).size
