// (v1.0.3276) กติการถสำรอง: ผูกใบงานซ่อม · ยืม/คืนต้องตรงกันทั้งรถและรายการยืม
const num = v => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))
const plateKey = s => String(s || '').replace(/[\s\-.]/g, '').toLowerCase()

export const samePlate = (a, b) => !!plateKey(a) && plateKey(a) === plateKey(b)
/** รายการยืมที่ยังไม่คืนของรถคันนี้ */
export const openLoanOf = (loans = [], carId) => loans.find(l => l && !l.deleted && l.status === 'active' && l.carId === carId) || null
/** รายการยืมที่ยังไม่คืนของใบงานนี้ */
export const openLoanOfJob = (loans = [], jobNo) => (jobNo ? loans.find(l => l && !l.deleted && l.status === 'active' && String(l.jobCard || '').trim() === jobNo) || null : null)
/** ใบงานที่รถยังอยู่ในศูนย์ (เสร็จแล้วแต่ยังไม่รับ = ยังนับ) */
export const jobsInShop = (jobs = []) => jobs.filter(j => j && !j.deleted && j.jobNo && !/^(?:delivered|closed|cancelled|canceled|ส่งคืนแล้ว)$/i.test(String(j.status || '')))

export function loanError({ custName, carId, loanDate, returnDate } = {}) {
  if (!String(custName || '').trim()) return 'ใส่ชื่อลูกค้า'
  if (!carId) return 'เลือกรถสำรอง'
  if (!loanDate) return 'ใส่วันที่ยืม'
  if (!returnDate) return 'ใส่กำหนดคืน'
  return returnDate < loanDate ? 'กำหนดคืนต้องไม่ก่อนวันที่ยืม' : ''
}
export function returnError(loan = {}, { actualReturn, kmIn } = {}) {
  if (!actualReturn) return 'ใส่วันที่คืน'
  if (loan.loanDate && actualReturn < loan.loanDate) return 'วันที่คืนต้องไม่ก่อนวันที่ยืม'
  const out = num(loan.kmOut)
  return out != null && num(kmIn) != null && num(kmIn) < out ? `เลขไมล์ต้องไม่น้อยกว่าตอนออก (${out.toLocaleString('en-US')})` : ''
}
/** สรุปตอนรับคืน: วิ่งกี่กม. · เชื้อเพลิง/แบตขาดเท่าไหร่ · มัดจำที่ต้องคืน (ไม่รู้ = ไม่พูดถึง) */
export function returnNotes(loan = {}, { kmIn, fuelIn } = {}) {
  const ko = num(loan.kmOut), ki = num(kmIn), fo = num(loan.fuelOut), fi = num(fuelIn), out = []
  if (ko != null && ki != null && ki >= ko) out.push(`🛣 วิ่งไป ${(ki - ko).toLocaleString('en-US')} กม.`)
  if (fo != null && fi != null && fi < fo) out.push(`⛽ คืนมาน้อยกว่าตอนออก ${fo - fi}%`)
  if (num(loan.deposit) > 0) out.push(`💵 คืนมัดจำลูกค้า ฿${num(loan.deposit).toLocaleString('en-US')}`)
  return out
}
