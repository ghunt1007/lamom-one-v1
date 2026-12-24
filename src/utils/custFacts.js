// (v1.0.2912) หลายเรื่องของลูกค้าคนเดียวในประโยคเดียว ใช้ร่วม LINE + LAMI
// "มานะสนใจ S05 สีขาว งบ 8 แสน โทรกลับพรุ่งนี้" → รุ่น + สี + งบ + นัด ครบในครั้งเดียว (เดิมเก็บแค่รุ่น ที่เหลือหายเงียบ)
import { parseBudgetAmount, parseTradeInCmd } from './namePhrase.js'
import { parseOccupationCmd } from './finDocList.js'
import { dmy } from './format.js'
import { looseDate } from './looseRead.js'

const OWES = '(?:มี|ติด)?\\s*(?:หนี้(?:เดิม)?|ภาระ(?:เดิม|หนี้)?|ผ่อน\\s*(?:บ้าน|คอนโด|รถเก่า|รถคันเก่า|มอเตอร์ไซค์|มอไซค์|บัตร|ของ|หนี้|สินเชื่อ|กยศ|สหกรณ์))'
const DEBT = new RegExp(`${OWES}[^\\n\\d]{0,20}(?:เดือนละ|ต่อเดือน|/เดือน)\\s*([\\d,.]+\\s*(?:หมื่น|พัน|k)?)`, 'i')
const QUESTION = /[?？]|ใคร|ไหม|มั้ย|กี่|บ้าง|อะไร|ไหน|เท่าไหร่|เท่าไร|ยังไง|หรือยัง|รึยัง|หรือเปล่า/
const DAYS = '(?:วันนี้|พรุ่งนี้|มะรืน|(?:วัน)?(?:จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์|เสาร์|อาทิตย์)|วันที่|อีก\\s*\\d+\\s*(?:วัน|สัปดาห์|อาทิตย์))'
// คำที่บอกว่าเริ่มเรื่องใหม่
const NEXT = `(?:สี|งบ|นัด|โทร|ทักมา|ดาวน์|ผ่อน|เป็น|อาชีพ|ทำงาน|เงินเดือน|รายได้|มีรถ|รถเก่า|จะเทิร์น|เอารถ|เทิร์น|แต่|และ|สนใจ|อยากได้|จะ|ขอ|รอ|เข้ามา|ทดลอง|ลองขับ|${DAYS})`
const WANT = '(?:สนใจ|อยากได้|จะเอา|เอา|เล็ง|ชอบ|เลือก)'
const COLORS = 'ขาว|ดำ|เทา|เงิน|แดง|น้ำเงิน|ฟ้า|เขียว|เหลือง|ส้ม|ม่วง|ทอง|น้ำตาล|ครีม|ชมพู|บรอนซ์|เบจ'
const reModel = new RegExp(`${WANT}\\s*(?:รุ่น|รถ)?\\s*([A-Za-z0-9][^\\n]{0,40}?)(?=\\s*(?:[,·]|${NEXT}|$))`)
const reColor = new RegExp(`${WANT}(?:(?!ไม่)[^\\n]){0,45}?สี\\s*((?:${COLORS})(?:มุก|ด้าน|เข้ม|อ่อน)?)`)
const reOcc = new RegExp(`(?:เป็น|อาชีพ|ทำงาน|เงินเดือน|รายได้).+?(?=\\s*(?:สี|งบ|นัด|โทร|ดาวน์|ผ่อน|มีรถ|รถเก่า|เทิร์น|สนใจ|อยากได้|${DAYS}|$)|\\s(?:จะ|ขอ))`)
const reTrade = new RegExp(`(?:มีรถ|เอารถ|รถเก่า|จะเทิร์น|อยากเทิร์น|เทิร์น)[^\\n]*?(?=\\s*(?:สี|งบ|นัด|โทร|ดาวน์|ผ่อน|สนใจ|อยากได้|เงินเดือน|รายได้|เข้ามา|มา(?:ทดลอง|ดู|โชว์)|ทดลองขับ|ลองขับ|${DAYS}|$))`)
const reWhen = new RegExp(`นัด|โทร\\s*(?:กลับ|ใหม่|หา|ตาม|อีก)|${DAYS}`)

