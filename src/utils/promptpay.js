// (v1.0.3285) QR พร้อมเพย์จริงตามมาตรฐาน EMVCo ใส่ยอดให้แล้ว — เดิมหน้ารับชำระโชว์กล่องสี่เหลี่ยมเปล่าแทน QR
const tlv = (id, v) => id + String(v.length).padStart(2, '0') + v
export function crc16(s) {
  let c = 0xFFFF
  for (const ch of s) { c ^= ch.charCodeAt(0) << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF }
  return c.toString(16).toUpperCase().padStart(4, '0')
}
/** เบอร์มือถือ 10 หลัก · เลขบัตร/เลขผู้เสียภาษี 13 หลัก · e-Wallet 15 หลัก — อย่างอื่นคืน '' */
export function promptpayTarget(id) {
  const n = String(id || '').replace(/\D/g, '')
  if (/^0[689]\d{8}$/.test(n)) return tlv('01', '0066' + n.slice(1))
  if (n.length === 13) return tlv('02', n)
  return n.length === 15 ? tlv('03', n) : ''
}
export function promptpayPayload(id, amount) {
  const t = promptpayTarget(id), amt = Number(amount) > 0 ? tlv('54', Number(amount).toFixed(2)) : ''
  if (!t) return ''
  const body = tlv('00', '01') + tlv('01', amt ? '12' : '11') + tlv('29', tlv('00', 'A000000677010111') + t) + tlv('53', '764') + amt + tlv('58', 'TH') + '6304'
  return body + crc16(body)
}
