// (v1.0.2918) "honda city 2018 ตีเท่าไหร่" = ถามราคารับเทิร์น (เดิมไปตอบราคารถใหม่)
// ตอบจากราคาที่ร้านเคยเสนอจริงของรุ่นเดียวกัน ไม่เดาราคาตลาด · ฟังก์ชันล้วน ใช้ทั้ง LAMI และ LINE
import { dmy } from './format.js'

const BRANDS = 'honda|toyota|mazda|nissan|isuzu|mitsubishi|ford|suzuki|mg|chevrolet|bmw|benz|mercedes|hyundai|kia|subaru|volvo|lexus|audi|haval|ora|neta|byd|tesla|ฮอนด้า|โตโยต้า|มาสด้า|นิสสัน|อีซูซุ|มิตซู(?:บิชิ)?|ฟอร์ด|ซูซูกิ|เชฟ(?:โรเลต)?|เบนซ์|ฮุนได'
const TH = { ฮอนด้า: 'honda', โตโยต้า: 'toyota', มาสด้า: 'mazda', นิสสัน: 'nissan', อีซูซุ: 'isuzu', มิตซูบิชิ: 'mitsubishi', มิตซู: 'mitsubishi', ฟอร์ด: 'ford', ซูซูกิ: 'suzuki', เชฟโรเลต: 'chevrolet', เชฟ: 'chevrolet', เบนซ์: 'benz', ฮุนได: 'hyundai',
  ซิตี้: 'city', ซีวิค: 'civic', แจ๊ส: 'jazz', แจ๊ซ: 'jazz', แอคคอร์ด: 'accord', วีออส: 'vios', ยาริส: 'yaris', อัลติส: 'altis', แคมรี่: 'camry', ฟอร์จูนเนอร์: 'fortuner', รีโว่: 'revo', วีโก้: 'vigo', อัลเมร่า: 'almera', มาร์ช: 'march', ดีแม็กซ์: 'd-max', ดีแมกซ์: 'd-max', มิวเอ็กซ์: 'mu-x', ไทรทัน: 'triton', ปาเจโร่: 'pajero', เรนเจอร์: 'ranger', สวิฟท์: 'swift', สวิฟ: 'swift' }
const flat = t => { let s = String(t || '').toLowerCase(); for (const [a, b] of Object.entries(TH).sort((x, y) => y[0].length - x[0].length)) s = s.split(a).join(` ${b} `); return s.replace(/(d|mu|cr|hr|br|cx|bt)[\s-]*(max|x|v|\d{1,2})(?![a-z\d])/g, '$1-$2').replace(/\s+/g, ' ').trim() }
const yearIn = t => { const m = String(t || '').match(/(?<!\d)(19[89]\d|20[0-3]\d|25[2-7]\d)(?!\d)/); return m ? (Number(m[1]) > 2400 ? Number(m[1]) - 543 : Number(m[1])) : 0 }
// คำที่ไม่ใช่ชื่อรุ่น
const NOISE = new RegExp(`^(?:${BRANDS}|ปี|รุ่น|รถ|เก่า|คัน|\\d{4}|[\\d.]+|at|mt|auto|ออโต้|เกียร์|สี[ก-๙]*|—|-)$`)
const nameWords = t => flat(t).split(/[\s/,()]+/).filter(w => w && !NOISE.test(w))