const BIRTH = /(?:วันเกิด|เกิด(?:วันที่)?)\s*(?:คือ|:)?\s*(\d{1,2}\s*[/.\- ]\s*(?:\d{1,2}|[ก-๙.]{2,10})\s*[/.\- ]?\s*\d{4})/
/** (v1.0.2929) ตัดวันเกิดออก — "เกิดวันที่ 5/3/2530" ไม่ใช่วันนัด */
export const noBirth = t => String(t || '').replace(BIRTH, ' ')
/** ข้อเท็จจริงจากข้อความหลังชื่อลูกค้า → { model, color, budget, occupation, monthlyIncome, trade } (มีเฉพาะที่พบ) */
export function factsIn(text = '') {
  const s = String(text).replace(/\s+/g, ' ').trim(), out = {}
  if (!s || QUESTION.test(s)) return out
  { const ad = s.match(/^(?:บ้าน)?(?:ที่อยู่|อยู่บ้านเลขที่|บ้านเลขที่)\s*(?:คือ|ตามบัตร|ปัจจุบัน|:)?\s*(.{6,150})$/)?.[1]; if (ad && /\d/.test(ad) && /[ก-๙]{3}/.test(ad)) return { address: ad } } // (v1.0.2923)
  { const nk = s.match(/^(?:มี)?ชื่อเล่น\s*(?:ว่า|คือ|ชื่อ|:)?\s*([ก-๙A-Za-z]{2,14})$/)?.[1]; if (nk) return { nickname: nk } } // (v1.0.2969) ค้นด้วยชื่อเล่นได้
  const pos = s.replace(/ไม่\s*(?:เกิน|ถึง)/g, ' ')
  const want = !/ไม่\s*(?:สนใจ|อยากได้|เอา|ชอบ|เลือก)|เลิกสนใจ/.test(pos)
  if (want) {
    const m = s.match(reModel)?.[1]?.trim()
    // (v1.0.2929) "สนใจ S05 กับ S07" → ใช้คันแรก (อีกคันอยู่ในโน้ต) — ช่องรุ่นต้องเป็นรุ่นเดียว ไม่งั้นจับคู่สต็อกไม่ได้
    if (m && /[A-Za-z]/.test(m) && !/\d{5,}/.test(m)) out.model = m.split(/\s*(?:กับ|และ|หรือ|,|\/|\+(?=\s*[A-Za-z]))\s*/)[0].trim() || m
    const c = s.match(reColor)?.[1]
    if (c) out.color = c
  }
  const b = s.match(/งบ(?:ประมาณ)?\s*(?:ไม่เกิน|ไม่ถึง|ประมาณ|ราวๆ|ราว|แค่|มี)?\s*([\d,.]+\s*(?:ล้าน|แสน|หมื่น|k|K|m|M)?)/)
  const budget = b ? parseBudgetAmount(b[1]) : 0
  if (budget) out.budget = budget
  const oc = s.match(reOcc)?.[0]
  const occ = oc && parseOccupationCmd('ลูกหนึ่ง' + oc)
  if (occ?.occupation) out.occupation = occ.occupation
  const inc = s.match(/(?:เงินเดือน|รายได้)[^\n]*?(?=\s*(?:สี|งบ|นัด|โทร|ดาวน์|ผ่อน|สนใจ|อยากได้|มีรถ|เทิร์น|$))/)?.[0]
  const income = occ?.monthlyIncome || (inc && parseOccupationCmd('ลูกหนึ่ง' + inc)?.monthlyIncome)
  if (income) out.monthlyIncome = income
  // (v1.0.2913) วันเกิด · ไลน์ · อีเมล · รู้จักร้านจากไหน → ลงช่องของลูกค้า (เดิมเป็นแค่โน้ต ค้น/อวยพรวันเกิดไม่ได้)
  const bd = s.match(BIRTH)
  const birth = bd ? looseDate(bd[1].replace(/\s*([/.-])\s*/g, '$1')) : ''
  if (birth && birth < new Date().toISOString().slice(0, 10) && birth > '1920') out.birthDate = birth
  const ln = s.match(/(?:ไลน์|\bline)\s*(?:ไอดี|id)?\s*(?:คือ|[:=])?\s*(@?[a-z][a-z0-9._-]{3,19})(?![\w@])/i)
  if (ln && !/^(?:line|official|oa)$/i.test(ln[1])) out.lineId = ln[1]
  const em = s.match(/[\w.+-]+@[\w-]+\.[\w.]{2,}/)
  if (em) { out.email = em[0].replace(/\.$/, ''); if (out.lineId && em[0].includes(out.lineId)) delete out.lineId }
  // (v1.0.2923) ภาระผ่อนเดิม → ใช้หักตอนดูว่าผ่อนรถไหวไหม
  const db = s.match(DEBT), debt = db ? Number(db[1].replace(/[^\d.]/g, '')) * (/หมื่น/.test(db[1]) ? 1e4 : /พัน|k/i.test(db[1]) ? 1e3 : 1) : 0
  if (debt >= 500 && debt < 500000) out.monthlyDebt = Math.round(debt)
  // (v1.0.2955) ลูกค้าขอไม่รับข่าวสาร/โปร (PDPA) → ระบบไม่ใส่ชื่อตอนส่งโปร
  if (OPT_NO.test(s)) out.marketingConsent = 'no'; else if (OPT_YES.test(s)) out.marketingConsent = 'yes'
  const src = s.match(/^(?:เป็น)?(?:(?:เพื่อน|ญาติ|พี่|น้อง|แฟน|ลูกค้าเก่า|คนรู้จัก)\S{0,12}\s*แนะนำมา|(?:มาจาก|เห็นจาก|เข้ามาทาง|รู้จัก(?:เรา|ร้าน)?จาก)\s*(?:เพจ|โฆษณา|ช่องทาง)?\s*(\S{2,20}))/)
  if (src) { const k = src[1] ? SRC.find(([re]) => re.test(src[1]))?.[1] : 'referral'; if (k) out.source = k }
  const tr = s.match(reTrade)?.[0]
  const ti = tr && /เทิร์น/.test(tr) && !/ไม่(?:มี|เอา)?(?:รถ)?\s*เทิร์น|ไม่มีรถ/.test(s) && parseTradeInCmd('ลูกหนึ่ง' + tr)
  if (ti) out.trade = { car: ti.car, year: ti.year, mileage: ti.mileage }
  return out
}

