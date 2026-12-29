// (v1.0.3363) ประวัติการออกรถทดลองขับ: ใคร เมื่อไหร่ ไมล์เท่าไหร่ · ใบสั่งจราจรมาทีหลังเป็นเดือนยังรู้ว่าใครขับ
import { samePlate } from './plateDoc.js'

const n = v => Number(v) || 0
const at = v => { const t = Date.parse(v || ''); return Number.isNaN(t) ? null : t }
export const tripKm = t => t?.kmIn && t.kmOut != null ? Math.max(0, n(t.kmIn) - n(t.kmOut)) : null
export const tripMins = t => { const a = at(t?.outAt), b = at(t?.inAt); return a && b && b > a ? Math.round((b - a) / 6e4) : null }

/** นัดทดลองขับวันนี้ที่ยังไม่จบ ให้เลือกแทนการพิมพ์ชื่อ · รุ่นตรงกับรถขึ้นก่อน */
export function drivesToday(drives = [], car, today) {
  const k = s => String(s || '').toLowerCase().replace(/deepal|\s/g, ''), m = k(car?.model)
  const fit = d => !!m && !!k(d.model) && (k(d.model).includes(m) || m.includes(k(d.model)))
  return drives.filter(d => d && !d.deleted && String(d.date || '').slice(0, 10) === today && ['scheduled', 'confirmed'].includes(d.status || 'scheduled'))
    .sort((a, b) => fit(b) - fit(a) || String(a.time || '').localeCompare(String(b.time || '')))
}

/** ใครใช้รถทะเบียนนี้ ณ วันเวลานั้น · ไม่ใส่เวลา = ทั้งวัน · รวมรถสำรองที่ให้ลูกค้ายืม (รู้แค่วัน ไม่รู้เวลา) */
export function whoDrove({ plate = '', date = '', time = '' }, { trips = [], loans = [] } = {}) {
  if (!date) return []
  const from = Date.parse(`${date}T${time || '00:00'}:00+07:00`), to = time ? from : from + 864e5 - 1, hit = p => !plate || samePlate(p, plate)
  const out = trips.filter(t => t && !t.deleted && hit(t.plate)).filter(t => { const a = at(t.outAt), b = at(t.inAt) ?? Infinity; return a != null && a <= to && b >= from })
    .map(t => ({ kind: 'drive', plate: t.plate, model: t.model, who: t.customer, phone: t.phone || '', staff: t.staff || '', from: t.outAt, to: t.inAt || '' }))
  const lent = loans.filter(l => l && !l.deleted && hit(l.carPlate)).filter(l => String(l.loanDate || '').slice(0, 10) <= date && (String(l.actualReturn || '').slice(0, 10) || '9999') >= date && l.loanDate)
    .map(l => ({ kind: 'loan', plate: l.carPlate, model: l.carModel, who: l.custName, phone: l.phone || '', staff: '', from: l.loanDate, to: l.actualReturn || '' }))
  return [...out, ...lent].sort((a, b) => String(a.from).localeCompare(String(b.from)))
}