/** → { car, year } | null */
export function oldCarAsk(t = '') {
  const s = String(t).replace(/\s+/g, ' ').replace(/(?:ครับ|ค่ะ|คะ|[?？])+$/g, '').trim()
  if (s.length > 80) return null
  const ask = /(?:รถเก่า|รถเทิร์น|เทิร์น|ตี(?:ราคา)?|รับซื้อ|ประเมิน).*(?:เท่าไหร่|เท่าไร|กี่บาท|ไหม|มั้ย)$|^(?:ช่วย|ขอ)?\s*(?:ตี(?:ราคา)?|ประเมิน(?:ราคา)?|รับ(?:ซื้อ|เทิร์น)|ราคา(?:รถเก่า|รับเทิร์น|เทิร์น))/.test(s)
  if (!ask) return null
  const car = s.replace(/^(?:ช่วย|ขอ)?\s*(?:ตีราคา|ตี|ประเมินราคา|ประเมิน|รับซื้อ|รับเทิร์น|ราคารับเทิร์น|ราคา)?\s*(?:รถเก่า|รถเทิร์น|รถ)?\s*(?:ลูกค้า(?:มี)?)?\s*/, '')
    .replace(/\s*(?:รับ|เอามา|จะ|มา|ขอ|ให้|ราคา)*\s*(?:เทิร์น|ตีราคา|ตี|รับซื้อ|ประเมิน|ซื้อ)?\s*(?:ราคา|ได้|ให้|ประมาณ)*\s*(?:เท่าไหร่|เท่าไร|กี่บาท|ไหม|มั้ย)?$/, '').trim()
  const year = yearIn(car)
  // ต้องรู้ว่าเป็นรถเก่าจริง: มียี่ห้อที่รู้จัก หรือชื่อรุ่น + ปี
  if (!car || !(new RegExp(BRANDS, 'i').test(car) || (year && nameWords(car).some(w => /[a-z]/.test(w)))) || !nameWords(car).length) return null
  return { car, year }
}

const n = v => Number(String(v ?? '').replace(/,/g, '')) || 0
const baht = v => '฿' + Math.round(v).toLocaleString('en-US')

/** รายการที่ร้านเคยเสนอราคารุ่นเดียวกัน ปีต่างไม่เกิน 2 ใหม่สุดก่อน (ใช้ในฟอร์มประเมินด้วย) */
export function pastOffers(rows = [], car = '', year = yearIn(car)) {
  const want = nameWords(car)
  return !want.length ? [] : (rows || []).filter(r => {
    if (!r || r.deleted || !(n(r.offerPrice) > 0)) return false
    const have = nameWords(r.oldCar), y = yearIn(r.oldCar) || n(r.year)
    return have.includes(want[0]) && (!year || !y || Math.abs(y - year) <= 2)
  }).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
}

/** ราคาที่ร้านเคยเสนอของรุ่นเดียวกัน (ปีต่างไม่เกิน 2) — ไม่โชว์ชื่อลูกค้า */
export function oldCarAnswer(rows = [], { car, year }) {
  const hits = pastOffers(rows, car, year)
  const how = '📸 อยากได้ราคาคันนี้: ถ่ายรูปรถกับเล่มทะเบียนส่งให้ AI อ่าน หรือกดประเมินในหน้ารถเทิร์น แล้วให้ผู้จัดการยืนยันก่อนแจ้งลูกค้า'
  if (!hits.length) return { n: 0, text: `🔄 ${car}: ร้านยังไม่เคยตีราคารุ่นนี้${year ? 'ในปีใกล้เคียง' : ''} จึงยังไม่มีตัวเลขอ้างอิงครับ\n${how}` }
  const p = hits.map(r => n(r.offerPrice)), lo = Math.min(...p), hi = Math.max(...p)
  return { n: hits.length, text: [`🔄 ${car}: ร้านเคยเสนอรับ ${lo === hi ? baht(lo) : `${baht(lo)} – ${baht(hi)}`} (${hits.length} คัน)`,
    ...hits.slice(0, 5).map(r => `• ${r.oldCar}${n(r.mileage) ? ` · ${n(r.mileage).toLocaleString('en-US')} กม.` : ''}${r.grade ? ` · เกรด ${r.grade}` : ''} → ${baht(n(r.offerPrice))}${r.date ? ` (${dmy(String(r.date).slice(0, 10))})` : ''}`),
    '⚠️ เป็นราคาอ้างอิง สภาพและไมล์ของคันจริงทำให้ต่างได้', how].join('\n') }
}
