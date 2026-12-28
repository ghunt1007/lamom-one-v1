// (v1.0.1054) ถามค่างวด: "S07 ดาวน์ 20% ผ่อน 60 งวดเท่าไหร่" / "ผ่อน AION V เดือนละเท่าไหร่" / "ราคา 899,000 ดาวน์ 25% 72 งวด"
// → LAMI คิดค่างวดให้ทันที (ดอกเบี้ยคงที่ สูตรเดียวกับหน้าคำนวณสินเชื่อ) ไม่ต้องรอ AI · ฟังก์ชันล้วน ทดสอบได้
import { shortDateTh } from './salesPrograms.js'
import { programRates, bestProgramRate, programRateLines } from './liveRates.js'
import { variantIn } from './variantPick.js'
import { modelKeyAt, findModels } from './modelQuestions.js'
import { flatMonthly } from './installment.js'
import { thaiNumerals } from './thaiNumerals.js'
import { carLabel } from './carLabel.js'
import { custAsk } from './custAsk.js'

export const DEFAULT_RATE = 2.79
const norm = s => String(s || '').toLowerCase().replace(/[\s\-_.]+/g, '')
const pctText = p => Math.round(p * 10) / 10
const baht = n => '฿' + Math.round(n).toLocaleString('en-US')
const INTENT = /ผ่อน|ค่างวด|งวดละ|เดือนละ/

// เช็คเร็ว: ต้องพูดถึงการผ่อน และไม่ใช่ประโยคสั่งบันทึก ("โทรหาสมชายแล้ว สนใจผ่อน 0%")
const LOAN_ASK = /(?:ยอดจัด|จัดไฟแนนซ์|ยอดกู้|กู้)\s*(?:ที่|ยอด)?\s*\d/
// (v1.0.2910) "ราคา 899,000 ดาวน์ 25% 72 งวด" / "S07 ดาวน์ 20% 60 งวด" (ไม่พูดคำว่าผ่อน)
const DOWN_TERM = /ดาวน์\s*\d.*\d\s*งวด|\d\s*งวด.*ดาวน์\s*\d/
export function maybePayQuestion(q) {
  const s = String(q || '')
  return s.length <= 90 && (INTENT.test(s) || !!twoDowns(s) || (DOWN_TERM.test(s) && !/เสนอ|แก้|อนุมัติ|จอง/.test(s)) || (LOAN_ASK.test(s) && /\d\s*(?:งวด|เดือน|ปี)/.test(s))) && !/ค่าไฟ|น้ำมัน|ภาษี|สนใจ|โทร|แล้ว|นัด|จด |บันทึก|ลูกค้า|ลีด|ใคร|ไม่ผ่าน|ค้างชำระ|พนักงาน|เงินกู้|เบิก/.test(s)
}

// (v1.0.2922) "ดาวน์ 15 กับ 25" → เทียบสองแบบ (เดิมคิดให้แบบแรกแบบเดียว)
export function twoDowns(q) {
  const m = String(q || '').match(/ดาวน์\s*(\d{1,2})\s*%?\s*(?:กับ|และ|หรือ|เทียบ(?:กับ)?|vs\.?|[,/&]|\s)\s*(?:ดาวน์\s*)?(\d{1,2})\s*(?:%|เปอร์(?:เซ็นต์)?)?(?!\s*(?:\d|งวด|เดือน|ปี|แสน|หมื่น|พัน|ล้าน|บาท|k|,\d))(?:\s*(?:กับ|และ|หรือ|[,/&])\s*(\d{1,2})\s*%?(?!\s*(?:\d|งวด|เดือน|ปี|แสน|หมื่น|พัน|ล้าน|บาท|k)))?/i)
  const list = m ? [...new Set(m.slice(1).filter(Boolean).map(Number))].filter(n => n >= 5 && n <= 60).sort((a, b) => a - b) : []
  return list.length > 1 ? list : null
}

const num = s => Number(String(s).replace(/,/g, ''))

