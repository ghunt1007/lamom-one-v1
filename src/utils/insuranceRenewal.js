import { greetFirst } from '../../workers/greetName.js'
// (v1.0.1380) ต่ออายุประกัน — สถานะคำนวณจากวันหมดอายุจริง (เดิมใช้ค่าที่บันทึกไว้ตอนเพิ่ม = "ต่อแล้ว" ตลอดไป
// กรมธรรม์ใกล้หมด/หมดแล้วจึงไม่เคยขึ้นเตือน) · ยกเลิก = ยกเลิกเสมอ
export const RENEW_WARN_DAYS = 60

export function daysToExpiry(expiryDate, today) {
  const e = String(expiryDate || '').slice(0, 10), t = String(today || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e) || !/^\d{4}-\d{2}-\d{2}$/.test(t)) return null
  return Math.round((Date.parse(e + 'T00:00:00Z') - Date.parse(t + 'T00:00:00Z')) / 86400000)
}

export function renewalStatus(p, today) {
  if (p?.status === 'cancelled') return 'cancelled'
  const d = daysToExpiry(p?.expiryDate, today)
  if (d == null) return p?.status || 'renewed'
  if (d < 0) return 'expired'
  if (d <= RENEW_WARN_DAYS) return 'upcoming'
  return 'renewed'
}

const TYPE_TH = { class1: 'ชั้น 1', class2: 'ชั้น 2', class2plus: 'ชั้น 2+', class3: 'ชั้น 3', class3plus: 'ชั้น 3+', compulsory: 'พ.ร.บ.' }
const dmyTh = d => `${d.slice(8, 10)}/${d.slice(5, 7)}/${Number(d.slice(0, 4)) + 543}`
const firstName = greetFirst

// ข้อความแจ้งลูกค้าว่าประกันใกล้หมด/หมดแล้ว — พนักงานกดส่งเอง
export function renewalNoticeText(p, today) {
  const n = firstName(p?.customerName)
  const d = daysToExpiry(p?.expiryDate, today)
  const car = [p?.vehicleModel, p?.vehiclePlate].map(x => String(x || '').trim()).filter(Boolean).join(' ')
  const kind = TYPE_TH[p?.type] ? `ประกัน${TYPE_TH[p.type]}` : 'ประกันรถ'
  const when = d == null ? '' : d < 0 ? `หมดอายุแล้วเมื่อ ${dmyTh(String(p.expiryDate).slice(0, 10))}` : `จะหมดอายุวันที่ ${dmyTh(String(p.expiryDate).slice(0, 10))}${d <= 30 ? ` (อีก ${d} วัน)` : ''}`
  return `${n ? `สวัสดีครับคุณ${n}` : 'สวัสดีครับ'} ${kind}${car ? ` ของรถ ${car}` : ''} ${when} ครับ\nถ้าต้องการให้เราเช็กเบี้ยและต่อประกันให้ ตอบกลับข้อความนี้ได้เลยครับ 🛡`
}

// (v1.0.2966) โยนกรมธรรม์ที่ใกล้หมด/เพิ่งหมด (±60 วัน) → ได้ข้อความชวนต่อทันที
export function renewalCopy(p, today) {
  const d = daysToExpiry(p?.expiryDate, today)
  return d != null && d <= RENEW_WARN_DAYS && d >= -60 && p?.status !== 'cancelled' ? renewalNoticeText(p, today) : ''
}

// (v1.0.2232) คิวโทรตามต่อประกัน — ใกล้หมด (ภายใน 60 วัน) หรือหมดไม่เกิน 60 วัน, มีเบอร์ · หมดแล้วก่อน (ใกล้วันหมดสุดก่อน) แล้วใกล้หมดตามวัน
export function insCallQueue(policies, today, { lateMax = 60 } = {}) {
  return (policies || [])
    .filter(p => p && !p.deleted && p.status !== 'cancelled' && String(p.phone || '').replace(/\D/g, '').length >= 9)
    .map(p => ({ p, d: daysToExpiry(p.expiryDate, today) }))
    .filter(x => x.d != null && x.d <= RENEW_WARN_DAYS && x.d >= -lateMax)
    .sort((a, b) => (a.d < 0 ? 0 : 1) - (b.d < 0 ? 0 : 1) || (a.d < 0 ? b.d - a.d : a.d - b.d))
    .map(({ p, d }) => ({
      c: { _pseudo: true, _noLog: true, id: p.id, customerId: '', name: p.customerName || 'ลูกค้า', phone: p.phone, interestedModel: [p.vehicleModel, p.vehiclePlate].filter(Boolean).join(' · '), notes: [p.insurer, Number(p.premium) ? 'เบี้ยเดิม ' + Number(p.premium).toLocaleString('th-TH') + ' บาท' : '', p.insCallNote || ''].filter(Boolean).join(' · ') },
      why: d < 0 ? `❗ ประกันหมดแล้ว ${-d} วัน` : d === 0 ? '🔔 ประกันหมดวันนี้' : `⏳ อีก ${d} วันประกันหมด`,
    }))
}

// (v1.0.2237) บรรทัดรายงาน 09:00 — ประกันหมดแล้ว/ใกล้หมด (ภายใน 30 วัน) ที่ยังไม่ต่อ + ลิงก์คิวโทร · ไม่มี = ''
export function insMorningLine(policies, today, { ahead = 30, lateMax = 60, appUrl = '' } = {}) {
  const ds = (policies || []).filter(p => p && !p.deleted && p.status !== 'cancelled').map(p => daysToExpiry(p.expiryDate, today))
    .filter(d => d != null && d <= ahead && d >= -lateMax)
  if (!ds.length) return ''
  const late = ds.filter(d => d < 0).length
  return `🛡 ประกันใกล้หมด/หมดยังไม่ต่อ ${ds.length} ราย${late ? ` (หมดแล้ว ${late})` : ''} — โทรชวนต่อประกัน`
    + (appUrl ? `\n📞 โทรตามทีละคน: ${String(appUrl).replace(/\/+$/, '')}/insurance/renewal?callq=1` : '')
}
