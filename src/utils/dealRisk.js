// (v1.0.3253) "ดีลไหนเสี่ยงหลุด" — รวมใบจองที่ยังไม่จบ + ลูกค้าที่กำลังคุย แล้วบอกเหตุผลกับสิ่งที่ควรทำของแต่ละราย
// ใช้แต่สัญญาณที่มีในข้อมูลจริง ไม่เดาเปอร์เซ็นต์: ไฟแนนซ์ไม่ผ่าน · เลยวันนัดส่งมอบ · ค้างนานถึงช่วงที่ร้านเคยถอนสูง (cancelRisk)
// · HOT เงียบ ≥ 7 วัน / WARM เงียบ ≥ 14 วัน · ฟังก์ชันล้วน ใช้ทั้งแอปและ LINE
import { isOpenBooking } from './bookingStatus.js'
import { cancelRisk } from './cancelRisk.js'
import { carOf } from './carLabel.js'
import { bangkokDate } from './myDay.js'

const day = v => { const s = String(v || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '' }
const gap = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5)
const SILENT = { hot: 7, warm: 14 }

/** bookings = ใบจองทั้งร้าน (ใช้คิดสถิติถอน) · mineB / mineC = สิทธิ์เห็นรายชื่อ */
export function dealRisks({ bookings = [], customers = [], today, mineB = () => true, mineC = () => true }) {
  const old = cancelRisk(bookings, today)
  const oldIds = new Map((old?.risky || []).map(x => [x.b, x.age]))
  const out = []
  for (const b of bookings) {
    if (!b || b.deleted || !isOpenBooking(b) || !mineB(b)) continue
    const why = []; let score = 0, todo = ''
    if (b.finStatus === 'ไม่ผ่าน') { score += 5; why.push('ไฟแนนซ์ไม่ผ่าน'); todo = 'ยื่นธนาคารอื่น หรือเพิ่มดาวน์' }
    const due = day(b.deliveryDate)
    if (due && due < today) { score += 3; why.push(`เลยวันนัดส่งมอบ ${gap(due, today)} วัน`); todo ||= 'โทรแจ้งกำหนดรถใหม่วันนี้' }
    if (oldIds.has(b)) { score += 2; why.push(`จองมา ${oldIds.get(b)} วัน (ที่ค้างเกิน ${old.threshold.age} วัน ร้านเราเคยถอน ${Math.round(old.threshold.rate * 100)}%)`); todo ||= 'โทรเช็กว่ายังรออยู่ไหม' }
    if (score) out.push({ type: 'booking', row: b, name: String(b.custName || '').trim() || 'ลูกค้า', car: carOf(b) || b.model || '', seller: String(b.salesName || '').trim(), why, todo, score, wait: day(b.bookingDate) ? gap(day(b.bookingDate), today) : 0 })
  }
  for (const c of customers) {
    if (!c || c.deleted || c.isLost || c.bookingId || !['lead', 'pp', undefined, ''].includes(c.stage) || !SILENT[c.temperature] || !mineC(c)) continue
    const last = [c.lastContactAt, c.createdAt].map(bangkokDate).filter(Boolean).sort().pop()
    const quiet = last ? gap(last, today) : null
    if (quiet == null || quiet < SILENT[c.temperature]) continue
    out.push({ type: 'lead', row: c, name: [c.firstName, c.lastName].filter(Boolean).join(' ') || c.nickname || 'ลูกค้า', car: c.interestedModel || '', seller: String(c.assignedTo || '').trim(),
      why: [`${c.temperature.toUpperCase()} แต่เงียบมา ${quiet} วัน`], todo: 'โทรวันนี้ แล้วลงนัดครั้งถัดไป', score: c.temperature === 'hot' ? 4 : 1, wait: quiet })
  }
  return out.sort((a, b) => b.score - a.score || b.wait - a.wait)
}

export function dealRiskAnswer(input, { max = 8 } = {}) {
  const list = dealRisks(input)
  if (!list.length) return { n: 0, text: '👍 ยังไม่เห็นดีลที่มีสัญญาณเสี่ยงหลุด (ดูจากไฟแนนซ์ไม่ผ่าน เลยวันนัดส่งมอบ ใบจองค้างนาน และลูกค้า HOT/WARM ที่เงียบ)' }
  const nb = list.filter(x => x.type === 'booking').length
  return { n: list.length, text: [`⚠️ ดีลเสี่ยงหลุด ${list.length} ราย — ใบจอง ${nb} · กำลังคุย ${list.length - nb}`,
    ...list.slice(0, max).map((x, i) => `${i + 1}. ${x.type === 'booking' ? '📝' : '💬'} ${x.name}${x.car ? ' · ' + x.car : ''}${x.seller ? ' · 👤 ' + x.seller : ''}\n   ${x.why.join(' · ')}\n   👉 ${x.todo}`),
    ...(list.length > max ? [`…และอีก ${list.length - max} ราย`] : [])].join('\n') }
}
