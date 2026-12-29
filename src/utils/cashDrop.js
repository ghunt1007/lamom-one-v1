// (v1.0.3381) เงินสดที่จุดรับเงินต้องไปถึงธนาคาร: รับไว้เท่าไร นำฝากแล้วเท่าไร ค้างกี่วัน · ฟังก์ชันล้วน
import { dayMoney } from './cashierFlow.js'
import { ymdBangkok } from './format.js'

export const LATE_DROP = 2, FIRST_BACK = 7
const r2 = v => Math.round((Number(v) || 0) * 100) / 100
const back = (ymd, k) => new Date(Date.parse(ymd) - k * 864e5).toISOString().slice(0, 10)
const at = d => String(d.savedAt || '')
export const liveDrops = (drops = []) => drops.filter(d => d && !d.deleted && Number(d.amount) > 0).sort((a, b) => at(b).localeCompare(at(a)))

/** เงินสดที่ยังไม่ได้นำฝาก · วันที่นับปิดกะแล้วใช้ยอดนับจริง · ไม่เคยบันทึกฝาก = ดูแค่ 7 วันล่าสุด (ของเก่าไม่รู้ว่าฝากไปหรือยัง)
 *  → { days: [{ day, amount, by }], total, car, age, last, late } */
export function cashOnHand({ payments = [], closes = [], drops = [], isCar = () => false } = {}, today) {
  const last = liveDrops(drops)[0] || null, cut = last ? at(last) : '', from = last ? ymdBangkok(cut) : back(today, FIRST_BACK - 1)
  const cash = payments.filter(p => p && !p.deleted && p.method === 'cash' && ymdBangkok(p.time) >= from && ymdBangkok(p.time) <= today)
  const days = [], all = [...new Set(cash.map(p => ymdBangkok(p.time)))].sort()
  let car = 0
  for (const day of all) {
    const mine = cash.filter(p => ymdBangkok(p.time) === day), left = mine.filter(p => !cut || String(p.time) > cut), partial = left.length < mine.length
    if (!left.length) continue
    const c = closes.filter(c => !c.deleted && (c.day || ymdBangkok(c.closedAt)) === day).sort((a, b) => String(b.closedAt).localeCompare(String(a.closedAt)))[0]
    // ปิดกะแล้วยังรับเงินต่อ หรือฝากไปแล้วบางส่วนของวัน = ใช้ยอดที่รับในระบบ
    const counted = c && !partial && r2(c.systemAmount) === r2(dayMoney({ payments: mine, day }).cash)
    days.push({ day, amount: counted ? r2(c.countedAmount) : r2(left.reduce((a, p) => a + (Number(p.amount) || 0), 0)), by: counted ? c.closedBy || '' : '' })
    car += left.filter(isCar).reduce((a, p) => a + (Number(p.amount) || 0), 0)
  }
  const age = days.length ? Math.round((Date.parse(today) - Date.parse(days[0].day)) / 864e5) : 0
  return { days, total: r2(days.reduce((a, d) => a + d.amount, 0)), car: r2(car), age, last, late: age >= LATE_DROP }
}

/** เงินฝากก้อนนี้เข้าบัญชีแล้วหรือยัง · txns = null คืออ่านรายการธนาคารไม่ได้ ไม่เดา */
export function dropState(d, txns) {
  if (!txns) return ''
  return txns.some(t => !t.deleted && t.matched === d.id) ? 'in' : 'wait'
}
/** จุดเสี่ยงของเดือน: คนนับกับคนฝากเป็นคนเดียวกัน · ฝากไม่ตรงยอด */
export function dropRisks(drops = [], ym = '') {
  const l = liveDrops(drops).filter(d => String(d.date || '').startsWith(ym))
  return { same: l.filter(d => d.by && (d.countedBy || []).includes(d.by)), diff: l.filter(d => r2(d.amount) !== r2(d.expected)) }
}
