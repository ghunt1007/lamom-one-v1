// (v1.0.2938) 🛡️ ใบเสนอเบี้ยประกัน (ยังไม่ซื้อ) → เก็บราคาจริงแยกรุ่น ถาม "เบี้ยประกัน S07" ได้ทั้งทีม + ข้อความส่งลูกค้า
// เก็บใน insurance_proposals (kind: 'offer') ไม่เก็บชื่อลูกค้า · ฟังก์ชันล้วน ใช้ทั้งเว็บ LINE LAMI
const TYPES = { class1: 'ชั้น 1', class2plus: 'ชั้น 2+', class2: 'ชั้น 2', class3plus: 'ชั้น 3+', class3: 'ชั้น 3', compulsory: 'พ.ร.บ.' }
export const insTypeName = t => TYPES[t] || ''
export function insTypeOf(v = '') {
  const t = String(v || '').toLowerCase().replace(/\s+/g, '')
  return TYPES[t] ? t : /พ\.?ร\.?บ|compul/.test(t) ? 'compulsory' : /2\+|2plus|2พลัส/.test(t) ? 'class2plus' : /3\+|3plus|3พลัส/.test(t) ? 'class3plus' : /3/.test(t) ? 'class3' : /2/.test(t) ? 'class2' : 'class1'
}
const sq = v => String(v || '').toLowerCase().replace(/\((?:19|20|25)\d{2}\)/g, '').replace(/deepal|changan|aion(?=\S)|gac|jaecoo|omoda|[\s\-_.()]+/g, '')
const n0 = n => Number(n || 0).toLocaleString('en-US')
const dmy = d => /^\d{4}-\d{2}-\d{2}/.test(String(d || '')) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${Number(d.slice(0, 4)) + 543}` : ''
export const KEEP_DAYS = 180 // เบี้ยเก่ากว่านี้ไม่เอามาตอบ
const ageOf = (d, today) => Math.round((Date.parse(today) - Date.parse(String(d || '').slice(0, 10))) / 864e5)

export const offerDoc = (x, today) => ({ kind: 'offer', model: x.model || '', year: Number(x.year) || 0, insurer: x.insurer, type: x.type, premium: x.premium, coverAmount: x.coverAmount || 0, repair: x.repair || '', offeredAt: today })
export const sameOffer = (x, o) => o.kind === 'offer' && sq(o.insurer) === sq(x.insurer) && o.type === x.type && sq(o.model) === sq(x.model) && Number(o.year || 0) === Number(x.year || 0) && (o.repair || '') === (x.repair || '') && Number(o.coverAmount || 0) === Number(x.coverAmount || 0)
export const offerLine = x => [`🛡️ ${x.insurer} ${insTypeName(x.type)}`, x.model && `${x.model}${x.year ? ` ปี ${x.year + 543}` : ''}`, `เบี้ย ${n0(x.premium)}`, x.coverAmount > 0 && `ทุน ${n0(x.coverAmount)}`, x.repair && `ซ่อม${x.repair}`].filter(Boolean).join(' · ')

/** ใบเสนอเบี้ยในแฟ้มลูกค้า (insurance.isQuote) → แถวเบี้ยแยกรุ่น (ไม่มีชื่อลูกค้า) */
export const offersFromInsurance = v => v?.isQuote && v.model ? (v.offers || []).filter(o => o?.insurer && o.premium > 0).map(o => ({ model: v.model, year: Number(v.year) || 0, insurer: o.insurer, type: insTypeOf(o.type), premium: o.premium, coverAmount: o.coverAmount || 0, repair: o.repair || '' })) : []

/** ข้อความส่งลูกค้า (เรียงถูกไปแพง) */
export function offerCopy(rows = [], model = '') {
  const l = [...rows].filter(x => x?.premium > 0).sort((a, b) => a.premium - b.premium).slice(0, 6)
  if (!l.length) return ''
  return [`🛡️ เบี้ยประกัน${model || l[0].model ? ` ${model || l[0].model}` : 'รถ'}`, ...l.map(x => `• ${x.insurer} ${insTypeName(x.type)} ${n0(x.premium)} บาท/ปี${x.coverAmount > 0 ? ` · ทุนประกัน ${n0(x.coverAmount)}` : ''}${x.repair ? ` · ซ่อม${x.repair}` : ''}`), 'เบี้ยจริงขึ้นกับผู้ขับและวันที่ทำประกันครับ สนใจเจ้าไหนบอกได้เลย เดี๋ยวเช็กราคาล่าสุดให้ครับ'].join('\n')
}

/** "เบี้ยประกัน S07 เท่าไหร่" · "ประกันชั้น 1 S07 กี่บาท" → { model, type } | null */
export function insOfferAsk(q = '') {
  const s = String(q).trim().replace(/\s+/g, ' ')
  if (s.length > 60 || !/ประกัน|(?<!ดอก)เบี้ย|พ\.?ร\.?บ/.test(s) || !/เบี้ย|ค่า|เท่าไหร่|เท่าไร|กี่บาท|ราคา|เจ้าไหน|บริษัทไหน/.test(s) || /แบต|รับประกัน|ประกันสังคม|หมด|ต่อ(?:ประกัน|อายุ)|เคลม|คอม|กี่ปี|ของคุณ|ใคร/.test(s)) return null
  const m = s.match(/(?:^|[^a-z])((?:deepal|aion|jaecoo|omoda)?\s*(?:[a-z]{1,3}\s?\d{1,2}|hunter|lumin|aion v)[a-z]?)(?![a-z0-9])/i)
  if (!m) { // (v1.0.2970) ไม่บอกรุ่น = เทียบทุกรุ่นที่มีเบี้ยในระบบ · มีคำอื่นปน (ชื่อลูกค้า ฯลฯ) = ไม่ใช่
    if (!/(?<!ดอก)เบี้ย/.test(s) || s.replace(/เบี้ยประกัน|ประกัน(?:ภัย|รถ)?|เบี้ย|รถ|ชั้น\s*(?:\d\s*\+?|หนึ่ง|สอง|สาม)|ขอ|ดู|ตาราง|เทียบ|เจ้าไหน|บริษัทไหน|รุ่นไหน|บริษัท|ไหน|ถูกที่สุด|ถูกสุด|ถูก|ต่ำสุด|ราคา|เท่าไหร่|เท่าไร|กี่บาท|มี|อะไร|บ้าง|แต่ละรุ่น|ทุกรุ่น|ทั้งหมด|ตอนนี้|ปีละ|ต่อปี|พ\.?ร\.?บ\.?|\s/g, '')) return null
  }
  const t = s.match(/ชั้น\s*(\d\s*\+?|หนึ่ง|สอง|สาม)/)
  return { model: m ? m[1].trim() : '', type: t ? insTypeOf(t[1].replace('หนึ่ง', '1').replace('สอง', '2').replace('สาม', '3')) : /พ\.?ร\.?บ/.test(s) ? 'compulsory' : '' }
}

/** (v1.0.2970) ไม่บอกรุ่น → เจ้าที่เบี้ยถูกสุดของแต่ละรุ่น */
function insByModel(type, docs, today) {
  const best = new Map()
  for (const d of (docs || []).filter(x => x && !x.deleted && x.kind === 'offer' && x.premium > 0 && sq(x.model) && (type ? x.type === type : x.type !== 'compulsory') && ageOf(x.offeredAt, today) <= KEEP_DAYS)) { const k = sq(d.model) + '|' + d.type, o = best.get(k); if (!o || d.premium < o.premium) best.set(k, d) }
  const l = [...best.values()].sort((a, b) => String(a.model).localeCompare(String(b.model)) || a.premium - b.premium)
  if (!l.length) return { n: 0, text: '🛡️ ยังไม่มีเบี้ยประกันจากบริษัทไหนในระบบ\n📎 โยนตารางเบี้ยหรือใบเสนอประกันให้ AI อ่าน แล้วถาม "เบี้ยประกัน S07" ได้เลย' }
  return { n: l.length, rows: l, text: [`🛡️ เบี้ยประกัน${type ? insTypeName(type) : ''}ถูกสุดของแต่ละรุ่น`, ...l.slice(0, 12).map(x => `• ${x.model} ${insTypeName(x.type)}: ${x.insurer} ${n0(x.premium)} บาท`), ...(l.length > 12 ? [`…และอีก ${l.length - 12} รายการ`] : []), '👉 ดูทุกเจ้าของรุ่นเดียว: เบี้ยประกัน S07'].join('\n') }
}

export function insOfferAnswer({ model = '', type = '' } = {}, docs = [], today = '') {
  if (!model) return insByModel(type, docs, today)
  const want = sq(model), M = model.toUpperCase()
  const rows = (docs || []).filter(d => d && !d.deleted && d.kind === 'offer' && d.premium > 0 && want && sq(d.model).includes(want) && (!type || d.type === type) && ageOf(d.offeredAt, today) <= KEEP_DAYS)
  // บริษัท+ชั้น+แบบซ่อมเดียวกัน เอาใบล่าสุด
  const last = new Map()
  for (const d of rows.sort((a, b) => String(a.offeredAt).localeCompare(String(b.offeredAt)))) last.set([sq(d.insurer), d.type, d.repair, d.year || ''].join('|'), d)
  const l = [...last.values()].sort((a, b) => a.premium - b.premium)
  if (!l.length) return { n: 0, text: `🛡️ ยังไม่มีเบี้ยประกัน${type ? insTypeName(type) : ''} ${M} ในระบบ\n📎 ได้ใบเสนอเบี้ยจากบริษัทประกันเมื่อไหร่ โยนให้ AI อ่านครั้งเดียว ทั้งทีมถามได้เลย` }
  return { n: l.length, rows: l, text: [`🛡️ เบี้ยประกัน${type ? insTypeName(type) : ''} ${M} (จากใบเสนอจริง)`, ...l.slice(0, 8).map((x, i) => `${i ? '•' : '🥇'} ${x.insurer} ${insTypeName(x.type)} ${n0(x.premium)} บาท${x.year ? ` · ปี ${x.year + 543}` : ''}${x.coverAmount > 0 ? ` · ทุน ${n0(x.coverAmount)}` : ''}${x.repair ? ` · ซ่อม${x.repair}` : ''} · ใบ ${dmy(x.offeredAt)}`), '', '💬 ก๊อปส่งลูกค้าได้เลย', offerCopy(l, M)].join('\n') }
}