export function parsePaySpec(q, vehicles = []) {
  if (!maybePayQuestion(q)) return null
  const s = thaiNumerals(String(q).trim()).replace(/[?？]+$/, '').replace(/(เดือนละ|งวดละ|ผ่อน(?:ได้|ไหว|แค่)?|ไม่เกิน)\s*หมื่น(?!\s*\d)/, '$1 10000 ')
    .replace(/(ดาวน์(?:ได้|ไหว|แค่|ประมาณ|สัก|ราว|\s)*)(แสน|หมื่น)(?:นึง|หนึ่ง|เดียว)?(?!\s*(?:ห้า|สอง|สาม|สี่|หก|เจ็ด|แปด|เก้า|กว่า|ครึ่ง|\d))/, (_, d, u) => `${d.trim()} 1${u} `) // (v1.0.2962) "ดาวน์แสน" = 1 แสน
  const n = norm(s)
  // เงื่อนไขที่พิมพ์มา
  const mm = s.match(/(?<![A-Za-z\d])(\d{2,3})\s*(?:งวด|เดือน)/), yy = s.match(/(?<![A-Za-z\d])(\d)\s*ปี/) // (v1.0.1477) "S07 เดือนละ" ไม่ใช่ 7 เดือน
  const months = mm ? +mm[1] : yy ? +yy[1] * 12 : null
  if (months != null && (months < 12 || months > 120)) return null
  const rm = s.match(/ดอก(?:เบี้ย)?\s*(\d{1,2}(?:\.\d+)?)\s*%?/) || s.match(/ผ่อน\s*(0)\s*%/)
  const rate = rm ? +rm[1] : null
  const dp = s.match(/ดาวน์(?:ได้|ไหว|ไว้|แค่|ประมาณ|สัก|ราว|ๆ|\s)*(\d{1,2}(?:\.\d+)?)\s*%/)
    || s.match(/ดาวน์(?:แค่|ประมาณ|สัก|ราว|\s)*([1-5]\d|5)(?!\d|[.,]\d|\s*(?:%|แสน|หมื่น|ล้าน|พัน|k|บาท|งวด|เดือน|ปี))/i) // (v1.0.2922) "ดาวน์ 15 60 งวด" = 15%
  const dl = s.match(/ดาวน์(?:ได้|ไหว|ไว้|แค่|ประมาณ|สัก|ราว|ๆ|\s)*(\d+(?:\.\d+)?)\s*(แสน|หมื่น|ล้าน|k|K)(?![A-Za-z])/) // (v1.0.2019) + 150k
  const da = s.match(/ดาวน์(?:ได้|ไหว|ไว้|แค่|ประมาณ|สัก|ราว|ๆ|\s)*(\d{1,3}(?:,\d{3})+|\d{4,8})(?!\s*%)/)
  const downAmt = dl ? +dl[1] * { แสน: 1e5, หมื่น: 1e4, ล้าน: 1e6, k: 1e3, K: 1e3 }[dl[2]] : da ? num(da[1]) : null
  // ราคา: ตัวเลขที่พิมพ์มา (ไม่ใช่ตัวเลขหลังคำว่าดาวน์) หรือราคาจากฐานข้อมูลรุ่นรถ
  // (v1.0.2869) "ลด 50000" หักจากราคาก่อนคิด (เดิมไม่หัก ค่างวดสูงเกินจริง) · "ไม่มีดาวน์/ฟรีดาวน์" = 0%
  const dcM = s.match(/(?:ส่วนลด|ลด)\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(หมื่น|แสน|พัน|k)?(?!\s*%)/i)
  const cut = dcM ? Math.round(num(dcM[1]) * ({ พัน: 1e3, หมื่น: 1e4, แสน: 1e5, k: 1e3 }[String(dcM[2] || '').toLowerCase()] || 1)) : 0
  const noDown = !dp && downAmt == null && /(?:ไม่มี|ไม่ต้อง|ไม่|ฟรี)\s*(?:เงิน)?\s*ดาวน์|ดาวน์\s*0(?!\d)/.test(s)
    || (!dp && downAmt == null && LOAN_ASK.test(s)) // (v1.0.2880) "ยอดจัด 800000 60 งวด" = หักดาวน์แล้ว (เดิมหักดาวน์ซ้ำ)
  const downs = twoDowns(s)
  const rest = s.replace(/ดาวน์(?:ได้|ไหว|ไว้|แค่|ประมาณ|สัก|ราว|ๆ|\s)*[\d,.]+\s*(?:แสน|หมื่น|ล้าน|%|k(?![A-Za-z]))?/i, ' ').replace(dcM ? dcM[0] : '\u0000', ' ')
  const pl = rest.match(/(\d+(?:\.\d+)?)\s*ล้าน/) || LOAN_ASK.test(s) && rest.match(/(\d+(?:\.\d+)?)\s*(แสน)/), pa = rest.match(/(\d{1,3}(?:,\d{3})+|\d{6,8})/)
  let price = pl ? Math.round(+pl[1] * (pl[2] ? 1e5 : 1e6)) : pa ? num(pa[1]) : null
  let car = ''
  if (!price || price < 100000) {
    price = null
    const list = vehicles.filter(v => v && Number(v.price) > 0 && v.model)
    const names = [...new Set(list.map(v => String(v.model).trim()))].sort((a, b) => b.length - a.length)
    let hits = names.filter(m => norm(m).length >= 2 && n.includes(norm(m)))
    if (!hits.length) hits = names.filter(m => m.split(/\s+/).some(w => w.length >= 2 && /\d/.test(w) && !/^\(/.test(w) && modelKeyAt(n, norm(w)) >= 0))
    if (!hits.length) hits = findModels(s, vehicles).slice(0, 1) // (v1.0.2895) "Jaecoo 6"
    if (!hits.length) return null
    // ชื่อรุ่นตรงหลายรุ่นปี (เช่น "S07 (2024)" กับ "S07 (2026)") → ใช้รุ่นปีล่าสุด
    const yearOf = m => Math.max(...list.filter(v => String(v.model).trim() === m).map(v => Number(v.year) || 0))
    const model = hits.sort((x, y) => yearOf(y) - yearOf(x) || y.length - x.length)[0]
    const variants = list.filter(v => String(v.model).trim() === model).sort((a, b) => a.price - b.price)
    // พิมพ์ชื่อรุ่นย่อยมาด้วยก็ใช้รุ่นย่อยนั้น ไม่งั้นใช้รุ่นเริ่มต้น (ราคาต่ำสุด)
    const v = variantIn(s, variants) || variants[0]
    price = Number(v.price)
    car = carLabel(v.brand, v.model, v.variant) + (variants.length > 1 && v === variants[0] && !variantIn(s, variants) ? ' (รุ่นเริ่มต้น)' : '')
  }
  const discount = cut >= 500 && cut < price * 0.5 ? cut : 0
  if (discount) price -= discount
  if (downAmt != null && downAmt >= price) return null
  // (v1.0.2910) "S05 ผ่อน 10000 ต้องดาวน์เท่าไหร่" → คิดย้อนจากค่างวดที่ลูกค้าไหว
  const wm = downAmt == null && !dp && /ดาวน์\s*(?:สัก|ประมาณ|ขั้นต่ำ|อย่างน้อย)?\s*(?:เท่าไหร่|เท่าไร|กี่)/.test(s) ? s.match(/(?:ผ่อน|งวดละ|เดือนละ|ค่างวด)\s*(?:ได้|ไหว|ให้ได้|แค่|ไม่เกิน|ราว|ประมาณ|สัก|เดือนละ|งวดละ)*\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(หมื่น|พัน|k)?(?![\d,.]|\s*(?:งวด|เดือน|ปี|%))/i) : null
  const wantMonthly = wm ? Math.round(num(wm[1]) * ({ หมื่น: 1e4, พัน: 1e3, k: 1e3 }[String(wm[2] || '').toLowerCase()] || 1)) : 0
  if (downs) return { price, car, months, rate, ...(discount ? { discount } : {}), downPct: null, downs }
  return { price, car, months, rate, ...(wantMonthly >= 2000 && wantMonthly < price / 6 ? { wantMonthly } : {}), ...(!car && noDown && LOAN_ASK.test(s) ? { loanOnly: true } : {}), ...(discount ? { discount } : {}), downPct: noDown ? 0 : dp ? +dp[1] : downAmt != null ? Math.round(downAmt / price * 1e8) / 1e6 : null } // (v1.0.2914) เก็บละเอียด ให้ยอดดาวน์ตรงกับที่พิมพ์
}

// (v1.0.1284) อัตราต่ำสุดของแต่ละระยะผ่อน จากเรทไฟแนนซ์จริงที่ตั้งในหน้าคำนวณค่างวด (finance_banks) — ไม่มี = null
export function realRates(banks = []) {
  const out = {}
  for (const b of banks || []) {
    if (!b || b.deleted) continue
    for (const [m, r] of Object.entries(b.rates || {})) {
      const v = Number(r)
      if ((v > 0 || (b.fromProgram && v === 0)) && (!out[m] || v < out[m].rate)) out[m] = { rate: v, name: String(b.name || '').trim() }
    }
  }
  return Object.keys(out).length ? out : null
}
// (v1.0.1507) "ดอกเบี้ยไฟแนนซ์เท่าไหร่" / "ไฟแนนซ์ไหนดอกถูกสุด" / "เรทไฟแนนซ์ตอนนี้" → ตารางเรทจริงที่ตั้งไว้
export function isRateQuestion(q) {
  if (/^(?:คุณ\s*)?[ก-๙]{2,20}?\s*(?:บอก|บ่น|ว่า|แจ้ง)/.test(String(q || '').trim()) && !/^(?:ช่วย|ขอ|ลูกค้า)?\s*บอก/.test(String(q || '').trim())) return false // (v1.0.2922) "มานะบอกว่าดอกแพง" = เล่าเรื่องลูกค้า
  if (custAsk(q)?.topic === 'loan') return false // (v1.0.2874) "วิภาได้ดอกเบี้ยเท่าไหร่" = ถามของลูกค้าคนนี้
  const s = String(q || '')
  return s.length <= 70 && /ดอกเบี้ย|ดอก\s*(?:ถูก|ต่ำ|แพง|สูง)|เรท\s*(?:ไฟแนนซ์|ดอก|แบงค์|แบงก์|ธนาคาร)|อัตรา\s*ดอก/.test(s) && !/\d\s*(?:งวด|เดือน|%)|ดาวน์|ค่างวด|ผ่อน\s*(?:เดือนละ|งวดละ)|ตั้ง|แก้|เปลี่ยน|บันทึก|พิเศษ|โปร|แคมเปญ|ดอกเบี้ย\s*0/.test(s)
}
export function ratesAnswer(banks = [], programs = [], { q = '', today = '' } = {}) {
  // (v1.0.2940) เรทจากตารางดอกเบี้ย/แคมเปญที่โยนให้ AI อ่าน ขึ้นก่อนเรทที่พิมพ์เอง
  const car = (String(q).match(/[A-Za-z][A-Za-z0-9+ -]*\d[A-Za-z0-9+]*|hunter|lumin/i) || [''])[0].trim()
  const every = programRates(programs, { today }), rows = car ? programRates(programs, { car, today }) : every
  const live = rows.length ? [`🏦 ดอกเบี้ยจากแคมเปญที่ใช้อยู่ตอนนี้${car ? ` · ${car.toUpperCase()}` : ''} (คงที่ต่อปี)`, ...programRateLines(rows), (b => `🏅 ถูกสุด: ${b.name} ${b.rate}%${b.months ? ` ${b.months} งวด` : ''}${b.down ? ` ดาวน์ ${b.down}% ขึ้นไป` : ''}`)([...rows].sort((a, b) => a.rate - b.rate || a.down - b.down)[0])].join('\n') : ''
  const list = (banks || []).filter(b => b && !b.deleted && Object.values(b.rates || {}).some(v => Number(v) > 0))
  if (!list.length && live) return live
  if (!list.length && every.length) return `🏦 ยังไม่มีดอกเบี้ยพิเศษของ ${car.toUpperCase()} ที่ใช้ได้วันนี้\nรุ่นอื่นที่มี:\n${programRateLines(every, 5).join('\n')}`
  if (!list.length) return '🏦 ยังไม่ได้ตั้งเรทดอกเบี้ยไฟแนนซ์จริงในระบบ — ถ่ายรูปตารางดอกเบี้ยโยนให้ AI อ่านแล้วกดบันทึก หรือตั้งเองที่หน้าคำนวณค่างวด (✏️ ตั้งอัตราดอกเบี้ย) แล้ว LAMI จะตอบจากเรทจริง'
  const terms = [...new Set(list.flatMap(b => Object.keys(b.rates || {}).filter(m => Number(b.rates[m]) > 0)))].map(Number).sort((a, b) => a - b)
  const best = realRates(list)
  const pct = v => `${Math.round(Number(v) * 100) / 100}%`
  return (live ? live + '\n\n' : '') + ['🏦 เรทดอกเบี้ยไฟแนนซ์ (flat ต่อปี · ตามที่ตั้งไว้ในหน้าคำนวณค่างวด)',
    ...list.map(b => `• ${String(b.name || 'ไม่ระบุชื่อ').trim()} — ` + terms.filter(m => Number(b.rates[m]) > 0).map(m => `${m} งวด ${pct(b.rates[m])}`).join(' · ')),
    best ? '🏅 ถูกสุด: ' + terms.filter(m => best[m]).map(m => `${m} งวด ${pct(best[m].rate)} (${best[m].name})`).join(' · ') : ''].filter(Boolean).join('\n')
}
// ใส่อัตราจริงลง spec (เฉพาะเมื่อผู้ใช้ไม่ได้พิมพ์ดอกเบี้ยเอง) — ใช้ตอนโหลดคำตอบ
export function withRealRates(spec, banks, programs = [], today = '') {
  if (!spec || spec.rate != null) return spec
  const real = realRates(banks), prog = programRates(programs, { car: spec.car || '', today }) // (v1.0.2940) + เรทจากแคมเปญที่ใช้กับรุ่นนี้วันนี้
  return real || prog.length ? { ...spec, ...(real ? { real } : {}), ...(prog.length ? { prog } : {}) } : spec
}
// เรทต่ำสุดที่ใช้ได้กับดาวน์นี้ · ไม่ระบุดาวน์ = ไม่ใช้เรทที่บังคับดาวน์ขั้นต่ำ
const pickRate = (spec, m, down) => {
  const b = spec.real?.[m] || null, p = bestProgramRate(spec.prog, m, down ?? spec.downPct ?? 0)
  return p && (!b || p.rate <= b.rate) ? p : b
}
const rateOf = (spec, m, down) => spec.rate ?? pickRate(spec, m, down)?.rate ?? DEFAULT_RATE
const rateNote = (spec, months, down) => {
  if (spec.rate != null) return `ดอกเบี้ยคงที่ ${spec.rate}% ต่อปี`
  const hit = months.map(m => pickRate(spec, m, down))
  if (hit.some(Boolean)) {
    const p = hit.filter(r => r && 'until' in r), low = p.length ? Math.max(...p.map(r => r.down)) : 0
    const src = p.length ? `ดอกเบี้ยต่ำสุดจากแคมเปญ${p.length < hit.filter(Boolean).length ? '/เรทที่ตั้งไว้' : 'ที่ใช้อยู่'} (${[...new Set(p.map(r => r.name))].slice(0, 3).join(', ')}${low ? ` · ดาวน์ ${low}% ขึ้นไป` : ''}${p.some(r => r.until) ? ` · ถึง ${shortDateTh(p.map(r => r.until).filter(Boolean).sort()[0])}` : ''}) ` : 'ดอกเบี้ยต่ำสุดจากเรทไฟแนนซ์ที่ตั้งไว้ '
    return src + months.map((m, i) => `${m} งวด ${rateOf(spec, m, down)}%${hit[i] ? '' : '*'}`).join(' · ') + (hit.some(r => !r) ? ` (*ไม่มีเรท สมมติ ${DEFAULT_RATE}%)` : '')
  }
  return `สมมติดอกเบี้ยคงที่ ${DEFAULT_RATE}% ต่อปี`
}

export function payAnswer(spec) {
  const head = `🧮 ${spec.car ? spec.car + ' · ' : ''}${spec.loanOnly ? 'ยอดจัด' : 'ราคา'} ${spec.discount ? `${baht(spec.price + spec.discount)} ลด ${baht(spec.discount)} = ` : ''}${baht(spec.price)}`
  const lines = [head]
  const monthsList = spec.months ? [spec.months] : [48, 60, 72, 84]
  if (spec.wantMonthly) {
    lines.push(`🎯 ให้ค่างวดไม่เกิน ${baht(spec.wantMonthly)}/เดือน ต้องดาวน์`)
    for (const m of monthsList) {
      // (v1.0.2940) เรทที่บังคับดาวน์ขั้นต่ำ ใช้ได้เมื่อวางดาวน์ถึงเกณฑ์ (ต้องวางเท่าเกณฑ์ถ้าคิดแล้วน้อยกว่า)
      const need = r => Math.ceil((spec.price - spec.wantMonthly * m / (1 + r / 100 * m / 12)) / 100) * 100
      const down = Math.min(need(rateOf(spec, m, 0)), ...(spec.prog || []).filter(x => x.down > 0 && (!x.months || x.months === m)).map(x => Math.max(need(x.rate), Math.round(spec.price * x.down / 100))))
      lines.push(down <= 0 ? `• ${m} งวด → ไม่ต้องดาวน์ก็ได้` : `• ${m} งวด → ${baht(down)} (${Math.round(down / spec.price * 1000) / 10}%)`)
    }
    lines.push(`ℹ️ ประมาณการ ${rateNote(spec, monthsList, 100)}`)
    return lines.join('\n')
  }
  const downs = spec.downs || (spec.downPct != null ? [spec.downPct] : spec.months ? [10, 15, 20, 25, 30] : [15, 20, 25])
  if (downs.length === 1) {
    const d = flatMonthly(spec.price, downs[0], monthsList[0], rateOf(spec, monthsList[0], downs[0]))
    if (!spec.loanOnly) lines.push(`ดาวน์ ${pctText(downs[0])}% = ${baht(d.down)} · ยอดจัด ${baht(d.loan)}`)
    monthsList.forEach(m => lines.push(`• ${m} งวด → ${baht(flatMonthly(spec.price, downs[0], m, rateOf(spec, m, downs[0])).monthly)}/เดือน`))
  } else {
    downs.forEach(p => {
      const d = flatMonthly(spec.price, p, monthsList[0], rateOf(spec, monthsList[0], p))
      lines.push(`• ดาวน์ ${p}% (${baht(d.down)}) → ` + monthsList.map(m => `${monthsList.length > 1 ? m + ' งวด ' : ''}${baht(flatMonthly(spec.price, p, m, rateOf(spec, m, p)).monthly)}`).join(' · ') + (monthsList.length > 1 ? '' : `/เดือน (${monthsList[0]} งวด)`))
    })
  }
  if (spec.downs) {
    const m = spec.months || 60, a = flatMonthly(spec.price, downs[0], m, rateOf(spec, m, downs[0])), b = flatMonthly(spec.price, downs[downs.length - 1], m, rateOf(spec, m, downs[downs.length - 1]))
    lines.push(`⚖️ ดาวน์ ${downs[downs.length - 1]}% จ่ายก้อนแรกเพิ่ม ${baht(b.down - a.down)} แต่ผ่อนลดเดือนละ ${baht(a.monthly - b.monthly)} (${m} งวด)`)
  }
  lines.push(`ℹ️ ประมาณการ ${rateNote(spec, monthsList, Math.max(...downs))}${spec.rate == null && !spec.real && !spec.prog ? ' (ร้านยังไม่ได้ตั้งเรทจริง · พิมพ์ "ดอก 2.5" เพื่อเปลี่ยน · ตั้งเรทได้ที่หน้าคำนวณค่างวด)' : ''} · อัตราจริงขึ้นกับไฟแนนซ์อนุมัติ`)
  return lines.join('\n')
}

// (v1.0.2157) ค่าที่ใช้กับ 📺 โชว์ลูกค้า (showCustomer.modelShowCard)
export function payShowArgs(spec) {
  const term = spec.months || 60
  return { title: spec.car ? spec.car.replace(' (รุ่นเริ่มต้น)', '') : '', price: spec.price, downPct: spec.downPct ?? 20, term, rate: spec.rate ?? pickRate(spec, term, spec.downPct ?? 20)?.rate ?? null } // ไม่มีเรทจริง = ไม่โชว์ค่างวดให้ลูกค้า
}

// (v1.0.1057) ข้อความสำหรับส่งให้ลูกค้า (LINE/แชต) — ตัวเลขชุดเดียวกับคำตอบ ไม่มีคำแนะนำภายใน
export function payCustomerText(spec) {
  const body = payAnswer(spec).split('\n').filter(l => !l.startsWith('ℹ️'))
  body[0] = `ตารางผ่อนเบื้องต้น ${spec.car ? spec.car.replace(' (รุ่นเริ่มต้น)', '') + ' ' : ''}${spec.loanOnly ? 'ยอดจัด' : 'ราคา'} ${spec.discount ? `${baht(spec.price + spec.discount)} ลด ${baht(spec.discount)} เหลือ ` : ''}${baht(spec.price)}`
  const months = spec.months ? [spec.months] : [48, 60, 72, 84]
  const rt = [...new Set(months.flatMap(m => (spec.wantMonthly ? [100] : spec.downs || (spec.downPct != null ? [spec.downPct] : spec.months ? [10, 15, 20, 25, 30] : [15, 20, 25])).map(d => rateOf(spec, m, d))))].sort((a, b) => a - b)
  const guess = spec.rate == null && !spec.real && !spec.prog ? ' (อัตราสมมติ)' : ' (คงที่)'
  return [...body, `*ตัวเลขประมาณการ ดอกเบี้ย ${rt.length === 1 ? rt[0] + '%' : rt[0] + '–' + rt[rt.length - 1] + '%'} ต่อปี${guess} ค่างวดจริงขึ้นกับการอนุมัติของไฟแนนซ์`, 'สนใจนัดดูรถหรือทดลองขับ แจ้งได้เลย 🙏'].join('\n')
}

// ปุ่มถามต่อ: ลองเงื่อนไขอื่นในแตะเดียว
export function payFollowUps(spec) {
  const base = spec.car ? spec.car.replace(' (รุ่นเริ่มต้น)', '') : `ราคา ${spec.price}`
  const out = []
  if (spec.downPct == null || spec.months == null) out.push(`ผ่อน ${base} ดาวน์ ${pctText(spec.downPct ?? 25)}% ${spec.months ?? 72} งวด`)
  else {
    if (spec.downPct < 30) out.push(`ผ่อน ${base} ดาวน์ ${Math.min(50, Math.round(spec.downPct) + 5)}% ${spec.months} งวด`)
    if (spec.months < 84) out.push(`ผ่อน ${base} ดาวน์ ${pctText(spec.downPct)}% ${spec.months + 12} งวด`)
  }
  return out
}

// (v1.0.1062) ลิงก์ไปหน้าคำนวณสินเชื่อพร้อมเงื่อนไขเดียวกับคำตอบ (รุ่น ราคา ดาวน์ งวด)
export function loanCalcQuery(spec) {
  const p = new URLSearchParams()
  if (spec.car) p.set('model', spec.car.replace(' (รุ่นเริ่มต้น)', ''))
  p.set('price', String(Math.round(spec.price)))
  if (spec.downPct != null) p.set('down', String(Math.round(spec.downPct)))
  if (spec.months != null) p.set('term', String(spec.months))
  return p.toString()
}

// (v1.0.2022) ค่างวดของลูกค้าคนนี้ (รุ่นจากที่ลูกค้าสนใจ) — คืน { q: ชื่อ, rest: ดาวน์/งวด ที่พิมพ์มา }
export function parsePayCustomer(t = '') {
  const s = String(t).trim().replace(/\s*(?:ครับ|ค่ะ|คะ|(?<!มา|ถา|[ชธฒต])นะ)$/, '').replace(/^ลูกค้า\s*/, '')
  let m = s.match(/^(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(?:จะ)?(?:ผ่อน|ค่างวด)(?!ได้|ไม่|ผ่าน)(.*)$/)
  // (v1.0.2911) "วิภาดาวน์ได้แสนนึง ผ่อนเท่าไหร่" (บอกดาวน์ก่อนผ่อน)
  if (!m) { const d = s.match(/^(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(?:มี|จะ|ขอ|วาง|อยาก)*\s*(?:เงิน)?(ดาวน์(?:ได้|ไหว|ไว้|แค่|ประมาณ|สัก|ราว|ๆ|\s)*[\d,.]+\s*(?:แสน|หมื่น|ล้าน|%)?.*?)\s*(?:ต้อง|จะ)?(?:ผ่อน|ค่างวด|งวด(?=ละ|\s*เท่า))(.*)$/); if (d) m = [d[0], d[1], `${d[2]} ${d[3]}`] }
  if (!m) m = s.match(/^(?:คิด)?(?:ผ่อน|ค่างวด)(?:ของ|ให้)?\s*(?:คุณ\s*)?([^\s\d]{2,20})(?:\s+(.*))?$/)
  if (!m) return null
  const q = m[1]
  if (/^(?:ใคร|มีใคร|ที่|คนไหน|ลูกค้า|ผม|ฉัน|หนู|เรา|ถ้า|รถ|ราคา|ดาวน์|งวด|ต้อง|จะ|ยัง|อยาก|เดือน|ค่า|คิด|ช่วย|ขอ|ลอง|ถาม|กี่|ไฟแนนซ์|ธนาคาร|ดอก|เรท|โปร|เท่า|กี่|ไม่|ได้|หมด|ครบ)/.test(q) || /เดือน|งวด|ดาวน์|ละ$|ไหร่|ไร$/.test(q)) return null
  if (/[A-Za-z]/.test(q) && /\d|^(?:BYD|MG|AION|DEEPAL|NETA|ORA|GWM|ZEEKR|TESLA|ATTO|DOLPHIN|SEAL)/i.test(q)) return null
  const rest = String(m[2] || '').replace(/เดือนละ|เท่าไหร่|เท่าไร|กี่บาท|ต่อเดือน|ไหม|มั้ย|ยังไง|[?？]/g, ' ').replace(/\s+/g, ' ').trim()
  // (v1.0.2923) "วิภาผ่อนได้เดือนละ 8000" = คิดย้อนว่าต้องดาวน์เท่าไหร่
  const can = rest.match(/^(?:ได้|ไหว|แค่|ไม่เกิน|ประมาณ|ราว|\s)*([\d,]{4,7}|(?:\d(?:\.\d+)?)?\s*หมื่น)\s*(?:บาท|ได้|ไหว|(?:ต้อง|ควร)?\s*(?:วาง)?ดาวน์|\s)*$/)
  if (can) return { q, rest: `ผ่อนได้ ${/^\s*หมื่น/.test(can[1]) ? '10000' : can[1].trim()} ต้องดาวน์เท่าไหร่` }
  return { q, rest }
}

// (v1.0.2087) ผ่อนไหวไหม — เทียบค่างวดกับรายได้ลูกค้า (ไฟแนนซ์ส่วนใหญ่ให้ค่างวดไม่เกิน ~40% ของรายได้)
// income = รายได้/เดือน ที่บันทึกในข้อมูลลูกค้า · ไม่มีรายได้ = '' · ใช้ดาวน์/งวดที่ถาม (ไม่ระบุ = ดาวน์ 20% 84 งวด)
export const AFFORD_PCT = 40
export function affordLine(spec, income, debt = 0) {
  const inc = Number(income) || 0, owe = Math.max(0, Math.round(Number(debt) || 0)) // (v1.0.2923) ภาระผ่อนเดิมต่อเดือน
  if (!spec || !spec.price || inc <= 0) return ''
  const cap = Math.max(0, Math.round(inc * AFFORD_PCT / 100) - owe)
  const down = spec.downPct != null ? spec.downPct : 20
  const months = spec.months || 84
  const m = flatMonthly(spec.price, down, months, rateOf(spec, months, down)).monthly
  const pct = Math.round(m / inc * 100)
  const head = `💵 รายได้ลูกค้า ${baht(inc)}/เดือน · ผ่อนไหวราว ${baht(cap)} (${AFFORD_PCT}%${owe ? ` หักที่ผ่อนอยู่เดิม ${baht(owe)}` : ''})`
  if (spec.wantMonthly) return `${head}\n${spec.wantMonthly <= cap ? `✅ ผ่อน ${baht(spec.wantMonthly)} อยู่ในเกณฑ์ที่ไฟแนนซ์ส่วนใหญ่รับได้` : `⚠️ ผ่อน ${baht(spec.wantMonthly)} เกินเกณฑ์ อาจต้องมีผู้ค้ำหรือกู้ร่วม`}`
  if (m <= cap) return `${head}\n✅ ดาวน์ ${pctText(down)}% ${months} งวด ${baht(m)} = ${pct}% ของรายได้ — ผ่อนไหว`
  const alt = [25, 30, 35, 40, 50].filter(d => d > down).map(d => ({ d, m: flatMonthly(spec.price, d, 84, rateOf(spec, 84, d)).monthly })).find(x => x.m <= cap)
  return `${head}\n⚠️ ดาวน์ ${pctText(down)}% ${months} งวด ${baht(m)} = ${pct}% ของรายได้${owe ? ` (รวมภาระเดิม ${Math.round((m + owe) / inc * 100)}%)` : ''} — สูงไป` +
    (alt ? `\n💡 ลองดาวน์ ${alt.d}% 84 งวด = ${baht(alt.m)}/เดือน` : '\n💡 เกินรายได้มาก — ลองรุ่นราคาต่ำลง หรือเพิ่มผู้กู้ร่วม/คนค้ำ')
}

// (v1.0.2098) ดอกเบี้ยที่ใช้คิดของ spec นี้ (สำหรับเปิดใบยื่นไฟแนนซ์จาก LINE)
export const realSpecRate = (spec, m, down) => spec.rate ?? pickRate(spec, m, down)?.rate ?? null // (v1.0.3274) ไม่มีเรทจริง = null

// (v1.0.3218) "ค่างวดเท่าไหร่" (ไม่บอกรุ่น) → ตารางค่างวดทุกรุ่นในแคตตาล็อก ดาวน์ 25% 60 งวด (เดิมไม่ตอบ)
export const isGenericPayAsk = q => /^(?:ค่างวด|ผ่อน|งวดละ)\s*(?:รถ)?\s*(?:เดือนละ|ต่อเดือน|งวดละ)?\s*(?:ประมาณ|ราวๆ?)?\s*(?:เท่าไหร่|เท่าไร|กี่บาท|ยังไง|เท่าไหร่บ้าง)\s*(?:ครับ|คะ|ค่ะ)?\s*[?？]*$/.test(String(q || '').trim())
export function payOverview(vehicles = [], withRates = s => s, { down = 25, months = 60, brands = [] } = {}) {
  const best = new Map()
  let list = vehicles.filter(v => v && v.model && Number(v.price) > 0)
  const own = list.filter(v => brands.some(b => String(v.brand || '').toLowerCase().includes(b))) // เฉพาะยี่ห้อที่ร้านขาย (ถ้ามี)
  if (own.length) list = own
  const label = v => { const m = String(v.model).trim(), b = String(v.brand || '').trim(); return !own.length || !b || b.toLowerCase().split(/\s+/).some(w => m.toLowerCase().startsWith(w)) ? m : `${b.toUpperCase()} ${m}` }
  list.forEach(v => { const k = label(v); if (!best.has(k) || Number(v.price) < best.get(k)) best.set(k, Number(v.price)) })
  const rows = []
  for (const [model, price] of [...best.entries()].sort((a, b) => a[1] - b[1])) {
    const sp = withRates({ price, car: model, downPct: down, months, rate: null })
    if (!sp) continue
    rows.push({ model, price, monthly: flatMonthly(price, down, months, rateOf(sp, months, down)).monthly })
  }
  if (!rows.length) return '🧮 ยังไม่มีราคารถในแคตตาล็อก — ถามแบบใส่ราคา เช่น "ราคา 899,000 ดาวน์ 25% 60 งวด"'
  return [`🧮 ค่างวดโดยประมาณ ดาวน์ ${down}% ${months} งวด (ราคาเริ่มต้นแต่ละรุ่น)`, ...rows.slice(0, 20).map(r => `• ${r.model} ${baht(r.price)} → ${baht(r.monthly)}/เดือน`),
    rows.length > 20 ? `… อีก ${rows.length - 20} รุ่น` : '', '💡 ถามเจาะรุ่นได้ เช่น "ผ่อน ' + rows[0].model + ' ดาวน์ 20% 72 งวด"'].filter(Boolean).join('\n')
}
