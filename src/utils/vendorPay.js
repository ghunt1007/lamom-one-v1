// (v1.0.3372) บัญชีรับเงินของผู้ขาย และเรื่องที่ต้องดูก่อนโอน
// กลโกงที่พบบ่อยที่สุดของฝ่ายจ่ายเงิน: ส่งข้อความมาแจ้งเปลี่ยนเลขบัญชีก่อนวันจ่าย หรือพนักงานใส่บัญชีตัวเองเป็นบัญชีผู้ขาย · ไฟล์ล้วน
import { vendorKey } from './vendorBook.js'
import { dmy } from './format.js'

const digits = v => String(v || '').replace(/\D/g, '')
export const last4 = v => digits(v).slice(-4)
export const hasAcc = v => !!digits(v?.payAccNo)
export const accLine = v => hasAcc(v) ? [v.payBank, v.payAccNo, v.payAccName].filter(Boolean).join(' ') : ''

/** ข้อความแรกที่ต้องแก้ · ไม่กรอกเลย = ไม่ว่าอะไร */
export function accBad(p) {
  const k = digits(p.payAccNo)
  if (!p.payAccNo && !p.payBank && !p.payAccName) return ''
  if (!p.payBank) return 'เลือกธนาคารของผู้ขาย'
  if (k.length < 10 || k.length > 15) return 'เลขบัญชีผู้ขายต้องมี 10 ถึง 15 หลัก'
  return p.payAccName ? '' : 'ใส่ชื่อบัญชีของผู้ขาย'
}

/** บันทึกประวัติเมื่อเลขบัญชีเปลี่ยน (เก็บแค่ 4 ตัวท้าย) */
export const accLog = (old, next, by, at) => digits(old?.payAccNo) === digits(next.payAccNo) ? old?.payLog || [] : [...(old?.payLog || []), { at, by, from: last4(old?.payAccNo), to: last4(next.payAccNo) }].slice(-10)

/** v = ผู้ขาย (จาก vendorRows) · vendors = ทุกราย · staff = [{ name, bankAccount }] (null = อ่านไม่ได้)
 *  → { stop: [ต้องโทรยืนยันก่อน], note: [ควรดู] } */
export function accWarnings(v, { vendors = [], staff = null } = {}) {
  const stop = [], note = []
  if (!hasAcc(v)) return { stop, note: ['ยังไม่ได้ใส่บัญชีรับเงินของผู้ขายรายนี้ในหน้าผู้ขาย'] }
  const now = digits(v.payAccNo), paid = (v.orders || []).filter(o => o.paidDate && o.paidAcc).sort((a, b) => String(b.paidDate).localeCompare(String(a.paidDate)))[0]
  const log = [...(v.payLog || [])].reverse().find(l => l.from && l.to === now.slice(-4)), used = (v.orders || []).some(o => o.paidAcc === now.slice(-4))
  if (paid && paid.paidAcc !== now.slice(-4)) stop.push(`เลขบัญชีไม่ตรงกับครั้งก่อน ครั้งก่อนจ่ายเข้าบัญชีลงท้าย ${paid.paidAcc} เมื่อ ${dmy(paid.paidDate)}${log ? ` เปลี่ยนโดย ${log.by} ${dmy(String(log.at).slice(0, 10))}` : ''}`)
  else if (log && !used) stop.push(`เลขบัญชีเปลี่ยนจากลงท้าย ${log.from} โดย ${log.by} ${dmy(String(log.at).slice(0, 10))} และยังไม่เคยจ่ายเข้าบัญชีนี้`)
  const who = (staff || []).find(s => digits(s.bankAccount).length >= 8 && digits(s.bankAccount) === now)
  if (who) stop.push(`เป็นเลขบัญชีเดียวกับพนักงาน ${who.name}`)
  const twin = vendors.find(x => x.key !== v.key && digits(x.payAccNo) === now)
  if (twin) stop.push(`เป็นเลขบัญชีเดียวกับผู้ขาย ${twin.name}`)
  const a = vendorKey(v.payAccName), b = [v.name, ...(v.aka || [])].map(vendorKey).filter(Boolean)
  if (a && !b.some(k => a.includes(k) || k.includes(a))) note.push('ชื่อบัญชีไม่ตรงกับชื่อผู้ขาย')
  return { stop, note }
}
