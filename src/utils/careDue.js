// (v1.0.2234) หน้าลูกค้า: เช็คระยะครั้งถัดไป + ประกันหมดเมื่อไหร่ (จับคู่ด้วยเบอร์ — สองคอลเลกชันนี้ไม่มี customerId)
// pure · fmt = ฟังก์ชันแสดงวันที่ (formatDate ของแอป)
import { daysToExpiry, RENEW_WARN_DAYS } from './insuranceRenewal.js'

export const normPhone = p => { const d = String(p || '').replace(/\D/g, ''); return d.startsWith('66') && d.length === 11 ? '0' + d.slice(2) : d }
const rel = d => d < 0 ? `เกินมา ${-d} วัน` : d === 0 ? 'วันนี้' : `อีก ${d} วัน`

export function careDueItems({ reminders = [], policies = [] } = {}, phone, today, fmt = s => s) {
  const me = normPhone(phone)
  if (me.length < 9) return []
  const out = []
  const rs = (reminders || []).filter(r => r && !r.deleted && normPhone(r.phone) === me)
  const booked = rs.filter(r => r.booked && String(r.bookedDate || '') >= String(today)).sort((a, b) => String(a.bookedDate).localeCompare(String(b.bookedDate)))[0]
  const due = rs.filter(r => !r.booked && /^\d{4}-\d{2}-\d{2}/.test(String(r.dueDate || ''))).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))[0]
  if (booked) out.push({ key: 'svc', warn: false, text: `📅 นัดเข้าศูนย์ ${fmt(booked.bookedDate)}${booked.bookedTime ? ' ' + booked.bookedTime : ''}${booked.plate ? ' · ' + booked.plate : ''}` })
  else if (due) {
    const d = daysToExpiry(due.dueDate, today)
    out.push({ key: 'svc', warn: d != null && d <= 7, text: `🔧 เช็คระยะครบ ${fmt(due.dueDate)} (${rel(d)})${due.detail ? ' · ' + due.detail : ''}${due.contacted ? ' · ติดต่อแล้ว' : ''}` })
  }
  const ps = (policies || []).filter(p => p && !p.deleted && p.status !== 'cancelled' && normPhone(p.phone) === me && daysToExpiry(p.expiryDate, today) != null)
    .sort((a, b) => String(a.expiryDate).localeCompare(String(b.expiryDate)))
  const pol = ps.find(p => daysToExpiry(p.expiryDate, today) >= -60) || null
  if (pol) {
    const d = daysToExpiry(pol.expiryDate, today)
    out.push({ key: 'ins', warn: d <= RENEW_WARN_DAYS, text: `🛡 ประกัน${pol.insurer ? ' ' + pol.insurer : ''} ${d < 0 ? 'หมดแล้ว' : 'หมด'} ${fmt(pol.expiryDate)} (${rel(d)})${Number(pol.premium) ? ' · เบี้ย ' + Number(pol.premium).toLocaleString('th-TH') : ''}` })
  }
  return out
}
