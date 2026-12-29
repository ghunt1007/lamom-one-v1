// (v1.0.3351) บัญชีรับเงินคืนของลูกค้า: เก็บคู่กับเรื่องคืนเงิน และเตือนก่อนโอนเมื่อชื่อไม่ตรงหรือเลขบัญชีซ้ำกับลูกค้าคนอื่น · ไฟล์ล้วน
import { personKey } from './personKey.js'

export const BANKS = ['พร้อมเพย์', 'กสิกรไทย', 'ไทยพาณิชย์', 'กรุงเทพ', 'กรุงไทย', 'กรุงศรีอยุธยา', 'ทหารไทยธนชาต (ttb)', 'ออมสิน', 'ธ.ก.ส.', 'อาคารสงเคราะห์', 'ยูโอบี', 'ซีไอเอ็มบี', 'เกียรตินาคินภัทร', 'ทิสโก้', 'แลนด์ แอนด์ เฮ้าส์']
const digits = v => String(v || '').replace(/\D/g, '')
const who = r => r?.custName || r?.customer || ''
export const PAY_FIELDS = [
  { key: 'refundBank', label: 'ธนาคาร', required: true, suggest: BANKS },
  { key: 'refundAccNo', label: 'เลขบัญชีหรือพร้อมเพย์', required: true },
  { key: 'refundAccName', label: 'ชื่อบัญชี', required: true },
]
/** ข้อความแรกที่ต้องแก้ · ไม่กรอกเลย = ไม่ว่าอะไร (ค่อยใส่ทีหลังได้) */
export function payBad(p) {
  const n = digits(p.refundAccNo)
  if (!p.refundBank && !n && !p.refundAccNo) return ''
  if (!p.refundBank) return 'เลือกธนาคาร'
  if (n.length < 10 || n.length > 15) return 'เลขบัญชีต้องมี 10 ถึง 15 หลัก'
  return p.refundAccName ? '' : 'ใส่ชื่อบัญชี'
}
export const hasPay = r => !!digits(r?.refundAccNo)
export const payLine = r => hasPay(r) ? `${r.refundBank || ''} ${r.refundAccNo} ${r.refundAccName || ''}`.replace(/\s+/g, ' ').trim() : ''
/** เรื่องที่ควรดูก่อนโอน · all = เรื่องคืนเงินทั้งหมด (ใบจองที่ถอน + คำขอ) */
export function payWarnings(r, all = []) {
  if (!hasPay(r)) return ['ยังไม่ได้ใส่บัญชีรับเงินคืน']
  const out = [], me = personKey(who(r)), acc = personKey(r.refundAccName)
  if (me && acc && !acc.includes(me) && !me.includes(acc)) out.push('ชื่อบัญชีไม่ตรงกับชื่อลูกค้า')
  const same = all.find(o => o && o.id !== r.id && digits(o.refundAccNo) === digits(r.refundAccNo) && personKey(who(o)) !== me)
  if (same) out.push(`เลขบัญชีนี้เคยใช้คืนเงินให้ ${who(same)}`)
  return out
}
