// (v1.0.2916) ❓ คำตอบของร้าน — คำถามที่ลูกค้าถามบ่อยแต่ระบบเดาแทนร้านไม่ได้ (คืนเงินจองไหม · รับเทิร์นไหม · ป้ายแดงใช้ได้กี่วัน)
// เจ้าของ/ผู้จัดการตอบครั้งเดียว (หน้า Knowledge Base หรือพิมพ์ "สอน: คำถาม = คำตอบ" ใน LINE/LAMI) → เก็บใน kb_articles
// แล้วทุกคนในทีมถามได้คำตอบเดียวกันทันที ไม่ต้องรอ AI · ฟังก์ชันล้วน ใช้ร่วมเว็บ + LINE
export const FAQ_CAT = 'faq'

// คำถามตั้งต้น (ไม่มีคำตอบให้ — ร้านต้องตอบเอง เพราะเป็นเงื่อนไขของร้าน)
export const FAQ_STARTERS = [
  ['จองรถ', ['จองรถใช้เอกสารอะไรบ้าง', 'ลองขับที่บ้านได้ไหม', 'ส่งมอบรถถึงบ้านได้ไหม', 'จองแล้วยกเลิกได้เงินคืนไหม', 'เงินจองขั้นต่ำเท่าไหร่', 'จองแล้วเปลี่ยนสีได้ไหม', 'จองแล้วเปลี่ยนชื่อผู้ซื้อได้ไหม', 'จองแล้วรอรถกี่วัน', 'จ่ายด้วยบัตรเครดิตได้ไหม', 'จ่ายด้วยเช็คได้ไหม']],
  ['ไฟแนนซ์', ['ผ่อนกับร้านไม่ผ่านไฟแนนซ์ได้ไหม', 'ฟรีดาวน์มีไหม', 'ดาวน์ขั้นต่ำเท่าไหร่', 'มีผ่อน 0% ไหม', 'ไม่มีสลิปเงินเดือนออกรถได้ไหม', 'อายุเท่าไหร่ถึงผ่อนได้', 'ต้องทำงานกี่เดือนถึงกู้ได้', 'ผ่อนไม่หมดขายต่อได้ไหม', 'ชาวต่างชาติซื้อรถได้ไหม', 'ซื้อในนามบริษัทได้ไหม', 'ต้องมีคนค้ำไหม', 'กู้ร่วมได้ไหม', 'รู้ผลไฟแนนซ์กี่วัน', 'ปิดไฟแนนซ์ก่อนกำหนดได้ส่วนลดไหม', 'ไฟแนนซ์ไม่ผ่านได้เงินจองคืนไหม']],
  ['รถเก่า', ['รับเทิร์นรถเก่าไหม', 'รถเก่ายังติดไฟแนนซ์เทิร์นได้ไหม']],
  ['ทะเบียน', ['ป้ายแดงใช้ได้กี่วัน', 'ขับป้ายแดงไปต่างจังหวัดได้ไหม', 'ป้ายขาวได้ภายในกี่วัน', 'มัดจำป้ายแดงเท่าไหร่', 'ค่าจดทะเบียนใครจ่าย']],
  ['รถไฟฟ้าและบริการ', ['แถมที่ชาร์จบ้านไหม', 'ติดตั้งที่ชาร์จบ้านราคาเท่าไหร่', 'ศูนย์บริการอยู่ที่ไหน', 'เช็กระยะครั้งแรกเมื่อไหร่', 'ค่าเช็กระยะครั้งละเท่าไหร่', 'อะไหล่แพงหรือรอนานไหม', 'รถเสียฉุกเฉินโทรเบอร์ไหน', 'ภาษีรถไฟฟ้าปีละเท่าไหร่', 'ขับลุยน้ำท่วมได้ไหม', 'อัปเดตซอฟต์แวร์ฟรีไหม', 'ทดลองขับต้องใช้อะไรบ้าง', 'โชว์รูมเปิดกี่โมงถึงกี่โมง']],
]

