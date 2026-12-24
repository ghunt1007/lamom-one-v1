// (v1.0.2986) "ลูกค้าคนไหนเงินเดือนเกิน 50000" · "ใครผ่อนได้เดือนละ 15000" — ใช้รายได้ที่ AI อ่านจากสลิป/ใบคำขอ
import { AFFORD_PCT } from './payQuestions.js'

const baht = n => '฿' + Math.round(n).toLocaleString('en-US')
const num = v => { const n = Number(String(v ?? '').replace(/[,฿\s]/g, '')); return Number.isFinite(n) ? n : 0 }
const UNIT = { พัน: 1e3, หมื่น: 1e4, แสน: 1e5 }
const N = '([\\d,.]+)?(พัน|หมื่น|แสน)?(?:บาท)?'
const amount = (n, u) => { if (!n && !u) return 0; const v = (n ? num(n) : 1) * (UNIT[u] || 1); return v >= 1000 && v <= 5e6 ? Math.round(v) : 0 }

/** → { kind:'custincome', m:'income', min, max } · { kind:'custincome', m:'pay', pay } หรือ null */
export function custIncomeAsk(q = '') {
  const s = String(q).replace(/\s+/g, '').replace(/[?？]+$/, '').replace(/(?:ครับ|คับ|ค่ะ|คะ|บ้าง|หน่อย|มีใคร)+$/, '')
  if (!s || s.length > 50) return null
  const who = '(?:มี)?(?:ใคร|ลูกค้า(?:คนไหน|ไหน)?|คนไหน|ลีด(?:คนไหน)?)(?:บ้าง)?(?:ที่)?(?:มี)?'
  // (v1.0.2988) "ใครมีภาระหนี้เยอะ" · "ลูกค้าคนไหนมีหนี้"
  if (new RegExp(`^${who}(?:ภาระ(?:หนี้|ผ่อน)?|หนี้(?:สิน)?)(?:เดิม)?(?:เยอะ|สูง|มาก|หนัก)?(?:อยู่)?(?:แล้ว)?$`).test(s)) return { kind: 'custincome', m: 'debt' }
  let m = s.match(new RegExp(`^${who}(?:เงินเดือน|รายได้)(?:ต่อเดือน|เดือนละ)?(เกิน|มากกว่า|ตั้งแต่|ถึง|สูงกว่า|ไม่เกิน|ไม่ถึง|ต่ำกว่า|น้อยกว่า)?${N}(ขึ้นไป|กว่า)?$`))
  if (m) {
    const v = amount(m[2], m[3]); if (!v) return null
    if (/^(?:ไม่|ต่ำ|น้อย)/.test(m[1] || '')) return { kind: 'custincome', m: 'income', min: 0, max: v }
    return { kind: 'custincome', m: 'income', min: v, max: 0 }
  }
  m = s.match(new RegExp(`^${who}(?:ผ่อน|จ่าย)(?:ได้|ไหว)(?:เดือนละ|งวดละ|ที่)?(?:ประมาณ|ราว)?(?:เกิน|ถึง|ตั้งแต่)?${N}(?:ต่อเดือน|ต่องวด|ขึ้นไป|กว่า)?(?:ได้|ไหว)?$`))
  const pay = m && amount(m[1], m[2])
  return pay ? { kind: 'custincome', m: 'pay', pay } : null
}

/** ลูกค้าที่กำลังตามอยู่ ตามรายได้ หรือค่างวดที่ผ่อนไหว (หักภาระเดิม) */
export function custIncomeAnswer(customers, { m = 'income', min = 0, max = 0, pay = 0 } = {}) {
  const live = (customers || []).filter(c => c && !c.deleted && !c.isLost && !c.bookingId), known = live.filter(c => num(c.monthlyIncome) > 0)
  const cap = c => Math.max(0, Math.round(num(c.monthlyIncome) * AFFORD_PCT / 100) - num(c.monthlyDebt)), name = c => [c.firstName, c.lastName].filter(Boolean).join(' ') || c.nickname || 'ลูกค้า'
  if (m === 'debt') {
    const l = live.filter(c => num(c.monthlyDebt) > 0).sort((a, b) => num(b.monthlyDebt) - num(a.monthlyDebt))
    if (!l.length) return { n: 0, text: '💳 ยังไม่มีลูกค้าที่รู้ภาระผ่อนเดิม\n💡 โยนใบคำขอสินเชื่อหรือรายงานเครดิตให้ AI หรือพิมพ์: วิภาผ่อนรถอยู่เดือนละ 8000' }
    return { n: l.length, text: [`💳 ลูกค้าที่มีภาระผ่อนเดิม ${l.length} คน (มากขึ้นก่อน · ยังไม่จอง)`, ...l.slice(0, 12).map(c => `• ${[name(c), c.phone, `ผ่อนอยู่ ${baht(num(c.monthlyDebt))}/เดือน`, num(c.monthlyIncome) > 0 && `รายได้ ${baht(num(c.monthlyIncome))} · ผ่อนรถได้อีกราว ${baht(cap(c))}`].filter(Boolean).join(' · ')}`), ...(l.length > 12 ? [`…และอีก ${l.length - 12} คน`] : [])].join('\n') }
  }
  const rows = known.filter(c => m === 'pay' ? cap(c) >= pay : max ? num(c.monthlyIncome) <= max : num(c.monthlyIncome) >= min)
    .sort((a, b) => m === 'pay' ? cap(b) - cap(a) : max ? num(a.monthlyIncome) - num(b.monthlyIncome) : num(b.monthlyIncome) - num(a.monthlyIncome))
  const head = m === 'pay' ? `ผ่อนไหวเดือนละ ${baht(pay)}` : max ? `รายได้ไม่เกิน ${baht(max)}` : `รายได้ตั้งแต่ ${baht(min)}`
  const tail = [...(m === 'pay' ? [`ℹ️ ประมาณจากรายได้ ${AFFORD_PCT}% หักภาระผ่อนเดิม ธนาคารเป็นคนตัดสิน`] : []), ...(live.length > known.length ? [`ℹ️ อีก ${live.length - known.length} คนยังไม่รู้รายได้ — โยนสลิปเงินเดือนหรือใบคำขอสินเชื่อให้ AI ระบบเติมให้เอง`] : [])]
  if (!rows.length) return { n: 0, text: [`💼 ยังไม่มีลูกค้าที่${head}`, ...tail].join('\n') }
  return { n: rows.length, text: [`💼 ลูกค้าที่${head} มี ${rows.length} คน (ยังไม่จอง)`, ...rows.slice(0, 12).map(c => `• ${[name(c), c.phone, c.interestedModel, `รายได้ ${baht(num(c.monthlyIncome))}`, m === 'pay' && `ผ่อนไหวราว ${baht(cap(c))}`].filter(Boolean).join(' · ')}`), ...(rows.length > 12 ? [`…และอีก ${rows.length - 12} คน`] : []), ...tail].join('\n') }
}
