// (v1.0.2869) ลูกค้ามีงบ/ผ่อนไหว/เงินดาวน์/เงินเดือนเท่านี้ ซื้อรุ่นไหนได้ → คิดจากราคาในรายการรถ + เรทไฟแนนซ์ที่ตั้งไว้ · ฟังก์ชันล้วน (LINE + LAMI)
import { flatMonthly } from './installment.js'
import { carLabel } from './carLabel.js'
import { realRates, DEFAULT_RATE, AFFORD_PCT } from './payQuestions.js'
import { thaiNumerals } from './thaiNumerals.js'

const baht = n => '฿' + Math.round(n).toLocaleString('en-US')
const MUL = { พัน: 1e3, หมื่น: 1e4, แสน: 1e5, ล้าน: 1e6, k: 1e3 }
const AMT = '(\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?)\\s*(พัน|หมื่น|แสน|ล้าน|k)?'
const amt = m => m ? Math.round(Number(m[1].replace(/,/g, '')) * (MUL[String(m[2] || '').toLowerCase()] || 1)) : 0

/** "งบ 8 แสน รุ่นไหนดี" / "ผ่อนไม่เกิน 12000 ได้รุ่นไหน" / "มีเงินดาวน์ 1 แสน ซื้อรุ่นไหนได้" / "เงินเดือน 25000 ซื้อรุ่นไหนได้" → { price, monthly, down, income } · ไม่ใช่ = null */
export function parseBudgetAsk(t = '') {
  const s = thaiNumerals(String(t)).replace(/\s+/g, ' ').trim()
  if (s.length < 8 || s.length > 100) return null
  if (!/(?:รุ่น|คัน|ตัว)\s*(?:ไหน|อะไร|ใด)|ซื้อ\s*(?:อะไร|รถอะไร)\s*ได้|มีรถอะไร|ได้รถอะไร/.test(s) || /ใคร|ลูกค้าคนไหน|กี่คน|ขายดี|ในสต็อก/.test(s)) return null
  const get = w => amt(s.match(new RegExp(`(?:${w})\\s*(?:ไว้|ได้|ไหว|อยู่|แค่|มี|เดือนละ|ไม่เกิน|ราว|ประมาณ|สัก|ที่)*\\s*${AMT}`, 'i')))
  const out = { income: get('เงินเดือน|รายได้|สลิป'), down: get('ดาวน์'), monthly: get('ผ่อน|ค่างวด|งวดละ|เดือนละ'), price: get('งบ(?:ประมาณ)?|ราคา|ไม่เกิน') }
  if (out.income) out.monthly = out.monthly || 0
  if (out.price && (out.price === out.monthly || out.price === out.down)) out.price = 0
  if (out.income && out.income < 5000) out.income = 0
  if (out.monthly && (out.monthly < 2000 || out.monthly > 200000)) out.monthly = 0
  if (out.down && out.down < 5000) out.down = 0
  if (out.price && out.price < 100000) out.price = 0
  return out.income || out.down || out.monthly || out.price ? out : null
}

/** รายการรุ่นที่ไหว (ราคาเริ่มต้นของแต่ละรุ่นปีล่าสุด) · brands = ยี่ห้อที่ร้านขาย ([] = ทั้งหมด) */
export function budgetText(ask, vehicles = [], { banks = [], brands = [], months = 84 } = {}) {
  const key = v => String(v || '').toLowerCase().replace(/[^a-z0-9ก-๙]/g, '')
  const own = brands.map(key).filter(Boolean)
  const cheapest = new Map()
  for (const v of vehicles || []) {
    if (!v || v.deleted || !(Number(v.price) > 0) || !v.model) continue
    if (own.length && !own.some(b => key(v.brand).includes(b) || b.includes(key(v.brand)))) continue
    const base = String(v.model).replace(/\s*\(?\b20\d{2}\b\)?/, '').trim(), k = key(v.brand) + '|' + key(base), y = Number(v.year) || 0, was = cheapest.get(k)
    if (!was || y > was.y || (y === was.y && Number(v.price) < was.price)) cheapest.set(k, { price: Number(v.price), y, name: carLabel(v.brand, base, '') })
  }
  const list = [...cheapest.values()].sort((a, b) => b.price - a.price)
  if (!list.length) return '🚗 ยังไม่มีราคารถในรายการรุ่น — ใส่ราคาที่หน้าฐานข้อมูลรุ่นรถก่อน'
  const rate = realRates(banks)?.[months]?.rate ?? DEFAULT_RATE
  const cap = ask.monthly || (ask.income ? Math.round(ask.income * AFFORD_PCT / 100) : 0)
  // เงินดาวน์ที่มี (บาท) · ไม่บอก = 20% · ดาวน์อย่างน้อย 5% ของราคา ไฟแนนซ์ถึงจะรับ
  const rows = list.map(r => {
    const down = ask.down ? Math.min(ask.down, r.price) : r.price * 0.2, pct = down / r.price * 100
    return { ...r, down, pct, m: flatMonthly(r.price, pct, months, rate).monthly }
  })
  const ok = rows.filter(r => (!ask.price || r.price <= ask.price) && (!cap || r.m <= cap) && (!ask.down || r.pct >= 5))
  const head = [ask.price && `งบ ${baht(ask.price)}`, ask.income && `รายได้ ${baht(ask.income)}/เดือน`, cap && `ผ่อนไม่เกิน ${baht(cap)}/เดือน${ask.income && !ask.monthly ? ` (${AFFORD_PCT}% ของรายได้)` : ''}`, ask.down && `มีเงินดาวน์ ${baht(ask.down)}`].filter(Boolean).join(' · ')
  const line = r => `• ${r.name} เริ่ม ${baht(r.price)} — ดาวน์ ${baht(r.down)} (${Math.round(r.pct)}%) ผ่อน ${baht(r.m)}/เดือน`
  const foot = `ℹ️ คิดจากรุ่นเริ่มต้น ${ask.down ? '' : 'ดาวน์ 20% '}${months} งวด ดอกเบี้ย ${rate}% · ตัวเลขประมาณการ`
  if (ok.length) return [`🎯 ${head} — ซื้อได้ ${ok.length} รุ่น`, ...ok.slice(0, 10).map(line), foot].join('\n')
  const near = [...rows].sort((a, b) => (cap ? a.m - b.m : a.price - b.price)).slice(0, 2)
  const tips = near.map(r => {
    if (!cap || r.m <= cap) return line(r)
    const need = [20, 25, 30, 35, 40, 50, 60].map(p => ({ p, m: flatMonthly(r.price, p, months, rate).monthly })).find(x => x.p > r.pct && x.m <= cap)
    return line(r) + (need ? `\n   💡 ดาวน์ ${need.p}% (${baht(r.price * need.p / 100)}) จะผ่อน ${baht(need.m)}/เดือน` : '\n   💡 ต้องเพิ่มผู้กู้ร่วมหรือดาวน์มากกว่า 60%')
  })
  return [`🎯 ${head} — ยังไม่มีรุ่นที่ลงตัว ใกล้สุดคือ`, ...tips, foot].join('\n')
}
