// (v1.0.2869) ลูกค้ามีงบ/ผ่อนไหว/เงินดาวน์/เงินเดือนเท่านี้ ซื้อรุ่นไหนได้ → คิดจากราคาในรายการรถ + เรทไฟแนนซ์ที่ตั้งไว้ · ฟังก์ชันล้วน (LINE + LAMI)
import { flatMonthly } from './installment.js'
import { carLabel } from './carLabel.js'
import { programRates, bestProgramRate } from './liveRates.js'
import { realRates, DEFAULT_RATE, AFFORD_PCT } from './payQuestions.js'
import { thaiNumerals } from './thaiNumerals.js'

const baht = n => '฿' + Math.round(n).toLocaleString('en-US')
const MUL = { พัน: 1e3, หมื่น: 1e4, แสน: 1e5, ล้าน: 1e6, k: 1e3 }
const AMT = '(\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?)\\s*(พัน|หมื่น|แสน|ล้าน|k)?'
const amt = m => m ? Math.round(Number(m[1].replace(/,/g, '')) * (MUL[String(m[2] || '').toLowerCase()] || 1)) : 0

const BUY = '(?:จะ|อยาก)?\\s*(?:ออก|ซื้อ|ผ่อน|จัด|กู้|เอา)?\\s*(?:รถ)?\\s*(?:รุ่น)?\\s*', CAR = '([A-Za-z][\\w +-]{1,20}?)', PAY = '(?:ฐาน)?\\s*(?:เงินเดือน|รายได้)\\s*(?:ขั้นต่ำ|ประมาณ|สัก|ต้อง)*\\s*(?:เท่าไหร่|เท่าไร|กี่บาท|เท่าใด)'
const NEED_A = new RegExp(`^${BUY}${CAR}\\s*(?:ต้อง|ควร|จะ)*\\s*(?:มี|ใช้|ได้)?\\s*${PAY}(?:\\s|ถึง|จะ|ผ่าน|ได้|ขึ้นไป)*$`)
const NEED_B = new RegExp(`^(?:ต้อง|ควร)?\\s*(?:มี|ใช้)?\\s*${PAY}\\s*(?:ถึง|จึง)?\\s*(?:จะ)?\\s*${BUY}${CAR}\\s*(?:ได้|ผ่าน|ไหว)*$`)