const TAIL = /(?:ครับผม|ครับ|คับ|ค่ะ|คะ|จ้า|จ้ะ|นะ|หรอ|เหรอ|อะ|บ้าง|หน่อย)+$/
const same = [[/มั้ย|มัย|หรือเปล่า|รึเปล่า|หรือไม่|ได้ปะ/g, 'ไหม'], [/เท่าไร|กี่บาท/g, 'เท่าไหร่'], [/เมื่อไร|ตอนไหน/g, 'เมื่อไหร่'], [/อย่างไร/g, 'ยังไง'], [/เช็ค/g, 'เช็ก'], [/ต่างด้าว|คนต่างชาติ|ฝรั่ง/g, 'ชาวต่างชาติ'], [/ออฟฟิ[ซศส]/g, ''], [/ลูกค้า(?:ถาม(?:มา)?(?:ว่า)?)?|ถามว่า|ถ้า|สามารถ|ทาง(?:ร้าน|เรา)|ที่ร้าน|รถยนต์/g, m => m === 'รถยนต์' ? 'รถ' : ''], [/หลังจอง/g, 'จองแล้ว']]
/** ข้อความสำหรับเทียบ (ตัดเว้นวรรค คำลงท้าย คำพ้อง) */
export function faqKey(t = '') {
  let s = String(t).toLowerCase().replace(/[^a-z0-9ก-๙%]/g, '')
  for (const [re, w] of same) s = s.replace(re, w)
  return s.replace(TAIL, '')
}
const grams = s => { const o = new Map(); for (let i = 0; i + 2 <= s.length; i++) { const g = s.slice(i, i + 2); o.set(g, (o.get(g) || 0) + 1) } return o }
const codes = s => (s.match(/[a-z]*\d+%?|[a-z]{2,}/g) || []).sort().join('|')
/** ความเหมือน 0–1 · รุ่นรถ/ตัวเลขไม่ตรงกัน = 0 (S05 ไม่ใช่ S07 · 0% ไม่ใช่ 5%) */
export function faqScore(a, b) {
  const x = faqKey(a), y = faqKey(b)
  if (x.length < 4 || y.length < 4 || codes(x) !== codes(y)) return 0
  if (x === y) return 1
  // ถามคนละอย่าง (ไหม / กี่ / เท่าไหร่ / เมื่อไหร่ / ที่ไหน) = คนละคำถาม
  const kind = s => /เท่าไหร่/.test(s) ? 1 : /กี่|เมื่อไหร่/.test(s) ? 2 : /ที่?ไหน/.test(s) && !/ไหม/.test(s) ? 3 : /ไหม/.test(s) ? 4 : 5
  if (kind(x) !== kind(y)) return 0
  const p = grams(x), q = grams(y); let hit = 0, n = 0, m = 0
  p.forEach((v, k) => { hit += Math.min(v, q.get(k) || 0); n += v }); q.forEach(v => { m += v })
  return (2 * hit) / (n + m)
}

export const isFaqLike = t => { const s = String(t || '').trim(); return s.length >= 5 && s.length <= 120 && !/\n/.test(s) && /ไหม|มั้ย|มัย|หรือเปล่า|หรือไม่|รึเปล่า|กี่|เท่าไหร่|เท่าไร|ยังไง|อย่างไร|อะไร|ที่ไหน|อยู่ไหน|เมื่อไหร่|เมื่อไร|เบอร์ไหน|ใครจ่าย|[?？]/.test(s) }

const answerOf = a => String(a?.content || a?.excerpt || '').trim()
/** บทความที่ตอบคำถามนี้ตรงๆ (หัวข้อเป็นคำถามเดียวกัน) · null = ไม่มี */
export function faqMatch(articles = [], q = '', { today = '', min = 0.78 } = {}) {
  if (!isFaqLike(q)) return null
  let best = null, top = min
  for (const a of articles || []) {
    if (!a || a.deleted || !answerOf(a) || !(a.cat === FAQ_CAT || isFaqLike(a.title)) || (today && a.validTo && String(a.validTo).slice(0, 10) < today)) continue
    const n = faqScore(a.title, q)
    if (n >= top && (!best || n > top)) { best = a; top = n }
  }
  return best
}
/** คำตอบของร้านที่เกี่ยวกับข้อความยาว ("ลูกค้าถามว่ารับเทิร์นรถเก่าไหม ตอบยังไงดี") → ใช้เป็นข้อมูลให้ AI ร่าง */
export function faqNear(articles = [], text = '', { today = '', max = 3 } = {}) {
  const t = faqKey(text), g = grams(t)
  return (articles || []).filter(a => a && !a.deleted && a.cat === FAQ_CAT && answerOf(a) && !(today && a.validTo && String(a.validTo).slice(0, 10) < today)).map(a => {
    const k = faqKey(a.title), w = grams(k); let hit = 0, n = 0
    w.forEach((v, x) => { hit += Math.min(v, g.get(x) || 0); n += v })
    return { a, n: k.length >= 4 && (k.match(/[a-z]*\d+%?/g) || []).every(c => t.includes(c)) ? hit / n : 0 }
  }).filter(x => x.n >= 0.7).sort((x, y) => y.n - x.n).slice(0, max).map(x => ({ q: String(x.a.title).trim(), a: answerOf(x.a).slice(0, 400) }))
}
// (v1.0.2935) คำถามตั้งต้นที่ร้านยังไม่ได้ตอบ → บอกตรงๆ ว่ายังไม่มีคำตอบ ไม่เอาตัวเลขเรื่องอื่นมาตอบแทนและไม่ให้ AI เดาเงื่อนไขร้าน
// ข้อที่ระบบมีข้อมูลจริงตอบได้ = ไม่นับ
const HAS_DATA = /รอรถกี่วัน|ผ่อน 0%|รับเทิร์นรถเก่า|ที่ชาร์จบ้านราคา/
export const faqUnanswered = q => FAQ_STARTERS.flatMap(x => x[1]).find(t => !HAS_DATA.test(t) && faqScore(t, q) >= 0.9) || ''
export const faqUnansweredText = (t, canTeach) => [`❓ ร้านยังไม่ได้ใส่คำตอบข้อนี้: ${t}`, 'ถามเจ้าของหรือผู้จัดการก่อนตอบลูกค้านะครับ (ระบบไม่เดาเงื่อนไขของร้านให้)',
  canTeach ? `\n✍️ ใส่ครั้งเดียว ทั้งทีมถามได้ พิมพ์:\nสอน: ${t} = <คำตอบ>` : '\n📝 ข้อนี้อยู่ในรายการให้เจ้าของใส่คำตอบแล้ว'].join('\n')
