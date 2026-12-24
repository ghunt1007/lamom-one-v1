// (v1.0.2958) 🔄→🚙 รับรถเทิร์นแล้ว = มีรถมือสองเข้าร้าน 1 คัน (เดิมต้องกรอกซ้ำที่หน้ารถมือสอง) · ฟังก์ชันล้วน
const key = v => String(v || '').toLowerCase().replace(/[^a-z0-9ก-๙]/g, '')
// "1กข 1234 กทม." กับ "1กข1234" = ป้ายเดียวกัน (ตัดชื่อจังหวัดท้ายออก)
export const plateNo = v => (key(v).match(/^\d{0,2}[ก-ฮ]{1,3}\d{1,4}/) || [''])[0]
const OPEN = ['appraisal', 'offered', 'accepted']

/** "Honda City 2018" → { brand, model, year } */
export function splitOldCar(text = '') {
  const s = String(text).replace(/[—]/g, '').replace(/\s+/g, ' ').trim(), y = s.match(/\b(19[89]\d|20[0-4]\d|25[2-9]\d)\b/)
  const [brand = '', ...rest] = s.replace(y?.[0] || '', '').replace(/\(\s*\)|ปี\s*$/g, '').trim().split(' ')
  return { brand, model: rest.join(' ').trim() || brand, year: y ? (Number(y[0]) > 2400 ? Number(y[0]) - 543 : Number(y[0])) : 0 }
}
/** รถมือสองคันนี้มาจากรถเทิร์นรายการนี้ไหม */
export const sameUsed = (t, u) => !!u && !u.deleted && ((!!u.tradeInId && u.tradeInId === t.id) || (!!plateNo(t.plate) && plateNo(t.plate) === plateNo(u.plate) && u.status !== 'sold'))
/** ข้อมูลรถมือสองจากรถเทิร์นที่รับเข้าแล้ว · null = ยังไม่รู้ว่ารถอะไร */
export function usedFromTrade(t, today = '') {
  const car = splitOldCar(t?.oldCar)
  if (!car.brand) return null
  return { plate: plateNo(t.plate) ? t.plate : '-', ...car, km: Number(t.mileage) || 0, appraisal: Number(t.offerPrice) || 0, asking: 0, sold: 0, status: 'inspection', date: today, buyer: '', tradeInId: t.id || '', seller: t.customer || '', ...(Number(t.outstandingLoan) > 0 ? { note: `ยังติดไฟแนนซ์ ${Number(t.outstandingLoan).toLocaleString('en-US')} บาท — ปิดบัญชีและรับเล่มก่อนตั้งขาย` } : {}) }
}
/** รถเทิร์นที่ยังไม่รับเข้า ซึ่งตรงกับใบรับซื้อ (ทะเบียนตรง) · ตรงหลายรายการ = ไม่เดา */
export function openTradeOf(x, rows = []) {
  const p = plateNo(x?.plate), hit = p ? (rows || []).filter(t => t && !t.deleted && OPEN.includes(t.status) && plateNo(t.plate) === p) : []
  return hit.length === 1 ? hit[0] : null
}
