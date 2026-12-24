// (v1.0.3008) เงินที่ต้องจ่ายเมื่อพนักงานออก — ฟังก์ชันล้วน มีเทสใน severance.test.js
// อ้างอิง พ.ร.บ.คุ้มครองแรงงาน:
//  • ม.118 ค่าชดเชยเมื่อนายจ้างเลิกจ้าง (ไม่ใช่ลาออกเอง และไม่ใช่ความผิดร้ายแรงตาม ม.119):
//    ครบ 120 วัน → 30 วัน · 1 ปี → 90 · 3 ปี → 180 · 6 ปี → 240 · 10 ปี → 300 · 20 ปี → 400 (ค่าจ้างอัตราสุดท้าย)
//  • ม.67 วันพักร้อน: เลิกจ้างโดยไม่มีความผิด → จ่ายวันพักร้อนปีที่ออก "ตามส่วน" ที่ยังไม่ได้ใช้ + วันที่ยกมา
//    ลาออกเอง/เลิกจ้างเพราะผิดร้ายแรง → จ่ายเฉพาะวันที่ยกมา (สะสม) ที่ยังไม่ได้ใช้
//  • ม.17/1 เลิกจ้างโดยไม่บอกล่วงหน้าอย่างน้อย 1 รอบจ่ายค่าจ้าง → จ่ายสินจ้างแทนการบอกกล่าว
// เป็นตัวช่วยคิด — ยอดจริงให้ HR/นักบัญชีตรวจทุกครั้ง
import { leaveBalance, annualCarry } from './leavePolicy.js'

export const EXIT_TYPES = {
  resign: 'ลาออกเอง',
  layoff: 'เลิกจ้าง (ไม่มีความผิด)',
  fault: 'เลิกจ้าง (ผิดร้ายแรง ม.119)',
}
const STEPS = [[20 * 365, 400], [10 * 365, 300], [6 * 365, 240], [3 * 365, 180], [365, 90], [120, 30]]

export function tenureDays(start, end) {
  const a = Date.parse(String(start || '').slice(0, 10)), b = Date.parse(String(end || '').slice(0, 10))
  return Number.isFinite(a) && Number.isFinite(b) && b >= a ? Math.round((b - a) / 864e5) + 1 : 0
}
export function tenureLabel(days) {
  if (!days) return '-'
  const y = Math.floor(days / 365), m = Math.floor((days % 365) / 30)
  return [y ? `${y} ปี` : '', m ? `${m} เดือน` : '', !y && !m ? `${days} วัน` : ''].filter(Boolean).join(' ')
}
export function severanceDays(days) { const s = STEPS.find(([d]) => days >= d); return s ? s[1] : 0 }

export function exitPay({ exitType = 'resign', startDate = '', lastDay = '', salary = 0, name = '', leaves = [], policy = {} } = {}) {
  const daily = (Number(salary) || 0) / 30
  const tenure = tenureDays(startDate, lastDay)
  const sevDays = exitType === 'layoff' ? severanceDays(tenure) : 0
  const y = +String(lastDay).slice(0, 4)
  let leaveDays = 0
  if (y) {
    const carry = annualCarry({ leaves, names: [name], year: y, policy, startDate })
    const bal = leaveBalance({ name, leaves, year: y, policy, startDate }).annual
    if (exitType === 'layoff') {
      const thisYear = Math.max(0, (bal.total || 0) - carry)
      const doy = tenureDays(`${y}-01-01`, lastDay)
      const due = carry + thisYear * Math.min(1, doy / 365)
      leaveDays = Math.max(0, Math.round((due - (bal.used || 0)) * 10) / 10)
    } else leaveDays = Math.max(0, Math.round((carry - (bal.used || 0)) * 10) / 10)
  }
  const severance = Math.round(sevDays * daily), leavePay = Math.round(leaveDays * daily)
  return { tenure, tenureText: tenureLabel(tenure), sevDays, severance, leaveDays, leavePay, total: severance + leavePay, noticeNote: exitType === 'layoff', unknownStart: !startDate }
}
