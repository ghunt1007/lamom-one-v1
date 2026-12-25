// (v1.0.3025) เตือนวันจ่ายเงินเดือน: ใกล้วันจ่าย (≤3 วัน) หรือเลยมาแล้ว (≤7 วัน) แต่ยังไม่กด "💳 จ่าย" ครบทุกคน
// วันจ่ายตั้งที่ settings/payroll.payDay (1–31 หรือ 'last') — ไม่ได้ตั้ง = สิ้นเดือน
// ค่าจ้างค้างจ่าย นายจ้างต้องเสียดอกเบี้ย 15% ต่อปี (พ.ร.บ.คุ้มครองแรงงาน ม.9)
const dayMs = 864e5
const toUtc = s => Date.parse(String(s).slice(0, 10) + 'T00:00:00Z')

export function payDateOf(month, payDay = 'last') {
  const [y, m] = String(month).split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const d = payDay === 'last' || !Number(payDay) ? last : Math.min(Math.max(1, Math.floor(Number(payDay))), last)
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

const prevMonth = ym => { const [y, m] = ym.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}` }

// staff = ทะเบียนพนักงาน · records = payroll_records ของเดือนนี้/เดือนก่อน · salaries = { staffId: เงินเดือน } (ถ้ามี ใช้กรองคนที่ไม่มีเงินเดือน)
export function payrollDue({ staff = [], records = [], salaries = null, today, payDay = 'last' } = {}) {
  const t = String(today).slice(0, 10)
  const now = toUtc(t)
  // งวดที่ต้องดู: เดือนนี้ ถ้าเลยวันจ่ายเดือนก่อนไปเกิน 7 วันแล้ว · ไม่งั้นเดือนก่อน (เผื่อยังค้าง)
  let month = prevMonth(t.slice(0, 7))
  if (Math.round((now - toUtc(payDateOf(month, payDay))) / dayMs) > 7) month = t.slice(0, 7)
  const date = payDateOf(month, payDay)
  const daysLeft = Math.round((toUtc(date) - now) / dayMs)
  if (daysLeft > 3 || daysLeft < -7) return null
  const paid = new Set((records || []).filter(r => r && !r.deleted && r.month === month && r.status === 'paid').map(r => r.staffId))
  const name = s => `${s.firstName || ''} ${s.lastName || ''}`.trim() || s.name || '-'
  const unpaid = (staff || []).filter(s => s && !s.deleted && s.status !== 'inactive'
    && (!s.startDate || String(s.startDate).slice(0, 10) <= date)
    && (!salaries || Number(salaries[s.id] ?? s.salary) > 0)
    && !paid.has(s.id)).map(name)
  if (!unpaid.length) return null
  return { month, date, daysLeft, unpaid }
}

export function payDueText(x) {
  if (!x) return ''
  const dm = d => `${d.slice(8, 10)}/${d.slice(5, 7)}`
  const when = x.daysLeft > 0 ? `วันจ่าย ${dm(x.date)} (อีก ${x.daysLeft} วัน)` : x.daysLeft === 0 ? `วันนี้วันจ่าย (${dm(x.date)})` : `เลยวันจ่าย ${dm(x.date)} มา ${-x.daysLeft} วัน — ค่าจ้างค้างจ่ายมีดอกเบี้ย 15% ต่อปี`
  return `💰 เงินเดือน ${x.month.slice(5, 7)}/${+x.month.slice(0, 4) + 543} ยังไม่กดจ่าย ${x.unpaid.length} คน · ${when}`
}

// (v1.0.3127) "เงินเดือนออกวันไหน" → วันจ่ายรอบถัดไป (วันนี้ยังไม่เลยวันจ่ายเดือนนี้ = เดือนนี้ ไม่งั้นเดือนหน้า)
export function paydayAnswer(payDay = 'last', today = '') {
  const t = String(today).slice(0, 10), ym = t.slice(0, 7)
  let date = payDateOf(ym, payDay || 'last')
  if (date < t) { const [y, m] = ym.split('-').map(Number); date = payDateOf(m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`, payDay || 'last') }
  const left = Math.round((toUtc(date) - toUtc(t)) / dayMs)
  const TH_WD = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์']
  const wd = TH_WD[new Date(toUtc(date)).getUTCDay()]
  const dmy = `${date.slice(8, 10)}/${date.slice(5, 7)}/${+date.slice(0, 4) + 543}`
  const rule = !payDay || payDay === 'last' || !Number(payDay) ? 'ทุกสิ้นเดือน' : `ทุกวันที่ ${Math.floor(Number(payDay))}`
  return { n: 1, text: [`💰 เงินเดือนรอบถัดไป: วัน${wd} ${dmy}${left === 0 ? ' (วันนี้)' : ` (อีก ${left} วัน)`}`, `📅 ร้านจ่าย${rule}${!payDay || payDay === 'last' ? ' (ยังไม่ได้ตั้งวันจ่าย ใช้สิ้นเดือน)' : ''}`, ...(wd === 'อาทิตย์' || wd === 'เสาร์' ? ['ℹ️ ตรงวันหยุด ธนาคารอาจโอนเข้าวันทำการถัดไป — ถามฝ่ายบัญชีอีกครั้ง'] : [])].join('\n') }
}
