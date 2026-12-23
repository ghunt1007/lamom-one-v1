// (v1.0.2936) "ขอรีวิวจากมานะ" / "มานะรับรถแล้ว ขอรีวิว" → ข้อความขอรีวิวพร้อมลิงก์ของร้าน ก๊อปส่งได้เลย · ฟังก์ชันล้วน ใช้ทั้ง LINE + LAMI
import { pickOneCustomer, bookingsOfCustomer, custFull } from './custWork.js'
import { isDelivered } from './bookingStatus.js'
import { openComplaintLine } from './docComplaint.js'

const NOT = /ลูกค้า|ใคร|เดือน|วันนี้|ทุก|google|กูเกิล|ร้าน|รถ|คัน|หน่อย|เพิ่ม/i
/** → ชื่อ | '' */
export function reviewAskName(t = '') {
  const s = String(t).trim().replace(/\s+/g, ' ').replace(/\s*(?:ครับ|ค่ะ|คะ|หน่อย|ให้หน่อย)+$/, '')
  const m = s.match(/^(?:ขอ|ส่ง|ทำ|ร่าง)?\s*(?:ข้อความ|ลิงก์|ลิงค์)?\s*(?:ขอ)?\s*รีวิว\s*(?:จาก|ให้|ของ|กับ)*\s*(?:คุณ\s*)?([ก-๙]{2,20}(?: [ก-๙]{2,20})?)$/) || s.match(/^(?:คุณ\s*)?([ก-๙]{2,20}?)\s*(?:รับรถ(?:ไป)?(?:แล้ว)?)?\s*(?:จะ)?ขอ\s*รีวิว(?:หน่อย|ได้ไหม|ยังไง)?$/)
  return m && /ขอ|ส่ง|ร่าง|ข้อความ|ลิงก์|ลิงค์/.test(s) && !NOT.test(m[1]) ? m[1] : ''
}

export function reviewAskAnswer({ cust = '' } = {}, d = {}) {
  const p = pickOneCustomer(d.customers, cust)
  if (!p.c) return { n: 0, text: p.text }
  const c = p.c, bks = bookingsOfCustomer(c, d.bookings), got = bks.find(isDelivered)
  if (!got && c.stage !== 'delivered') return { n: 0, text: `ℹ️ ${custFull(c)} ยังไม่รับรถ — ขอรีวิวหลังส่งมอบจะได้ผลดีกว่า` }
  const url = (d.company_profile || []).filter(x => x && !x.deleted).map(x => String(x.reviewUrl || '').trim()).find(u => /^https:\/\/\S+$/.test(u)) || ''
  const angry = openComplaintLine(d.complaints || [], c)
  const first = String(c.firstName || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim() || 'ลูกค้า'
  return { n: 1, text: [angry && `${angry.replace(/ — .*$/, '')} — แก้เรื่องนี้ให้จบก่อนค่อยขอรีวิว\n`, '💬 ก๊อปส่งลูกค้าได้เลย', '',
    `สวัสดีครับคุณ${first} ขอบคุณที่ไว้วางใจรับรถ${got?.model ? ` ${got.model}` : ''} กับเรานะครับ 🙏`, 'รถใช้งานเป็นยังไงบ้างครับ มีอะไรให้ช่วยดูแลบอกได้เลย',
    url ? `ถ้าประทับใจ รบกวนรีวิวให้ทีมงานสั้นๆ ที่ลิงก์นี้นะครับ ใช้เวลาไม่ถึง 1 นาที\n⭐ ${url}` : 'ถ้าประทับใจ รบกวนรีวิวให้ทีมงานสั้นๆ ใน Google หรือเพจของเรานะครับ', '',
    url ? '' : 'ℹ️ ยังไม่มีลิงก์รีวิวของร้าน — เจ้าของใส่ได้ที่หน้าข้อมูลบริษัท แล้วข้อความนี้จะมีลิงก์ให้เอง'].filter((x, i, a) => x || (i && a[i - 1])).join('\n').trim() }
}