const NEWS = '(?:ข่าวสาร|ข่าว|โปรโมชั่น|โปร|โฆษณา)(?![ก-๙A-Za-z0-9])'
const OPT = `(?:ขอ)?(?:(?:ไม่(?:ยินยอม|อยาก|ต้องการ|ยอม)?(?:ให้)?(?:รับ|ส่ง)|เลิกรับ|ห้ามส่ง|ไม่ต้องส่ง|อย่าส่ง)\\s*${NEWS}|(?:ยินยอม|กลับมา)?รับข่าว(?:สาร)?(?:ได้|อีก|เหมือนเดิม))`
const OPT_NO = new RegExp(`(?:ไม่(?:ยินยอม|อยาก|ต้องการ|ยอม)?(?:ให้)?(?:รับ|ส่ง)|เลิกรับ|ห้ามส่ง|ไม่ต้องส่ง|อย่าส่ง)\\s*${NEWS}`), OPT_YES = /(?<!ไม่)(?:ยินยอม|กลับมา)?รับข่าว(?:สาร)?(?:ได้|อีก|เหมือนเดิม)/
const SRC = [[/facebook|\bfb\b|เฟส|เฟซ/i, 'facebook'], [/tiktok|ติ๊?กต[็๊]?อ[กค]/i, 'tiktok'], [/instagram|ไอจี|\big\b/i, 'instagram'], [/google|กูเกิ/i, 'google'], [/^(?:เพื่อน|ญาติ|ลูกค้าเก่า|คนรู้จัก)/, 'referral'], [/line|ไลน์/i, 'line'], [/เว็บ|web/i, 'website']]
export const SOURCE_TH = { facebook: 'Facebook', tiktok: 'TikTok', instagram: 'Instagram', google: 'Google', referral: 'มีคนแนะนำ', line: 'LINE', website: 'เว็บไซต์' }
export const PROFILE = ['nickname', 'birthDate', 'lineId', 'email', 'source', 'monthlyDebt', 'address', 'marketingConsent']
const NOT_NAME = /^(?:ลูกค้า|ลีด|ใคร|คน|วัน$|วันนี้|ปี|เดือน|ร้าน|ที่|ยัง|มี|เขา|เค้า|ผม|ฉัน|หนู|เรา|พี่$|น้อง$|โทร|ทัก|คุยกับ|ไม่|ทุก|เบอร์|ส่วนใหญ่|หลาย|รุ่น|รถ|นัด|งบ|สี|เอา|เป็น|ดาวน์|ผ่อน|ราคา|เซลส์|หา|เพิ่ม|จด|โน้ต|ใบ|ออก|ขอ|ส่ง|จอง|ยื่น|แจ้ง|เตือน|ช่วย|บันทึก|เลื่อน|ยกเลิก|วันนี้|พรุ่งนี้|โปร|แนะนำ|ถ้า)|แล้ว$/
const reName = new RegExp(`^(?:คุณ\\s*)?([ก-๙][^\\s\\d]{1,19}?)\\s*(?=(?:${WANT}|${OPT}|งบ|เป็น|อาชีพ|ทำงาน|เงินเดือน|รายได้|มีรถ|จะเทิร์น|เอารถ|(?:มี)?ชื่อเล่น|${OWES}|(?:บ้าน)?ที่อยู่|(?:อยู่)?บ้านเลขที่|วันเกิด|เกิด|(?:ไลน์|line)\\s*(?:ไอดี|id)?\\s*(?:คือ|[:=])?\\s*@?[a-z]|อีเมล|email|(?:เพื่อน|ญาติ|พี่|น้อง|แฟน|ลูกค้าเก่า|คนรู้จัก)\\S{0,12}\\s*แนะนำมา|มาจาก|เห็นจาก|เข้ามาทาง|รู้จัก(?:เรา|ร้าน)?จาก))`, 'i')

