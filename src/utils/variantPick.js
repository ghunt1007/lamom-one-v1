// (v1.0.2895) รุ่นย่อยที่พิมพ์มา — "S05 max" = BEV MAX ไม่ใช่รุ่นเริ่มต้น (เดิมใบเสนอ/ค่างวดออกเป็นรุ่นถูกสุดเงียบๆ)
// และ "S05 BEV MAX Long Range" ไม่หยุดที่ BEV MAX ซึ่งชื่อสั้นกว่าและตรงก่อน
const THAI = [[/แม[็]?กซ์|แม็ค|แมค/g, ' max '], [/พลัส/g, ' plus '], [/ไลท์|ไลต์/g, ' lite '], [/พรีเมี่ยม|พรีเมียม/g, ' premium '], [/ลองเรนจ์|ลองเร้นจ์/g, ' long range '], [/สแตนดาร์ด/g, ' standard '], [/ลักชัวรี่|ลักซ์ชัวรี่/g, ' luxury ']]
const flat = s => String(s || '').toLowerCase().replace(/[\s\-_.()]+/g, '')
const words = s => String(s || '').toLowerCase().split(/[^a-z0-9.+ก-๙]+/).filter(Boolean)
// คำที่ไม่บอกรุ่นย่อยด้วยตัวเอง (มีในชื่อรุ่น หรือปนกับเงื่อนไข)
const WEAK = /^(?:ev|new|the|รุ่น|รถ|kwh|\d{1,2})$/

export function variantIn(text, variants = []) {
  let t = String(text || '').toLowerCase()
  for (const [re, w] of THAI) t = t.replace(re, w)
  const f = flat(t), tw = new Set(words(t))
  // (v1.0.2897) "S05 ตัวท็อป" / "S05 รุ่นเริ่มต้น" = แพงสุด / ถูกสุด
  if (/(?:ตัว|รุ่น)\s*(?:ท็อป|ทอป|สูงสุด|แพงสุด|แพงที่สุด|top)/.test(t) || /(?:ตัว|รุ่น)\s*(?:เริ่มต้น|ล่าง|ถูกสุด|ถูกที่สุด|ต่ำสุด|เริ่ม(?=\s|$))/.test(t)) {
    const l = variants.filter(v => v && Number(v.price) > 0).sort((a, b) => a.price - b.price || (Number(a.power) || 0) - (Number(b.power) || 0))
    return (/(?:ท็อป|ทอป|สูงสุด|แพงสุด|แพงที่สุด|top)/.test(t) ? l[l.length - 1] : l[0]) || null
  }
  const scored = variants.filter(v => v?.variant && Number(v.price) > 0).map(v => {
    const w = words(v.variant).filter(x => !WEAK.test(x))
    const full = flat(v.variant).length >= 3 && f.includes(flat(v.variant))
    // คำย่อยต้องพิมพ์เป็นคำจริง ("s" ใน "s05" ไม่นับ) · longrange ติดกันก็ได้
    const hit = full ? w.length : w.filter(x => x.length >= 2 && (tw.has(x) || (tw.has('longrange') && /^(?:long|range)$/.test(x)))).length
    return { v, hit: full ? hit + 0.5 : hit, miss: w.length - (full ? w.length : hit) }
  }).filter(x => x.hit > 0)
  scored.sort((a, b) => b.hit - a.hit || a.miss - b.miss || a.v.price - b.v.price)
  // คำที่ทุกรุ่นย่อยมีเหมือนกัน = ไม่ได้เลือกรุ่นย่อย
  if (scored.length > 1 && scored.length === variants.length && scored.every(x => x.hit === scored[0].hit && x.miss === scored[0].miss)) return null
  return scored[0]?.v || null
}

// (v1.0.2895) พิมพ์ยี่ห้อ/รุ่นเป็นภาษาไทย "เจคู 6" / "ไอออน วี" / "ดีพอล เอส 05" → ชื่อในระบบ (เฉพาะที่มีรุ่นตามหลัง ไม่ให้โดนชื่อคน)
const LETTERS = { วี: 'V', วาย: 'Y', ยูที: 'UT', อีเอส: 'ES', เอส: 'S', แอล: 'L', อี: 'E' }
const L = '(อีเอส|ยูที|วาย|เอส|แอล|วี|อี)'
export function thaiCarWords(t = '') {
  let s = String(t || '')
  if (!/ดี[พป]อ?[ลอ]|เจ[็]?ค?คู|ไอออน|เอออน|โอโมด้า|เอส\s?0|แอล\s?0|อี\s?0/.test(s)) return s
  s = s.replace(/ดีพอล|ดีปอล|ดีพอร์|ดีปาล/g, 'Deepal ').replace(/เจ[็]?ค?คู(?=\s*\d)/g, 'Jaecoo ').replace(/(?:ไอออน|เอออน)(?=\s*(?:วี|วาย|ยูที|อีเอส|[A-Za-z]))/g, 'AION ').replace(/โอโมด้า(?=\s*(?:\d|[A-Za-z]))/g, 'Omoda ')
  s = s.replace(new RegExp(`(Deepal|AION)\\s+${L}(?![ก-๙])`, 'g'), (_, b, w) => `${b} ${LETTERS[w]}`).replace(/(เอส|แอล|อี)\s?(0\d)(?!\d)/g, (_, w, n) => LETTERS[w] + n)
  return s.replace(/(Deepal|AION) ([SLE])\s+(0\d)/g, '$1 $2$3').replace(/\s+/g, ' ').trim()
}

/** ชื่อรุ่นที่เก็บลงข้อมูลลูกค้า: รุ่นที่ขึ้นต้นด้วยตัวเลข ("6 EV") ต้องมียี่ห้อ ไม่งั้นอ่านไม่รู้ว่ารถอะไร */
export function storeModel(model, vehicles = []) {
  const v = /^\d/.test(String(model || '')) && vehicles.find(x => x && String(x.model).trim() === model)
  return v ? `${String(v.brand).toUpperCase()} ${model}` : String(model || '').replace(/\s*\(\d{4}\)\s*$/, '') || model // (v1.0.2898) ไม่เก็บปีรุ่น ให้ตรงกับสต็อก "S07"
}