export const faqReply = a => `🧠 ${answerOf(a).slice(0, 1500)}\n\n📚 คำตอบของร้าน: ${String(a.title || '').trim()}`

/** "สอน: จองแล้วยกเลิกได้เงินคืนไหม = คืนได้ภายใน 7 วัน" · "ถาม: … ตอบ: …" → { q, a } | null */
export function parseTeach(t = '') {
  const s = String(t).trim()
  if (s.length > 2000) return null
  const m = s.match(/^สอน(?:ว่า|\s*LAMI|\s*ลามิ)?\s*[:：]?\s*([\s\S]{4,150}?)\s*(?:=|→|=>|\n+\s*ตอบ(?:ว่า)?\s*[:：]?|\s+ตอบว่า)\s*([\s\S]{1,1500})$/i)
    || s.match(/^(?:คำ)?ถาม\s*[:：]\s*([\s\S]{4,150}?)\s*(?:คำ)?ตอบ\s*[:：]\s*([\s\S]{1,1500})$/)
  if (!m) return null
  const q = m[1].replace(/\s+/g, ' ').trim(), a = m[2].trim()
  return q && a && !/^<.*>$/.test(a) ? { q, a } : null
}
export const faqRow = (q, a, author, now) => ({ title: q.slice(0, 150), cat: FAQ_CAT, author, views: 0, helpful: 0, updated: now, content: a.slice(0, 1500), excerpt: a.slice(0, 120) + (a.length > 120 ? '…' : '') })

// เรื่องของลูกค้า/ยอด/งานประจำวัน ไม่ใช่เงื่อนไขร้าน
const DATA = /ใคร(?!จ่าย)|กี่คัน|กี่คน|กี่ใบ|ยอด|วันนี้|พรุ่งนี้|เมื่อวาน|เดือนนี้|สัปดาห์|อาทิตย์นี้|ปีนี้|เป้า|คอม|ลีด|ใบจองที่|ของฉัน|ของผม|\d{6,}|คุณ/
/** คำถามเงื่อนไขร้าน (ไม่ใช่ถามตัวเลข/งาน/ลูกค้า) */
export const isShopQuestion = t => isFaqLike(t) && !DATA.test(String(t))
/** คำถามที่ยังไม่มีคำตอบของร้าน: คำถามตั้งต้น + ที่ทีมถามใน LINE แล้วตอบไม่ได้ (asked = [{ q, at }]) */
export function faqOpen(articles = [], asked = [], { names = [] } = {}) {
  const live = (articles || []).filter(a => a && !a.deleted && answerOf(a)), out = []
  const has = q => live.some(a => faqScore(a.title, q) >= 0.78) || out.some(o => faqScore(o.q, q) >= 0.78)
  for (const x of asked || []) {
    const q = String(x?.q || '').trim()
    if (isFaqLike(q) && !DATA.test(q) && !names.some(n => n && n.length > 1 && q.startsWith(n)) && !has(q)) out.push({ q, group: 'ทีมถามใน LINE', asked: true })
  }
  for (const [group, qs] of FAQ_STARTERS) for (const q of qs) if (!has(q)) out.push({ q, group })
  return out
}
export const isFaqListAsk = t => /^(?:ดู)?คำถาม(?:ที่|ไหน)?(?:ร้าน)?ยัง(?:ไม่มี(?:คน)?|ไม่ได้)(?:คำ)?ตอบ(?:บ้าง|มีอะไรบ้าง)?$|^(?:ต้อง)?สอน(?:อะไร|เรื่องอะไร)(?:บ้าง)?$/.test(String(t || '').replace(/\s+/g, '').replace(/[?？]+$|(?:ครับ|ค่ะ|คะ)$/g, ''))
export function faqOpenText(open = []) {
  if (!open.length) return '✅ คำถามที่ลูกค้าถามบ่อย ร้านตอบไว้ครบแล้วครับ'
  return [`❓ ยังไม่มีคำตอบของร้าน ${open.length} ข้อ`, ...open.slice(0, 12).map((o, i) => `${i + 1}. ${o.q}${o.asked ? ' (ทีมถามมา)' : ''}`), ...(open.length > 12 ? [`… อีก ${open.length - 12} ข้อ`] : []), '', `✍️ ตอบครั้งเดียว ทั้งทีมใช้ได้ พิมพ์แบบนี้:\nสอน: ${open[0].q} = <คำตอบ>`].join('\n')
}
