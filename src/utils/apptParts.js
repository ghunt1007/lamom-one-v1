// (v1.0.3336) เตรียมอะไหล่ล่วงหน้า: นัดเช็กระยะใน 7 วัน เทียบตารางเช็กระยะของรุ่นนั้นกับของในคลัง รู้ก่อนลูกค้ามาว่าของขาดอะไร
// รู้เฉพาะนัดที่บอกระยะและรุ่นมีตาราง ไม่รู้ = ไม่เดา
import { addDaysYmd } from './apptConfirmText.js'
import { stepsFor, dueStep, planItems } from './servicePlan.js'
import { matchPart } from './partsFlow.js'
import { onOrder } from './partsPlan.js'

export const AHEAD_DAYS = 7
const WAIT = a => !a.deleted && ['scheduled', 'confirmed'].includes(a.status || 'scheduled')

/** ขั้นเช็กระยะของนัดนี้ · ระยะในชื่องานต้องตรงตาราง ไม่มีค่อยดูเลขไมล์ */
export function stepOf(a, schedules = []) {
  if (!/เช็[กค]\s*ระยะ/.test(a?.type || '')) return null
  const steps = stepsFor(schedules, { brand: a.brand, model: a.model }), km = Number((/([\d,]{4,})/.exec(a.type)?.[1] || '').replace(/,/g, ''))
  return (km ? steps.find(s => Number(s.intervalKm) === km) : dueStep(steps, a.km)) || null
}

/** → { byAppt: Map(id → { items, short: [ชื่อ], unknown: [ชื่อ] }), buy: [{ part, need, qty, coming, order, appts }] } นัดก่อนได้ของก่อน */
export function apptParts({ appts = [], schedules = [], stock = [], orders = [], today }) {
  const end = addDaysYmd(today, AHEAD_DAYS), left = new Map(stock.map(p => [p.id, Math.max(0, Number(p.qty) || 0)])), coming = onOrder(orders, stock), byAppt = new Map(), buy = new Map()
  const rows = appts.filter(a => WAIT(a) && a.date >= today && a.date <= end).sort((a, b) => `${a.date}${a.time || '99'}`.localeCompare(`${b.date}${b.time || '99'}`))
  for (const a of rows) {
    const step = stepOf(a, schedules), names = step ? planItems(step).filter(i => i.partPrice > 0).map(i => i.name) : []
    if (!names.length) continue
    const r = { items: names, short: [], unknown: [] }
    for (const name of names) {
      const part = matchPart({ name }, stock)
      if (!part) { r.unknown.push(name); continue }
      const b = buy.get(part.id) || { part, need: 0, qty: Math.max(0, Number(part.qty) || 0), coming: coming.get(part.id) || 0, appts: [] }
      b.need++; buy.set(part.id, b)
      if (left.get(part.id) >= 1) left.set(part.id, left.get(part.id) - 1)
      else { r.short.push(part.name); b.appts.push(a) }
    }
    byAppt.set(a.id, r)
  }
  return { byAppt, buy: [...buy.values()].filter(b => b.need > b.qty).map(b => ({ ...b, order: Math.max(0, b.need - b.qty - b.coming) })) }
}
