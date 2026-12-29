// (v1.0.3414) ค่าแนะนำที่จ่ายแล้วทั้งหมด = พาร์ทเนอร์ (partner_commissions) + ฟรีแลนซ์/ผู้แนะนำที่บันทึกจ่ายทีละครั้ง (referrers.payHistory)
// ใช้ทุกที่ที่คิดค่าใช้จ่าย (สมุดเงิน กำไรขาดทุน จุดคุ้มทุน LAMI) ให้ตัวเลขตรงกัน · อ่านอันไหนไม่ได้ ข้ามอันนั้น
import { listLive } from '../core/db.js'
import { referrerPayRows } from './freelance.js'

export async function loadPartnerPays(filters = []) {
  const [a, b] = await Promise.all([listLive('partner_commissions', filters, 'date', 'desc', 1000).catch(() => []), listLive('referrers', filters, 'createdAt', 'desc', 500).catch(() => [])])
  return [...a, ...referrerPayRows(b)]
}