/** "งบ 8 แสน รุ่นไหนดี" / "ผ่อนไม่เกิน 12000 ได้รุ่นไหน" / "มีเงินดาวน์ 1 แสน ซื้อรุ่นไหนได้" / "เงินเดือน 25000 ซื้อรุ่นไหนได้" → { price, monthly, down, income } · ไม่ใช่ = null */
export function parseBudgetAsk(t = '') {
  const s = thaiNumerals(String(t)).replace(/\s+/g, ' ').trim()
  if (s.length < 8 || s.length > 100) return null
  // (v1.0.2879) "เงินเดือน 25000 ออก S07 ได้ไหม" / "รายได้ 3 หมื่น ผ่อน S05 ไหวไหม" → รุ่นนี้ไหวไหม ต้องดาวน์เท่าไหร่
  { const m = s.match(new RegExp(`(?:เงินเดือน|รายได้|สลิป(?:เงินเดือน)?)\\s*(?:เดือนละ|แค่|ราว|ประมาณ|ที่)?\\s*${AMT}\\s*(?:บาท)?\\s*(?:จะ|อยาก)?\\s*(?:ออก|ซื้อ|ผ่อน|จอง|เอา|กู้)(?:รถ)?\\s*(?:รุ่น)?\\s*([A-Za-z][\\w +-]{1,20}?)\\s*(?:จะ)?(?:ได้|ไหว|ผ่าน)(?:ไหม|มั้ย|ป่าว|หรือเปล่า|รึเปล่า)`, 'i'))
    if (m) { const income = amt([0, m[1], m[2]]); if (income >= 5000) return { income, down: 0, monthly: 0, price: 0, model: m[3].trim() } } }
  // (v1.0.2931) "ซื้อ S07 ต้องมีเงินเดือนเท่าไหร่" → เงินเดือนขั้นต่ำตามเงินดาวน์
  { const m = s.replace(/^ลูกค้า(?:ถามว่า)?\s*/, '').match(NEED_A) || s.match(NEED_B); if (m) return { needFor: m[1].trim(), income: 0, down: 0, monthly: 0, price: 0 } }
  // (v1.0.2893) "เงินเดือน 30000 มีภาระ 8000 ผ่อนได้เท่าไหร่" → วงเงินผ่อนต่อเดือน
  { const m = s.match(new RegExp(`(?:เงินเดือน|รายได้|สลิป(?:เงินเดือน)?)\\s*(?:เดือนละ|แค่|ราว|ประมาณ|ที่)?\\s*${AMT}`)), d = s.match(new RegExp(`(?:ภาระ|หนี้|ผ่อน(?:ของ)?(?:อยู่|อย่างอื่น))\\s*(?:หนี้|อื่น|อยู่|เดิม|เดือนละ|ต่อเดือน|แล้ว)*\\s*${AMT}`))
    if (m && !/ใคร|ลูกค้าคนไหน|พนักงาน/.test(s) && (d || /ผ่อน\s*(?:รถ)?\s*(?:ได้|ไหว)\s*(?:สูงสุด|เดือนละ|ประมาณ)?\s*(?:เท่าไหร่|เท่าไร|กี่บาท|แค่ไหน)/.test(s))) { const income = amt([0, m[1], m[2]]); if (income >= 5000) return { income, down: 0, monthly: 0, price: 0, debt: d ? amt([0, d[1], d[2]]) : 0, capOnly: true } } }
  if (!/ออก\s*รถ\s*(?:อะไร|รุ่นไหน)|(?:รุ่น|คัน|ตัว)\s*(?:ไหน|อะไร|ใด)|ซื้อ\s*(?:อะไร|รถอะไร)\s*ได้|มีรถอะไร|ได้รถอะไร/.test(s) || /ใคร|ลูกค้าคนไหน|กี่คน|ขายดี|ในสต็อก/.test(s)) return null
  const get = w => amt(s.match(new RegExp(`(?:${w})\\s*(?:ไว้|ได้|ไหว|อยู่|แค่|มี|เดือนละ|ไม่เกิน|ราว|ประมาณ|สัก|ที่)*\\s*${AMT}`, 'i')))
  const out = { income: get('เงินเดือน|รายได้|สลิป'), down: get('ดาวน์'), monthly: get('ผ่อน|ค่างวด|งวดละ|งวด|เดือนละ'), price: get('งบ(?:ประมาณ)?|ราคา|ไม่เกิน') }
  if (out.income) out.monthly = out.monthly || 0
  if (out.price && (out.price === out.monthly || out.price === out.down)) out.price = 0
  if (out.income && out.income < 5000) out.income = 0
  if (out.monthly && (out.monthly < 2000 || out.monthly > 200000)) out.monthly = 0
  if (out.down && out.down < 5000) out.down = 0
  if (out.price && out.price < 100000) out.price = 0
  return out.income || out.down || out.monthly || out.price ? out : null
}