/** ประโยคเล่าลูกค้า 1 คน ที่มีตั้งแต่ 2 เรื่องขึ้นไป → { q, rest, facts, when } · ไม่ใช่ = null (ใช้ตัวแยกเดิม) */
export function parseCustFacts(t = '') {
  const s = String(t).replace(/\s+/g, ' ').trim()
  if (s.length < 12 || s.length > 180 || /\n/.test(String(t).trim()) || QUESTION.test(s)) return null
  if (/ใบ\s*เสนอ|จองแล้ว|ยกเลิก|เลื่อน|เสียดีล|\d{9}|\d-\d{3}-|เปลี่ยน/.test(s)) return null
  const m = s.match(reName)
  if (!m || NOT_NAME.test(m[1]) || /ไม่$/.test(m[1])) return null
  const rest = s.slice(m[0].length).trim(), facts = factsIn(rest)
  const when = reWhen.test(noBirth(rest))
  const groups = [facts.model || facts.color, facts.budget, facts.occupation || facts.monthlyIncome, facts.trade].filter(Boolean).length
  const profile = PROFILE.some(k => facts[k])
  if (!profile && (!groups || groups + (when || /ดาวน์\s*\d|ผ่อน\s*(?:เดือนละ)?\s*\d/.test(rest) ? 1 : 0) < 2)) return null
  return { q: m[1], rest, facts, when }
}

const n = v => Number(v).toLocaleString('en-US')
/** บรรทัดสรุปสิ่งที่บันทึก */
export function factsLabel(f = {}) {
  return [f.nickname && `🙂 ชื่อเล่น ${f.nickname}`, f.model && `🚗 ${f.model}`, f.color && `สี${f.color}`, f.budget && `งบ ${n(f.budget)}`, f.occupation && `อาชีพ ${f.occupation}`, f.monthlyIncome && `รายได้ ${n(f.monthlyIncome)}/เดือน`,
    f.birthDate && `🎂 เกิด ${dmy(f.birthDate)}`, f.lineId && `💚 ไลน์ ${f.lineId}`, f.email && `📧 ${f.email}`, f.monthlyDebt && `➖ ผ่อนอยู่เดิม ${n(f.monthlyDebt)}/เดือน`, f.address && `🏠 ${f.address}`, f.marketingConsent && (f.marketingConsent === 'no' ? '🚫 ไม่รับข่าวสาร/โปร' : '📣 รับข่าวสารได้'), f.source && `📣 ช่องทาง ${SOURCE_TH[f.source] || f.source}`,
    f.trade && `รถเทิร์น${f.trade.car ? ' ' + f.trade.car : ''}${f.trade.year ? ' ' + f.trade.year : ''}`].filter(Boolean).join(' · ')
}
