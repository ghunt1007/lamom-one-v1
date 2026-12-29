// (v1.0.3380) ดีลที่เสีย ชุดเดียวใช้ทั้งหน้าวิเคราะห์ดีลที่หลุดและห้องบัญชาการขาย: ใบจองที่ถอน + ลีดที่ปิดว่าเสีย + ใบเสนอที่ลูกค้าไม่เอา · ฟังก์ชันล้วน
import { bookingPhone } from './bookingFields.js'
import { carOf } from './carLabel.js'
import { classifyLostReason } from './lostReason.js'
import { toDateStr } from './format.js'

/** sees(ชื่อเซลส์, แถว) = คนดูมีสิทธิ์เห็นไหม */
export function lostDealsOf({ bookings = [], leads = [], quotes = [], sees = () => true } = {}) {
  const fromBookings = bookings
    .filter(b => !b.deleted && b.status === 'ถอนจอง' && sees(b.salesName, b))
    .map(b => ({
      id: b.bookingNo || b.id,
      custName: b.custName || '',
      phone: bookingPhone(b),
      interestedIn: carOf(b),
      budget: b.price || 0,
      // เหตุผลเป็นข้อความที่พิมพ์เอง → จัดกลุ่ม ส่วนข้อความเต็มไปอยู่ในหมายเหตุ
      lostReason: classifyLostReason(b.cancelReason),
      lostTo: b.cancelLostTo || null,
      lostDate: b.cancelDate || b.bookingDate || toDateStr(b.updatedAt || b.createdAt),
      salesperson: b.salesName || '',
      stage: 'booking',
      note: b.cancelReason || b.cancelNote || b.notes || '',
      _source: 'booking',
    }))

  const fromLeads = leads
    .filter(l => !l.deleted && l.isLost === true && sees(l.assignedTo, l))
    .map(l => ({
      id: l.id,
      custName: [l.firstName, l.lastName].filter(Boolean).join(' ') || l.custName || l.name || '',
      phone: l.phone || '',
      interestedIn: l.interestedModel || carOf(l) || l.interest || '',
      budget: l.budget || 0,
      lostReason: classifyLostReason(l.lostReason),
      lostTo: l.lostTo || null,
      lostDate: toDateStr(l.lostAt || l.updatedAt || l.createdAt),
      salesperson: l.assignedTo || l.salesName || '',
      stage: l.stage || 'lead',
      note: l.lostReason || l.notes || '',
      _source: 'lead',
    }))

  // (v1.0.1899) ใบเสนอราคาที่ลูกค้าไม่เอา (ปุ่ม ✗ / LINE "ใบเสนอ <ชื่อ> ไม่เอา") — ข้ามลูกค้าที่นับเป็นเสียดีลแล้ว
  const lostIds = new Set(fromLeads.map(d => d.id))
  // (v1.0.1984) ใบเสนอที่ผูกด้วยเบอร์ (ไม่มี customerId) ของลูกค้าที่เสียดีลแล้ว ก็ไม่นับซ้ำ (เสียดีลตอนนี้ปิดใบเสนอให้อัตโนมัติ)
  const ph9 = x => { const d = String(x || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
  const lostPhones = new Set(fromLeads.map(d => ph9(d.phone)).filter(Boolean))
  const fromQuotes = (quotes || [])
    .filter(q => q && !q.deleted && q.status === 'rejected' && !(q.customerId && lostIds.has(q.customerId)) && !(ph9(q.phone) && lostPhones.has(ph9(q.phone))) && sees(q.salesperson, q))
    .map(q => ({
      id: q.id,
      custName: q.customerName || '',
      phone: q.phone || '',
      interestedIn: q.vehicleLabel || q.model || '',
      budget: q.finalPrice || 0,
      lostReason: classifyLostReason(q.rejectReason),
      lostTo: null,
      lostDate: String(q.rejectedAt || q.sentDate || q.createdDate || '').slice(0, 10),
      salesperson: q.salesperson || '',
      stage: 'quote',
      note: ['ใบเสนอราคา: ' + (q.rejectReason || ''), q.rejectNote].filter(Boolean).join(' · '),
      _source: 'quote',
    }))

  return [...fromBookings, ...fromLeads, ...fromQuotes]
}
export const lostWithin = (list, days, now = Date.now()) => list.filter(d => new Date(d.lostDate).getTime() >= now - days * 864e5)