/** รายการรุ่นที่ไหว (ราคาเริ่มต้นของแต่ละรุ่นปีล่าสุด) · brands = ยี่ห้อที่ร้านขาย ([] = ทั้งหมด) */
export function budgetText(ask, vehicles = [], { banks = [], brands = [], months = 84, programs = [], today = '' } = {}) {
  if (ask.capOnly) {
    const max = Math.round(ask.income * AFFORD_PCT / 100), left = Math.max(0, max - ask.debt)
    const list = left >= 2000 ? '\n\n' + budgetText({ income: 0, down: 0, price: 0, monthly: left }, vehicles, { banks, brands, months, programs, today }) : ''
    return [`💵 รายได้ ${baht(ask.income)}/เดือน — ผ่อนรถได้ราว ${baht(max)}/เดือน (${AFFORD_PCT}% ของรายได้)`,
      ...(ask.debt ? [`➖ มีภาระเดิม ${baht(ask.debt)}/เดือน: ธนาคารที่นับหนี้เดิมรวมด้วย เหลือราว ${baht(left)}/เดือน`, left < 2000 ? '⚠️ เต็มวงเงินแล้ว — ปิดหนี้เดิมบางก้อน เพิ่มดาวน์ หรือหาผู้กู้ร่วมก่อนยื่น' : ''] : []),
      'ℹ️ เป็นตัวเลขประมาณการ แต่ละธนาคารคิดไม่เท่ากัน'].filter(Boolean).join('\n') + list
  }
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
  // (v1.0.2940) ดอกเบี้ยแยกรุ่น/ดาวน์: แคมเปญไฟแนนซ์ที่ใช้อยู่วันนี้ (รวมที่โยนเอกสารให้ AI อ่าน) หรือเรทที่ตั้งเอง ใช้ตัวที่ต่ำกว่า
  const base = realRates(banks)?.[months]?.rate ?? null, rowsOf = new Map(), used = new Set()
  const rateAt = (name, down) => {
    if (!rowsOf.has(name)) rowsOf.set(name, programRates(programs, { car: name, today }))
    const p = bestProgramRate(rowsOf.get(name), months, down), r = p && (base == null || p.rate <= base) ? p.rate : base ?? DEFAULT_RATE
    used.add(r); return r
  }
  const rateText = () => { const u = [...used].sort((a, b) => a - b); return u.length > 1 ? `${u[0]}–${u[u.length - 1]}% (ตามรุ่น/ดาวน์)` : `${u[0] ?? base ?? DEFAULT_RATE}%` }
  if (ask.needFor) {
    const hit = list.filter(r => key(r.name).includes(key(ask.needFor))).at(-1)
    if (!hit) return `🔍 ไม่พบรุ่น "${ask.needFor}" ในรายการรถ`
    return [`🎯 ${hit.name} (เริ่ม ${baht(hit.price)}) ผ่อน ${months} งวด ต้องมีรายได้ราว`,
      ...[10, 20, 25, 30, 40].map(p => { const m = flatMonthly(hit.price, p, months, rateAt(hit.name, p)).monthly; return `• ดาวน์ ${p}% (${baht(hit.price * p / 100)}) ผ่อน ${baht(m)} → รายได้ ${baht(Math.ceil(m / AFFORD_PCT * 100 / 1000) * 1000)}/เดือน` }),
      `💡 รายได้ไม่ถึง: เพิ่มดาวน์ หรือหาผู้กู้ร่วม · รู้รายได้แล้วพิมพ์: เงินเดือน 30000 ออก ${ask.needFor} ได้ไหม`,
      `ℹ️ คิดค่างวดไม่เกิน ${AFFORD_PCT}% ของรายได้ ยังไม่หักหนี้เดิม · ดอกเบี้ย ${rateText()} · ตัวเลขประมาณการ`].join('\n')
  }
  if (ask.model) {
    const hit = list.filter(r => key(r.name).includes(key(ask.model))).at(-1)
    if (!hit) return `🔍 ไม่พบรุ่น "${ask.model}" ในรายการรถ — ลองพิมพ์: เงินเดือน ${ask.income} ซื้อรุ่นไหนได้`
    const max = Math.round(ask.income * AFFORD_PCT / 100), at = p => flatMonthly(hit.price, p, months, rateAt(hit.name, p)).monthly
    const fit = [10, 15, 20, 25, 30, 35, 40, 50, 60, 70].find(p => at(p) <= max)
    return [`🎯 รายได้ ${baht(ask.income)}/เดือน กับ ${hit.name} (เริ่ม ${baht(hit.price)})`,
      `ผ่อนไหวราว ${baht(max)}/เดือน (${AFFORD_PCT}% ของรายได้)`,
      fit ? `✅ ต้องดาวน์อย่างน้อย ${fit}% (${baht(hit.price * fit / 100)}) ผ่อน ${baht(at(fit))}/เดือน ${months} งวด` : '❌ ดาวน์ 70% ค่างวดก็ยังเกิน — ต้องมีผู้กู้ร่วม หรือดูรุ่นที่ราคาต่ำกว่า',
      ...[...new Set([10, 20, 30, 40])].filter(p => p !== fit).map(p => `• ดาวน์ ${p}% (${baht(hit.price * p / 100)}) ผ่อน ${baht(at(p))}/เดือน ${at(p) <= max ? '✅' : `— รายได้ควรถึง ${baht(Math.ceil(at(p) / AFFORD_PCT * 100 / 1000) * 1000)}`}`),
      ...(fit && fit <= 10 ? [] : [`💡 รายได้ไม่ถึง: เพิ่มดาวน์ หรือหาผู้กู้ร่วม · ดูรุ่นอื่นพิมพ์: เงินเดือน ${ask.income} ซื้อรุ่นไหนได้`]),
      `ℹ️ ดอกเบี้ย ${rateText()} · ตัวเลขประมาณการ ธนาคารแต่ละที่ดูภาระหนี้ไม่เท่ากัน`].join('\n')
  }
  const cap = ask.monthly || (ask.income ? Math.round(ask.income * AFFORD_PCT / 100) : 0)
  // เงินดาวน์ที่มี (บาท) · ไม่บอก = 20% · ดาวน์อย่างน้อย 5% ของราคา ไฟแนนซ์ถึงจะรับ
  const rows = list.map(r => {
    const down = ask.down ? Math.min(ask.down, r.price) : r.price * 0.2, pct = down / r.price * 100
    return { ...r, down, pct, m: flatMonthly(r.price, pct, months, rateAt(r.name, pct)).monthly }
  })
  const ok = rows.filter(r => (!ask.price || r.price <= ask.price) && (!cap || r.m <= cap) && (!ask.down || r.pct >= 5))
  const head = [ask.price && `งบ ${baht(ask.price)}`, ask.income && `รายได้ ${baht(ask.income)}/เดือน`, cap && `ผ่อนไม่เกิน ${baht(cap)}/เดือน${ask.income && !ask.monthly ? ` (${AFFORD_PCT}% ของรายได้)` : ''}`, ask.down && `มีเงินดาวน์ ${baht(ask.down)}`].filter(Boolean).join(' · ')
  const line = r => `• ${r.name} เริ่ม ${baht(r.price)} — ดาวน์ ${baht(r.down)} (${Math.round(r.pct)}%) ผ่อน ${baht(r.m)}/เดือน`
  const foot = `ℹ️ คิดจากรุ่นเริ่มต้น ${ask.down ? '' : 'ดาวน์ 20% '}${months} งวด ดอกเบี้ย ${rateText()} · ตัวเลขประมาณการ`
  if (ok.length) return [`🎯 ${head} — ซื้อได้ ${ok.length} รุ่น`, ...ok.slice(0, 10).map(line), foot].join('\n')
  const near = [...rows].sort((a, b) => (cap ? a.m - b.m : a.price - b.price)).slice(0, 2)
  const tips = near.map(r => {
    if (!cap || r.m <= cap) return line(r)
    const need = [20, 25, 30, 35, 40, 50, 60].map(p => ({ p, m: flatMonthly(r.price, p, months, rateAt(r.name, p)).monthly })).find(x => x.p > r.pct && x.m <= cap)
    return line(r) + (need ? `\n   💡 ดาวน์ ${need.p}% (${baht(r.price * need.p / 100)}) จะผ่อน ${baht(need.m)}/เดือน` : '\n   💡 ต้องเพิ่มผู้กู้ร่วมหรือดาวน์มากกว่า 60%')
  })
  return [`🎯 ${head} — ยังไม่มีรุ่นที่ลงตัว ใกล้สุดคือ`, ...tips, foot].join('\n')
}
