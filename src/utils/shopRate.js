// (v1.0.3274) ดอกเบี้ยจริงของร้าน: แคมเปญที่ใช้อยู่วันนี้ หรือเรทที่ตั้งในหน้าคำนวณค่างวด ใช้ตัวที่ต่ำกว่า
// ไม่มีทั้งคู่ = null ให้ช่องเว้นว่าง ไม่ใส่ตัวเลขเดา (เดิมใบเสนอ/ใบจองใส่ 2.99 ให้เอง เซลส์ไม่ทันเห็นก็ติดไปถึงลูกค้า)
import { programRates, bestProgramRate } from './liveRates.js'

/** @returns {{ rate: number, name: string, until: string, camp: boolean } | null} */
export function pickShopRate({ banks = [], programs = [], today = '' } = {}, { car = '', months = 60, downPct = 0 } = {}) {
  const own = (banks || []).filter(b => b && !b.deleted && Number(b.rates?.[months]) > 0)
    .map(b => ({ rate: Number(b.rates[months]), name: String(b.name || '').trim(), until: '', camp: false })).sort((a, b) => a.rate - b.rate)[0] || null
  const p = bestProgramRate(programRates(programs, { car, today }), months, downPct)
  return p && (!own || p.rate <= own.rate) ? { rate: p.rate, name: p.name, until: p.until, camp: true } : own
}

/** ค่าดอกเบี้ยในช่องกรอก: ว่าง/ไม่ใช่ตัวเลข = null (0 คือ 0% จริง) */
export const rateVal = v => v == null || String(v).trim() === '' || !(Number(v) >= 0) ? null : Number(v)

/** ค่างวดแบบดอกเบี้ยคงที่ · ไม่รู้ดอกเบี้ย = 0 (ยังไม่คิด) */
export const flatPay = (loan, rate, months) => rateVal(rate) === null || !(loan > 0) || !(months > 0) ? 0 : Math.round(loan * (1 + Number(rate) / 100 * months / 12) / months)

export const rateNoteText = r => !r ? '' : r.camp ? `🎁 ดอกเบี้ยแคมเปญ ${r.name}` : `🏦 เรทที่ร้านตั้งไว้${r.name ? ` · ${r.name}` : ''}`
export const NO_RATE = 'ยังไม่มีดอกเบี้ยรุ่น/งวดนี้ในระบบ ใส่ตามที่ไฟแนนซ์แจ้ง'
