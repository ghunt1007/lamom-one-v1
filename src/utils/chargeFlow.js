// (v1.0.3268) การชาร์จรถในศูนย์ — จุดชาร์จ ค่าไฟ และรายได้อ่านจากข้อมูลชุดเดียวกัน · ฟังก์ชันล้วน
// เดิม 3 หน้าใช้คนละชื่อช่อง (energy/kwh) คนละค่าไฟ (5 กับ 5.8/2.6 ฝังในโค้ด) และหน้ารายได้มีสถานีสมมติ 4 จุด
import { ymdBangkok } from './format.js'
const num = v => Number(v) || 0
const r2 = v => Math.round(v * 100) / 100

export const USE_TYPES = {
  public: 'ลูกค้าจ่ายเงิน', free_customer: 'ชาร์จฟรีให้ลูกค้า', test_drive: 'รถเดโม / ทดลองขับ',
  company_car: 'รถบริษัท', delivery_prep: 'เตรียมรถส่งมอบ',
}
export const useLabel = k => USE_TYPES[k] || 'ไม่ได้ระบุ'

/** On-Peak = จันทร์–ศุกร์ 09:00–22:00 · เสาร์อาทิตย์ทั้งวันเป็น Off-Peak (วันหยุดราชการเลือกเองในฟอร์ม) */
export function touOf(date, time = '') {
  const d = new Date(String(date).slice(0, 10) + 'T00:00:00Z').getUTCDay(), h = Number(String(time).split(':')[0])
  if (!Number.isFinite(d) || time === '' || !Number.isFinite(h)) return ''
  return d >= 1 && d <= 5 && h >= 9 && h < 22 ? 'peak' : 'offpeak'
}
/** ค่าไฟที่ร้านตั้ง → { peak, offpeak } หรือ null ถ้ายังไม่ตั้ง (ใส่ช่องเดียว = ใช้ราคาเดียวทั้งวัน) */
export function normTariff(t) {
  const p = num(t?.peak), o = num(t?.offpeak)
  return p > 0 || o > 0 ? { peak: p || o, offpeak: o || p } : null
}
/** ใบบันทึกชาร์จทุกรุ่น → รูปเดียว · cost = null ถ้ายังไม่รู้ค่าไฟ */
export function chargeRow(s = {}, tariff = null) {
  const iso = String(s.date || '').length > 10
  const date = iso ? ymdBangkok(s.date) : String(s.date || ''), time = s.time || (iso ? new Date(Date.parse(s.date) + 7 * 36e5).toISOString().slice(11, 16) : '')
  const kwh = num(s.kwh) || num(s.energy), tou = s.touPeriod || touOf(date, time)
  const unit = num(s.costRate) || (tariff ? (tou === 'peak' ? tariff.peak : tou === 'offpeak' ? tariff.offpeak : tariff.peak === tariff.offpeak ? tariff.peak : 0) : 0)
  return { id: s.id, date, time, tou, kwh, cost: unit ? r2(kwh * unit) : null, revenue: num(s.revenue), useType: s.useType || '',
    vehicle: s.vehicle || '', station: s.stationName || s.charger || '', mins: num(s.durationMin) || num(s.duration) }
}
/** ยอดรวมของรายการชุดหนึ่ง · unknown = จำนวนครั้งที่คิดค่าไฟไม่ได้ */
export function chargeSum(rows = []) {
  const out = { n: rows.length, kwh: 0, peak: 0, offpeak: 0, revenue: 0, cost: 0, own: 0, unknown: 0 }
  for (const r of rows) {
    out.kwh += r.kwh; out.revenue += r.revenue
    if (r.tou === 'peak') out.peak += r.kwh
    else if (r.tou === 'offpeak') out.offpeak += r.kwh
    if (r.cost == null) { if (r.kwh > 0) out.unknown++ } else { out.cost += r.cost; if (r.useType !== 'public') out.own += r.cost }
  }
  for (const k of ['kwh', 'peak', 'offpeak', 'revenue', 'cost', 'own']) out[k] = r2(out[k])
  out.net = r2(out.revenue - out.cost)
  return out
}
export const inMonth = (rows, ym) => rows.filter(r => r.date.slice(0, 7) === ym)
/** แยกตามการใช้งาน เรียงมากไปน้อย */
export function chargeByUse(rows = []) {
  const m = new Map(), all = rows.reduce((a, r) => a + r.kwh, 0)
  rows.forEach(r => m.set(r.useType, (m.get(r.useType) || 0) + r.kwh))
  return [...m].filter(([, k]) => k > 0).sort((a, b) => b[1] - a[1]).map(([key, kwh]) => ({ key, label: useLabel(key), kwh: r2(kwh), pct: all ? Math.round(kwh / all * 100) : 0 }))
}
