// (v1.0.3354) ลาแล้วใครรับลูกค้า: นัดที่ตกในวันลาของคนนั้น และฝากให้คนอื่นดูแทนเฉพาะช่วงลา
// ลูกค้ายังเป็นของคนเดิม ย้ายเฉพาะนัด (coverFor จำชื่อเจ้าของเดิมไว้ เอาคืนได้) · ไฟล์ล้วน
import { sameStaff } from './exitClear.js'
import { isOpenBooking } from './bookingStatus.js'

const d10 = v => String(v || '').slice(0, 10)
export const WORK_COLS = {
  followups: { who: 'salesperson', date: 'dueDate', open: ['pending'], label: '📞 นัดโทร' },
  appointments: { who: 'salesperson', date: 'date', open: ['scheduled', 'confirmed', ''], label: '🏢 นัดโชว์รูม' },
  test_drives: { who: 'staff', date: 'date', open: ['scheduled', 'confirmed', ''], label: '🚗 ทดลองขับ' },
  bookings: { who: 'salesName', date: 'deliveryDate', label: '🎁 ส่งมอบรถ', fixed: true },
}

/** → [{ col, id, field, date, time, cust, label, fixed, by }] · by = คนที่รับฝากไว้แล้ว ('' = ยังไม่ฝาก)
 *  fixed = ส่งมอบรถ บอกให้รู้ แต่ไม่ย้ายชื่อ เพราะชื่อในใบจองใช้คิดค่าคอม */
export function leaveWork(l, data = {}, { nickname = '', others = [], today = '' } = {}) {
  const from = d10(l?.from) < today ? today : d10(l?.from), to = d10(l?.to) || d10(l?.from)
  if (!l?.staff || !from || to < from) return []
  const me = v => sameStaff(v, { name: l.staff, nickname, others }), out = []
  for (const [col, c] of Object.entries(WORK_COLS)) for (const r of data[col] || []) {
    const date = d10(r?.[c.date])
    if (!r || r.deleted || !date || date < from || date > to) continue
    if (c.fixed ? !(isOpenBooking(r) || r.status === 'ตัดตัวเลขรอส่งมอบ') : !c.open.includes(r.status || '')) continue
    const covered = !c.fixed && r.coverFor && me(r.coverFor) && !me(r[c.who])
    if (!covered && !me(r[c.who])) continue
    out.push({ col, id: r.id, field: c.who, date, time: r.time || r.deliveryTime || '', cust: r.customerName || r.custName || 'ลูกค้า', label: c.label, fixed: !!c.fixed, by: covered ? r[c.who] : '', own: covered ? r.coverFor : r[c.who] })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || String(a.time).localeCompare(String(b.time)))
}
/** ฝาก/เอาคืน → [col, id, patch] */
export const coverPatch = (w, to) => [w.col, w.id, { [w.field]: to, coverFor: w.own }]
export const uncoverPatch = w => [w.col, w.id, { [w.field]: w.own, coverFor: '' }]
