// (v1.0.3006) กำหนดยื่นภาษี/ประกันสังคมประจำของบริษัท (คิดให้เอง ไม่ต้องคีย์ทุกเดือน) — ฟังก์ชันล้วน มีเทสใน taxDeadlines.test.js
// รายเดือน (ของเดือนก่อน): ภ.ง.ด.1, 3, 53 วันที่ 7 (ออนไลน์ 15) · ภ.พ.30 วันที่ 15 (ออนไลน์ 23) · สปส.1-10 วันที่ 15
// รายปี (สมมติรอบบัญชี ม.ค.–ธ.ค.): ภ.ง.ด.1ก + กท.20ก สิ้น ก.พ. · ภ.ง.ด.50 ภายใน 150 วันหลังปิดบัญชี (30 พ.ค.) · ภ.ง.ด.51 สิ้น ส.ค.
// ตรงวันหยุดไม่เลื่อนให้ (สรรพากรเลื่อนเป็นครั้งๆ) — ให้ยื่นก่อนกำหนดเสมอ
import { ewfRate } from './welfareFund.js'
const pad = n => String(n).padStart(2, '0')
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate()
const TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
export const dmyTh = d => `${d.slice(8)}/${d.slice(5, 7)}/${+d.slice(0, 4) + 543}`

// รายการของเดือน (ปี y เดือน m = เดือนที่ยื่น) → งานของเดือนก่อนหน้า
function monthItems(y, m) {
  const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1
  const of = `${TH_M[pm - 1]} ${py + 543}`
  return [
    { key: `pnd1-${py}-${pad(pm)}`, date: ymd(y, m, 7), online: ymd(y, m, 15), title: `ภ.ง.ด.1 เงินเดือน ${of}`, category: 'ภาษี', link: '/finance/payroll' },
    { key: `pnd3-${py}-${pad(pm)}`, date: ymd(y, m, 7), online: ymd(y, m, 15), title: `ภ.ง.ด.3/53 หัก ณ ที่จ่าย ${of}`, category: 'ภาษี', link: '/finance/withholding-tax' },
    { key: `pp30-${py}-${pad(pm)}`, date: ymd(y, m, 15), online: ymd(y, m, 23), title: `ภ.พ.30 ภาษีมูลค่าเพิ่ม ${of}`, category: 'ภาษี', link: '/finance/vat' },
    { key: `sso-${py}-${pad(pm)}`, date: ymd(y, m, 15), online: '', title: `สปส.1-10 ประกันสังคม ${of}`, category: 'แรงงาน', link: '/finance/payroll' },
    ...(ewfRate(`${py}-${pad(pm)}`) ? [{ key: `ewf-${py}-${pad(pm)}`, date: ymd(y, m, 15), online: '', title: `กองทุนสงเคราะห์ลูกจ้าง ${of} (ถ้าร้านมี 10 คนขึ้นไป)`, category: 'แรงงาน', link: '/finance/payroll' }] : []),
  ]
}
function yearItems(y) {
  const py = y - 1, be = py + 543
  return [
    // (v1.0.3339) กท.26ก จ่ายกองทุนเงินทดแทนล่วงหน้า และ คร.11 สภาพการจ้าง (10 คนขึ้นไป) ภายใน ม.ค. · 50 ทวิ เงินเดือนต้องให้พนักงานภายใน 15 ก.พ. (ม.50 ทวิ) ไม่ใช่สิ้น ก.พ.
    { key: `kt26-${y}`, date: ymd(y, 1, 31), online: '', title: `กท.26ก จ่ายเงินสมทบกองทุนเงินทดแทน ปี ${y + 543}`, category: 'แรงงาน', link: '/finance/payroll' },
    { key: `kr11-${y}`, date: ymd(y, 1, 31), online: '', title: `คร.11 สภาพการจ้างและการทำงาน ปี ${y + 543} (ถ้าร้านมี 10 คนขึ้นไป)`, category: 'แรงงาน', link: '/hr/staff' },
    { key: `cert50-${py}`, date: ymd(y, 2, 15), online: '', title: `แจกใบ 50 ทวิ เงินเดือนให้พนักงาน ปี ${be}`, category: 'ภาษี', link: '/finance/payroll' },
    { key: `pnd1a-${py}`, date: ymd(y, 2, lastDay(y, 2)), online: ymd(y, 3, 10), title: `ภ.ง.ด.1ก สรุปเงินเดือนพนักงาน ปี ${be}`, category: 'ภาษี', link: '/finance/payroll' },
    { key: `kt20-${py}`, date: ymd(y, 2, lastDay(y, 2)), online: '', title: `กท.20ก ค่าจ้างทั้งปี (กองทุนเงินทดแทน) ปี ${be}`, category: 'แรงงาน', link: '/finance/payroll' },
    { key: `pnd50-${py}`, date: ymd(y, 5, 30), online: ymd(y, 6, 7), title: `ภ.ง.ด.50 ภาษีนิติบุคคล ปี ${be} + งบการเงิน`, category: 'ภาษี', link: '/finance/tax' },
    { key: `pnd51-${y}`, date: ymd(y, 8, 31), online: ymd(y, 9, 8), title: `ภ.ง.ด.51 ภาษีครึ่งปี ${y + 543}`, category: 'ภาษี', link: '/finance/tax' },
  ]
}

// กำหนดที่ยังไม่ผ่าน (นับจากกำหนดออนไลน์ถ้ามี) ภายใน days วันข้างหน้า · done = Set ของ key ที่ยื่นแล้ว
export function upcomingDeadlines(today, days = 45, done = new Set()) {
  const [y, m] = today.split('-').map(Number)
  const end = new Date(Date.UTC(y, m - 1, +today.slice(8, 10) + days)).toISOString().slice(0, 10)
  const out = []
  for (let i = 0; i < 3; i++) { const mm = ((m - 1 + i) % 12) + 1, yy = y + Math.floor((m - 1 + i) / 12); out.push(...monthItems(yy, mm)) }
  out.push(...yearItems(y), ...yearItems(y + 1))
  return out.filter(x => (x.online || x.date) >= today && x.date <= end && !done.has(x.key))
    .map(x => ({ ...x, daysLeft: Math.round((Date.parse(x.date) - Date.parse(today)) / 864e5) }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title))
}

// บรรทัดสำหรับข้อความ 09:00 ของเจ้าของ: ครบกำหนดภายใน 3 วัน (หรือเลยวันยื่นกระดาษแต่ยังทันออนไลน์)
export function taxDueLine(today, done = new Set()) {
  const soon = upcomingDeadlines(today, 3, done)
  if (!soon.length) return ''
  return '🧾 ใกล้กำหนดยื่น: ' + soon.map(x => `${x.title} ${x.daysLeft < 0 ? `(เลยวันยื่นกระดาษ ออนไลน์ได้ถึง ${dmyTh(x.online)})` : x.daysLeft === 0 ? 'วันนี้' : `${dmyTh(x.date)}`}`).join(' · ')
}
