// (v1.0.2874) ถามเรื่องเอกสารที่โยนให้ AI: "เอกสารไหนยังไม่บันทึก" · "ประกาศล่าสุดว่ายังไง" · "ส่งเอกสารเคลมภายในวันไหน" · "สลิปที่รอตรวจมีกี่ใบ"
// ฟังก์ชันล้วน ใช้ทั้ง LAMI (opsQuestions) และ LINE (lineOps)
import { dmy } from './format.js'
import { finDocsPending, finDocsReady } from './finDocList.js'

// คำอังกฤษเว้นวรรคหัวท้าย ("ส่ง Statement ผ่าน AI")
const gap = w => /^[A-Za-z]/.test(w) ? ` ${w} ` : w

const TOPIC = { campaign: /แคมเปญ|โปร/, finance_rate: /ดอกเบี้ย|เรท/, price_list: /ราคา|สเปค/, sales_target: /เป้า/, stock_list: /รถเข้า|ใบส่งรถ/, knowledge: /ประกาศ|หนังสือเวียน|นโยบาย|คู่มือ/ }
/** ใครขาดเอกสาร(ไฟแนนซ์)บ้าง */
export const isFinDocsWho = q => /^(?:มี)?(?:ใคร|ลูกค้าคนไหน|คนไหน|ลูกค้า)(?:ที่)?(?:ยัง)?(?:ขาดเอกสาร(?:ไฟแนนซ์)?|(?:ส่ง)?เอกสาร(?:ไฟแนนซ์)?(?:ยัง)?ไม่ครบ|(?:ยัง)?ส่งเอกสารไม่ครบ)$|^(?:เอกสารไฟแนนซ์(?:ของ)?ใคร(?:ยัง)?(?:ขาด|ไม่ครบ)|เอกสาร(?:ไฟแนนซ์)?(?:ของ)?ลูกค้า(?:คนไหน|ที่)?(?:ยัง)?(?:ขาด|ไม่ครบ)|ใบยื่นไฟแนนซ์(?:ไหน|ที่)(?:ยัง)?(?:ขาดเอกสาร|เอกสารไม่ครบ))$/.test(String(q || '').replace(/\s+/g, '').replace(/[?？]+$/, '').replace(/(?:ครับ|ค่ะ|คะ|บ้าง|อยู่)+$/, ''))
const DOC_WORD = { 'บัตรประชาชน': /บัตรประชาชน/, 'ทะเบียนบ้าน': /ทะเบียนบ้าน/, 'สลิปเงินเดือน': /สลิปเงินเดือน|รับรองเงินเดือน/, 'Statement': /statement|สเตท|เดินบัญชี/i, 'รายงานเครดิตบูโร': /บูโร/, 'ใบขับขี่': /ขับขี่/, '50 ทวิ': /50\s*ทวิ|หัก ณ ที่จ่าย/ }
const docWord = w => /บูโร/.test(w) ? 'รายงานเครดิตบูโร' : /ขับขี่/.test(w) ? 'ใบขับขี่' : /ทวิ/.test(w) ? '50 ทวิ' : /บัตร/.test(w) ? 'บัตรประชาชน' : /ทะเบียนบ้าน/.test(w) ? 'ทะเบียนบ้าน' : /สลิป/.test(w) ? 'สลิปเงินเดือน' : 'Statement'
/** apps = finance_applications ที่คนนี้ดูได้ */
export function finDocsWhoAnswer(apps = [], { ready = false, today = '', doc = '' } = {}) {
  if (ready) { // (v1.0.2926) เอกสารครบแล้วแต่ยังไม่ยื่น
    const r = finDocsReady(apps, today).sort((a, b) => b.days - a.days)
    if (!r.length) return { n: 0, text: '✅ ไม่มีใครที่เอกสารครบแล้วค้างยังไม่ยื่นไฟแนนซ์' }
    return { n: r.length, text: [`📤 เอกสารครบแล้ว ยังไม่ยื่นไฟแนนซ์ ${r.length} ราย`, ...r.slice(0, 10).map(({ a, days }) => `• ${a.custName || '-'}${a.bank ? ` · ${a.bank}` : ''}${days ? ` · ค้าง ${days} วัน` : ''}`), ...(r.length > 10 ? [`…อีก ${r.length - 10} ราย`] : []), '💡 ส่งธนาคารแล้วพิมพ์ "ยื่นไฟแนนซ์ ชื่อ"'].join('\n') }
  }
  const l = finDocsPending(apps).sort((a, b) => a.pg.missing.length - b.pg.missing.length)
  if (doc) { // (v1.0.2951) ถามเจาะเอกสารอย่างเดียว "ใครยังขาดสลิปเงินเดือน"
    const re = DOC_WORD[doc] || new RegExp(doc), x = l.filter(({ pg }) => pg.missing.some(v => re.test(v)))
    if (!x.length) return { n: 0, text: `✅ ไม่มีใบยื่นไฟแนนซ์ที่ขาด${doc}` }
    return { n: x.length, text: [`📄 ยังขาด${doc} ${x.length} ราย`, ...x.slice(0, 10).map(({ a, pg }) => `• ${a.custName || 'ลูกค้า'}${a.bank ? ` (${a.bank})` : ''}${pg.missing.length > 1 ? ` · ขาดทั้งหมด ${pg.missing.length} อย่าง` : ' · ขาดใบนี้ใบเดียว'}`), ...(x.length > 10 ? [`…อีก ${x.length - 10} ราย`] : []), '💡 ได้รูปแล้วโยนให้ AI อ่าน ระบบติ๊กเอกสารให้เอง'].join('\n') }
  }
  if (!l.length) return { n: 0, text: '✅ ไม่มีใบยื่นไฟแนนซ์ที่เอกสารไม่ครบ' }
  return { n: l.length, text: [`📄 ใบยื่นไฟแนนซ์ที่เอกสารยังไม่ครบ ${l.length} ราย (ใกล้ครบขึ้นก่อน)`, ...l.slice(0, 10).map(({ a, pg }) => `• ${a.custName || 'ลูกค้า'}${a.bank ? ` (${a.bank})` : ''} · ได้ ${pg.have.length}/${pg.need.length} · ขาด ${pg.missing.slice(0, 3).join(', ')}${pg.missing.length > 3 ? ` +${pg.missing.length - 3}` : ''}`), ...(l.length > 10 ? [`…และอีก ${l.length - 10} ราย`] : []), '💡 โยนรูปเอกสารให้ AI ระบบติ๊กให้เอง'].join('\n') }
}
/** คำถาม → { kind:'docask', mode:'unsaved'|'list'|'latest'|'dates', … } | { kind:'slipwait' } | null */
export function docAskSpec(q) {
  const z = String(q || '').replace(/\s+/g, '').replace(/[?？]+$/, '').replace(/(?:ครับ|ค่ะ|คะ|บ้าง)+$/, '')
  if (z.length < 6 || z.length > 60) return null
  if (/^(?:มี)?(?:ใคร|ลูกค้า(?:คนไหน)?|คนไหน)?(?:ที่)?(?:ส่ง)?เอกสาร(?:ไฟแนนซ์)?ครบ(?:แล้ว)?(?:แต่)?ยังไม่(?:ได้)?(?:ยื่น|ส่ง)(?:ไฟแนนซ์|ธนาคาร|เคส)?$/.test(z)) return { kind: 'findocswho', ready: true }
  { const m = z.match(/^(?:มี)?(?:ใคร|ลูกค้าคนไหน|คนไหน|ลูกค้า)(?:ที่)?(?:ยัง)?(?:ขาด|ไม่มี|ไม่(?:ได้)?ส่ง|ค้างส่ง)(?:สำเนา)?(บัตรประชาชน|ทะเบียนบ้าน|สลิปเงินเดือน|สเตทเม้?น(?:ท์|ต์)|statement|รายการเดินบัญชี)(?:มา)?$/i)
    if (m) return { kind: 'findocswho', doc: docWord(m[1]) } }
  if (isFinDocsWho(q) || /^(?:มี)?(?:ใคร|ลูกค้าคนไหน|คนไหน)(?:ที่)?ยังไม่(?:ได้)?ส่ง(?:สำเนา)?(?:บัตรประชาชน|ทะเบียนบ้าน|สลิปเงินเดือน|สเตทเม้?นท์|statement|เอกสารไฟแนนซ์)(?:มา)?$/i.test(z)) return { kind: 'findocswho' }
  // (v1.0.2964) "ใครส่งสลิปเงินเดือนมาแล้ว" → จากเอกสารที่ AI อ่านและบันทึกแล้ว
  { const m = z.match(/^(?:มี)?(?:ใคร|ลูกค้าคนไหน|คนไหน|ลูกค้า)(?:ที่)?(?:ส่ง|มี|ให้)(?:สำเนา)?(บัตรประชาชน|ทะเบียนบ้าน|สลิปเงินเดือน|หนังสือรับรองเงินเดือน|สเตทเมนท์|statement|(?:รายงาน|ผล|ใบ)?(?:เครดิต)?บูโร|ใบขับขี่|50ทวิ)(?:เข้า)?(?:มา)?แล้ว/i)
    if (m) return { kind: 'docask', mode: 'hasdoc', word: /รับรอง/.test(m[1]) ? 'รับรองเงินเดือน' : docWord(m[1]) } }
  if (/รูป(?:เบลอ|มืด|ไม่ชัด|เอียง).*(?:อ่าน|ได้)/.test(z)) return { kind: 'docask', mode: 'failed' }
  // (v1.0.2967) "ทำใบเสนอ/ใบจอง/ยื่นไฟแนนซ์จากเอกสารล่าสุด" · "บันทึกแล้วทำอะไรต่อ" → ใบล่าสุดของฉัน + คำสั่งถัดไป
  { const m = z.match(/^(?:ช่วย|ขอ)?(?:ทำ|ออก|เปิด|สร้าง)?(ใบเสนอ(?:ราคา)?|ใบจอง|จอง|ยื่นไฟแนนซ์|ใบยื่นไฟแนนซ์|นัดลองขับ|นัดทดลองขับ)(?:จาก|ตาม)(?:ข้อมูล(?:ใน)?)?(?:เอกสาร|ไฟล์|รูป|บัตร|ใบ|สลิป)(?:ล่าสุด|เมื่อกี้|นี้|ที่(?:เพิ่ง)?(?:โยน|ส่ง)(?:ไป|มา)?)(?:ให้|เลย)?$/)
    if (m) return { kind: 'docask', mode: 'next', want: /เสนอ/.test(m[1]) ? 'quote' : /ไฟแนนซ์/.test(m[1]) ? 'finance' : /ลองขับ/.test(m[1]) ? 'drive' : 'booking' } }
  if (/^(?:โยน|ส่ง|บันทึก|อ่าน)(?:เอกสาร|ไฟล์|รูป)?(?:เสร็จ)?แล้ว(?:ให้|จะ|ต้อง|ควร)?ทำ(?:อะไร|ยังไง|ไง)ต่อ(?:ดี|ได้)?$|^(?:เอกสาร|ไฟล์)(?:ล่าสุด|เมื่อกี้)(?:ต้อง|ควร|ให้)?ทำ(?:อะไร|ยังไง|ไง)ต่อ(?:ดี|ได้)?$/.test(z)) return { kind: 'docask', mode: 'next', want: '' }
  // (v1.0.2887) หาเอกสารจากคำ · ลบ/ยกเลิกเอกสารล่าสุด · อ่านไม่ออก · ช่วงสัปดาห์/เดือน · โปรที่โยนบันทึกหรือยัง · ราคาใหม่
  { const m = z.match(/^(?:ช่วย|ขอ)?(?:หา|ค้นหา|ค้น)(?:เอกสาร|ประกาศ|ไฟล์|หนังสือเวียน)(?:ที่)?(?:เรื่อง|เกี่ยวกับ|พูดถึง)?(.{2,30})$/) || z.match(/^(?:มี)?(?:เอกสาร|ประกาศ|หนังสือเวียน)(?:ที่)?(?:เรื่อง|เกี่ยวกับ|พูดถึง)(.{2,30}?)(?:ไหม|มั้ย|อยู่ไหน|ว่ายังไง|ว่าไง)?$/)
    if (m && !/^(?:ของ|ลูกค้า|ล่าสุด|วันนี้|เมื่อวาน)/.test(m[1])) return { kind: 'docask', mode: 'find', word: m[1].replace(/(?:หน่อย|ให้หน่อย|ให้ที)$/, '') } }
  if (/^(?:ลบ|ยกเลิก)(?:การ)?(?:บันทึก)?(?:เอกสาร|ไฟล์)(?:ใบ|ที่โยน|ที่บันทึก)?(?:ล่าสุด|เมื่อกี้|เมื่อกี๊)$/.test(z)) return { kind: 'docask', mode: 'undo' }
  if (/(?:เอกสาร|ไฟล์|ใบไหน|รูปไหน)(?:ที่)?(?:AI)?อ่านไม่(?:ออก|ได้|สำเร็จ)/i.test(z)) return { kind: 'docask', mode: 'failed' }
  if (/^(?:โปร|แคมเปญ|ราคา|สลิป|เอกสาร)(?:ที่)?(?:โยน|ส่ง)(?:เข้ามา|เข้าไป|มา|ไป)?(?:ให้AI)?(?:ได้)?บันทึก(?:แล้ว)?(?:หรือ)?(?:ยัง|ไหม)$/i.test(z)) return { kind: 'docask', mode: 'unsaved' }
  if (/^(?:เอกสาร|ไฟล์)(?:ของ)?(?:สัปดาห์|อาทิตย์|เดือน)นี้(?:มี)?(?:อะไร|กี่ใบ)?$/.test(z)) return { kind: 'docask', mode: 'list', day: /เดือน/.test(z) ? 'month' : 'week' }
  if (/^ราคา(?:รถ)?(?:ใหม่|ล่าสุด)?(?:มี)?อะไร(?:เปลี่ยน|ปรับ)(?:ไป)?$|^ราคา(?:รถ)?อัปเดตล่าสุด(?:เมื่อไหร่|วันไหน)$/.test(z)) return { kind: 'docask', mode: 'latest', cat: 'price_list' }
  // (v1.0.2885) ใบเสนอร้านอื่นกี่ใบ/ราคาเท่าไหร่ · สลิปเข้ากี่ใบ · ใครโยนเอกสาร · โยนเอกสารยังไง · แคมเปญที่เพิ่งเข้า
  const day = /เมื่อวาน/.test(z) ? 'yesterday' : /สัปดาห์|อาทิตย์|7วัน/.test(z) ? 'week' : /เดือน/.test(z) ? 'month' : 'today'
  if (/ใบเสนอ(?:ราคา)?(?:จาก|ของ)?(?:ร้านอื่น|คู่แข่ง|ที่อื่น)/.test(z) && /กี่ใบ|กี่ราย|กี่คน/.test(z)) return { kind: 'docask', mode: 'rival', day: day === 'today' && !/วันนี้/.test(z) ? 'month' : day }
  if (/^ลูกค้า(?:เรา)?(?:ได้|เจอ)(?:ราคา|ข้อเสนอ)(?:จาก|ของ)?(?:ร้านอื่น|คู่แข่ง|ที่อื่น)(?:มา)?(?:เท่าไหร่|เท่าไร|ยังไง)?$|^(?:ราคา|ข้อเสนอ)(?:จาก|ของ)?(?:ร้านอื่น|คู่แข่ง)(?:เท่าไหร่|เท่าไร|ยังไง|ล่าสุด)$/.test(z)) return { kind: 'docask', mode: 'rival', day: 'month' }
  if (/^(?:วันนี้|เมื่อวาน|เดือนนี้|(?:สัปดาห์|อาทิตย์)นี้)?(?:มี)?สลิป(?:โอน(?:เงิน)?)?(?:เข้า|ส่ง)(?:มา)?(?:วันนี้|เมื่อวาน|เดือนนี้|(?:สัปดาห์|อาทิตย์)นี้)?กี่(?:ใบ|รายการ)(?:วันนี้|เมื่อวาน|เดือนนี้|(?:สัปดาห์|อาทิตย์)นี้)?$/.test(z)) return { kind: 'docask', mode: 'list', cat: 'payment_slip', day }
  if (/^(?:ขอ)?(?:ดู|เปิด|หา)?สลิป(?:โอน(?:เงิน)?)?(?:ของ)?(?:วันนี้|เมื่อวาน|เดือนนี้|(?:สัปดาห์|อาทิตย์)นี้)$/.test(z)) return { kind: 'docask', mode: 'list', cat: 'payment_slip', day } // (v1.0.2913)
  if (/^(?:วันนี้|เมื่อวาน|(?:สัปดาห์|อาทิตย์)นี้)?(?:มี)?ใคร(?:ส่ง|โยน|อัปโหลด|อัพโหลด)(?:เอกสาร|ไฟล์)(?:เข้ามา|มา|เข้า|ให้AI)?(?:แล้ว)?(?:วันนี้|เมื่อวาน|(?:สัปดาห์|อาทิตย์)นี้)?$/i.test(z)) return { kind: 'docask', mode: 'list', day }
  if (/^(?:จะ|วิธี)?(?:ให้AI)?(?:อ่าน|โยน|ส่ง|อัปโหลด|อัพโหลด)(?:เอกสาร|ไฟล์)(?:ให้AI(?:อ่าน)?|เข้าระบบ)?(?:ยังไง|อย่างไร|ตรงไหน|ที่ไหน|ทางไหน|ได้ไง)$|^วิธี(?:อ่าน|โยน|ส่ง|อัปโหลด)(?:เอกสาร|ไฟล์)(?:ให้AI(?:อ่าน)?)?$|^(?:AI|โยนเอกสาร|ระบบ)(?:อ่าน|รับ)(?:เอกสาร|ไฟล์)(?:อะไร|แบบไหน)(?:ได้)?$/i.test(z)) return { kind: 'docask', mode: 'help' }
  if (/^(?:แคมเปญ|โปร)(?:โมชั่น)?(?:ที่)?(?:เพิ่ง|พึ่ง)(?:เข้า(?:มา)?|มา|ออก|อัปเดต)$/.test(z)) return { kind: 'docask', mode: 'latest', cat: 'campaign' }
  if (!/ใบจอง/.test(z) && /^(?:มี|(?:ขอ)?(?:ดู|เปิด)|ขอ)?(?:สลิป|ใครส่งสลิป)/.test(z) && /รอตรวจ|รอการเงิน|รอยืนยัน|ยังไม่(?:ได้)?(?:ตรวจ|ยืนยัน)|ค้าง|ใครส่งสลิป/.test(z)) return { kind: 'slipwait' }
  // (v1.0.2917) เอกสารที่ยังไม่รู้ว่าเป็นของใคร · บัตรประชาชนลูกค้าที่หมดอายุ
  if (/^(?:มี)?(?:เอกสาร|ไฟล์|สลิป)(?:ไหน|อะไร|ใบไหน)?(?:ที่)?(?:ยัง)?(?:ไม่(?:ได้)?(?:ผูก|ลิงก์|ลิงค์|ระบุ|จับคู่)(?:กับ)?(?:ลูกค้า|ใคร|ชื่อ)?|ไม่(?:รู้|มี|ทราบ)(?:ว่า)?(?:ของใคร|เจ้าของ|ชื่อลูกค้า))(?:มี)?(?:กี่ใบ|ไหม|อะไร)?$/.test(z)) return { kind: 'docask', mode: 'unlinked', ...(/^(?:มี)?สลิป/.test(z) ? { cat: 'payment_slip' } : {}) }
  if (/^(?:บัตร(?:ประชาชน)?)(?:ของ)?(?:ลูกค้า)?(?:ใคร|คนไหน)?(?:ที่)?(?:จะ|ใกล้)?หมดอายุ(?:แล้ว)?(?:มีใคร)?$|^(?:มี)?(?:ใคร|ลูกค้าคนไหน|ลูกค้า)(?:ที่)?บัตร(?:ประชาชน)?(?:จะ|ใกล้)?หมดอายุ(?:แล้ว)?$/.test(z)) return { kind: 'idexp' }
  if (/(?:เอกสาร|ไฟล์)/.test(z) && /ยังไม่(?:ได้)?(?:กด)?บันทึก|(?:ค้าง|รอ)(?:กด)?บันทึก/.test(z)) return { kind: 'docask', mode: 'unsaved' }
  if (/(?:กำหนด|ภายใน|วันสุดท้าย|ต้องส่ง|ถึงวันไหน).*|^ส่ง/.test(z) && /เอกสารเคลม|เคลมแคมเปญ|ส่งเคลม|เอกสารแคมเปญ/.test(z) && /วันไหน|เมื่อไหร่|เมื่อไร|วันที่เท่าไหร่|กำหนด|วันสุดท้าย/.test(z)) return { kind: 'docask', mode: 'dates', word: 'เคลม' }
  if (/^(?:กำหนดการ|วันกำหนด|วันสำคัญ)(?:จาก|ใน|ตาม)(?:เอกสาร|ประกาศ)/.test(z)) return { kind: 'docask', mode: 'dates' }
  if (/^(?:สรุป|อ่าน|ขอ|ดู|เปิด)?(?:ประกาศ|หนังสือเวียน|นโยบาย|คู่มือ)(?:จาก\S{1,12})?(?:ล่าสุด|ใหม่ล่าสุด|ฉบับล่าสุด)/.test(z)) return { kind: 'docask', mode: 'latest', cat: 'knowledge' }
  if (/^(?:ใบส่งรถ|ใบแจ้งรถเข้า|รายการรถเข้า|ล็อตรถเข้า)(?:ล่าสุด|รอบล่าสุด|ใหม่)/.test(z)) return { kind: 'docask', mode: 'latest', cat: 'stock_list' } // (v1.0.3123)
  if (/^ล่าสุดส่งเอกสาร/.test(z)) return { kind: 'docask', mode: 'latest', cat: '' }
  if (/(?:อัปโหลด|อัพโหลด|โยน|ที่อ่าน|เอกสาร).*ล่าสุด/.test(z) && !/ของ|ใบเสนอ|ใบจอง/.test(z)) return { kind: 'docask', mode: 'latest', cat: Object.keys(TOPIC).find(k => TOPIC[k].test(z)) || '' }
  if (/^(?:สรุป)?(?:เอกสาร|ไฟล์)(?:ที่)?(?:ทีม|เรา|ฉัน)?(?:อ่าน|โยน|ส่งให้AI|ให้AIอ่าน|AIอ่าน|อัปโหลด|อัพโหลด|(?:ส่ง)?เข้ามา|บันทึก(?:ไว้)?)(?:วันนี้|เมื่อวาน|(?:สัปดาห์|อาทิตย์)นี้|เดือนนี้)/i.test(z) || /^(?:มี)?(?:เอกสาร|ไฟล์)(?:ของ|ที่เข้ามา)?(?:วันนี้|เมื่อวาน)(?:มี)?(?:อะไร(?:บ้าง)?|กี่ใบ)?$/.test(z) || /^(?:สรุป)?(?:เอกสาร|ไฟล์)(?:ที่)?(?:ทีม|เรา|ฉัน)?(?:อ่าน|โยน|ส่งให้AI|ให้AIอ่าน|AIอ่าน)/i.test(z) || /^(?:วันนี้|เมื่อวาน)?AIอ่านเอกสาร/i.test(z)) return { kind: 'docask', mode: 'list', day }
  return null
}

const bkk = v => { const d = v?.toDate ? v.toDate() : new Date(v || 0); return Number.isNaN(+d) || !+d ? '' : new Date(+d + 7 * 36e5).toISOString().slice(0, 10) }
const add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10)
const cut = (t, n) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s }
const DRAFT = ['read']
// เอกสารที่ควรมีเจ้าของเป็นลูกค้าคนหนึ่ง
const PERSON = new Set(['customer_doc', 'booking_form', 'withdraw_form', 'delivery_form', 'csat_form', 'testdrive_form', 'own_quote', 'rival_quote', 'trade_in', 'finance_result', 'payment_slip', 'insurance_policy', 'chat_capture']) // ชุดเดียวกับ PERSON_CATEGORIES (docReader.js ใหญ่ ไม่ดึงมาทั้งไฟล์)
/** (v1.0.2917) บัตรประชาชนลูกค้าที่หมดอายุ/ใกล้หมดใน 30 วัน (ยื่นไฟแนนซ์ จดทะเบียนไม่ได้) · done(c) = ส่งมอบแล้ว ไม่ต้องตาม */
export function idExpAnswer(customers = [], { today = '', done = () => false } = {}) {
  const lim = add(today, 30), l = (customers || []).filter(c => c && !c.deleted && !c.isLost && /^\d{4}-\d{2}-\d{2}/.test(String(c.idExpiry || '')) && String(c.idExpiry).slice(0, 10) <= lim && !done(c)).sort((a, b) => String(a.idExpiry).localeCompare(String(b.idExpiry)))
  if (!l.length) return { n: 0, text: '✅ ไม่มีลูกค้าที่บัตรประชาชนหมดอายุหรือใกล้หมดใน 30 วัน (นับจากบัตรที่ AI อ่านแล้ว)' }
  return { n: l.length, text: [`🪪 บัตรประชาชนหมดอายุ/ใกล้หมด ${l.length} คน`, ...l.slice(0, 10).map(c => { const d = String(c.idExpiry).slice(0, 10); return `• ${[c.firstName, c.lastName].filter(Boolean).join(' ')} · ${d < today ? '⛔ หมดแล้ว' : '⏳ หมด'} ${dmy(d)}${c.phone ? ` · ${c.phone}` : ''}` }), ...(l.length > 10 ? [`…และอีก ${l.length - 10} คน`] : []), '💡 ขอรูปบัตรใบใหม่ก่อนยื่นไฟแนนซ์ ส่งมาให้ AI อ่าน ระบบอัปเดตวันหมดอายุให้'].join('\n') }
}
export const DOC_HELP = ['📥 โยนเอกสารให้ AI อ่านได้ 2 ทาง', '1. LINE: ส่งรูปหรือไฟล์ในแชต LINE ของร้าน แล้วแตะ ✅ บันทึก', '2. แอป: เมนู "โยนเอกสารให้ AI" ลากไฟล์มาวางหรือถ่ายรูป ส่งพร้อมกันได้ถึง 100 ไฟล์', '', 'อ่านได้: รูป · PDF · Excel · Word · PowerPoint · CSV · อีเมล', 'เช่น โปรแบรนด์ ตารางดอกเบี้ย ราคารถ บัตรประชาชน สลิป ใบจอง ใบเสนอร้านอื่น', '', '💡 ไฟล์ติดรหัสให้เปิดในแอป'].join('\n')

/** docs = ai_documents · tasks = งานในปฏิทิน · cats = DOC_CATEGORIES (ไว้แสดงไอคอน/ชื่อ) · see(d) = เอกสารที่คนนี้ดูได้ · mine(d) = เอกสารที่ตัวเองส่ง */
export function docAskAnswer({ docs = [], tasks = [], cats = {} } = {}, spec = {}, { today = '', see = () => true, mine = () => true } = {}) {
  const live = (docs || []).filter(d => d && !d.deleted && see(d)).map(d => ({ d, day: bkk(d.createdAt) })).sort((a, b) => b.day.localeCompare(a.day))
  const row = ({ d }) => `• ${cats[d.category]?.icon || '📄'} ${cut(d.title || cats[d.category]?.label || 'เอกสาร', 60)}${d.customerName ? ` · ${cut(d.customerName, 30)}` : ''}`
  const max = 8, more = n => n > max ? [`…และอีก ${n - max} รายการ`] : []
  if (spec.mode === 'find') {
    const n = v => String(v || '').replace(/\s+/g, '').toLowerCase(), w = n(spec.word)
    const l = live.filter(x => x.d.status !== 'error').map(x => { const kp = Array.isArray(x.d.keyPoints) ? x.d.keyPoints : [], hit = kp.find(k => n(k).includes(w)); return { x, hit, s: n(x.d.title).includes(w) ? 2 : hit || n(x.d.summary).includes(w) || n(x.d.models).includes(w) || n(x.d.memory).includes(w) ? 1 : 0 } }).filter(y => y.s).sort((a, b) => b.s - a.s)
    if (!l.length) return { n: 0, text: `🔍 ไม่พบเอกสารที่พูดถึง "${spec.word}"\n💡 ลองคำสั้นลง หรือโยนเอกสารนั้นให้ AI อ่านก่อน` }
    return { n: l.length, text: [`🔍 เอกสารที่พูดถึง "${spec.word}" ${l.length} รายการ`, ...l.slice(0, 5).map(({ x, hit }) => `${row(x)} · ${dmy(x.day)}${hit || x.d.summary ? `\n   ${cut(hit || x.d.summary, 130)}` : ''}`), ...(l.length > 5 ? [`…และอีก ${l.length - 5} รายการ`] : [])].join('\n') }
  }
  if (spec.mode === 'hasdoc') {
    const re = DOC_WORD[spec.word] || new RegExp(spec.word), seen = new Set()
    const l = live.filter(x => x.d.status === 'saved' && x.d.category === 'customer_doc' && mine(x.d) && (x.d.savedTo?.docTypes || []).some(t => re.test(t)))
      .map(x => ({ x, name: x.d.savedTo?.customerName || x.d.customerName || '' })).filter(o => o.name && !seen.has(o.name) && seen.add(o.name))
    if (!l.length) return { n: 0, text: `📄 ยังไม่มีลูกค้าที่ส่ง${gap(spec.word)}ผ่าน AI\n💡 ถาม "ใครยังขาด${spec.word}" ดูใบยื่นไฟแนนซ์ที่ยังไม่ครบ` }
    return { n: l.length, text: [`📄 ส่ง${spec.word}มาแล้ว ${l.length} คน (จากเอกสารที่บันทึกแล้ว)`, ...l.slice(0, max).map(o => `• ${cut(o.name, 40)} · ${dmy(o.x.day)}`), ...more(l.length)].join('\n') }
  }
  if (spec.mode === 'next') {
    const x = live.find(y => mine(y.d) && y.d.status !== 'error'), d = x?.d
    if (!d) return { n: 0, text: '📄 ยังไม่มีเอกสารที่คุณโยนไว้\n📸 โยนรูปหรือไฟล์ให้ AI อ่านก่อน แล้วพิมพ์คำนี้อีกครั้ง' }
    const name = String(d.savedTo?.customerName || d.customerName || '').trim(), who = name.split(/\s+/)[0]
    if (DRAFT.includes(d.status)) return { n: 1, text: `${row(x)} · ${dmy(x.day)}\n⏳ ยังไม่บันทึก กดบันทึกก่อนครับ แล้วปุ่มทำต่อ (ใบเสนอ ใบจอง ไฟแนนซ์) จะขึ้นให้เอง\n💡 ใน LINE พิมพ์: บันทึกเอกสารล่าสุด` }
    if (!name || !PERSON.has(d.category)) return { n: 1, text: `${row(x)} · ${dmy(x.day)}\n${PERSON.has(d.category) ? 'ℹ️ เอกสารนี้ยังไม่ได้ผูกกับลูกค้า\n💡 พิมพ์: เอกสารล่าสุดเป็นของ ชื่อลูกค้า' : 'ℹ️ เป็นเอกสารของร้าน ข้อมูลไปอยู่หน้างานที่เกี่ยวข้องแล้ว ไม่ต้องทำต่อครับ'}` }
    const CMD = { quote: ['📝 ออกใบเสนอ', `ทำใบเสนอให้ ${who}`], booking: ['🧾 ทำใบจอง', `ทำใบจองให้ ${who}`], finance: ['🏦 ยื่นไฟแนนซ์', `ยื่นไฟแนนซ์ให้ ${who}`], drive: ['🚗 นัดลองขับ', `นัดลองขับ ${who} พรุ่งนี้ 10:00`] }
    const l = spec.want ? [CMD[spec.want]] : [...({ own_quote: ['booking', 'finance'], booking_form: ['finance'], finance_result: ['booking'], payment_slip: [], insurance_policy: [], delivery_form: [], withdraw_form: [], csat_form: [], testdrive_form: ['quote', 'booking'] }[d.category] || ['quote', 'finance', 'drive']).map(k => CMD[k])]
    return { n: 1, text: [`${row(x)} · ${dmy(x.day)} · ✅ บันทึกแล้ว`, l.length ? `👉 ทำต่อของ ${cut(name, 40)} พิมพ์:` : `👉 ดูเรื่องที่ต้องทำต่อ พิมพ์: ${who}ต้องทำอะไรต่อ`, ...l.map(([k, c]) => `${k}: ${c}`)].join('\n') }
  }
  if (spec.mode === 'undo') {
    const x = live.find(y => mine(y.d))
    if (!x) return { n: 0, text: '📄 ยังไม่มีเอกสารที่คุณโยนไว้' }
    return { n: 1, text: `${row(x)} · ${dmy(x.day)}${DRAFT.includes(x.d.status) ? ' · ⏳ ยังไม่บันทึก' : x.d.status === 'saved' ? ' · ✅ บันทึกแล้ว' : ''}\n🗑 ${x.d.code ? `ลบใน LINE พิมพ์: ลบเอกสาร ${x.d.code}\n` : ''}หรือเปิดหน้า "โยนเอกสารให้ AI" แล้วกดเอกสารนี้ เพื่อลบหรือยกเลิกการบันทึก` }
  }
  // ไฟล์ที่อ่านไม่ออกไม่ถูกเก็บในระบบ (บอกทันทีตอนส่ง) จึงตอบวิธีแก้ ไม่ใช่จำนวน
  if (spec.mode === 'failed') return { n: 1, text: '⚠️ ไฟล์ที่อ่านไม่ออก ระบบแจ้งทันทีตอนส่ง และไม่ได้เก็บไว้\n• รูปเบลอ/มืด: ถ่ายใหม่ให้เห็นครบทั้งใบ\n• PDF ติดรหัส: เปิดในแอปหน้า "โยนเอกสารให้ AI" แล้วใส่รหัส\n• เน็ตหลุด: ในแอปกด 🔄 ลองใหม่ทั้งหมด' }
  if (spec.mode === 'help') return { n: 1, text: DOC_HELP }
  if (spec.mode === 'unsaved') {
    const l = live.filter(x => DRAFT.includes(x.d.status) && mine(x.d) && x.day >= add(today, -14))
    if (!l.length) return { n: 0, text: '✅ ไม่มีเอกสารที่ค้างบันทึกใน 14 วันที่ผ่านมา' }
    return { n: l.length, text: [`📥 เอกสารที่ AI อ่านแล้ว ยังไม่กดบันทึก ${l.length} รายการ`, ...l.slice(0, max).map(x => `${row(x)} · ${dmy(x.day)}`), ...more(l.length), '💡 เปิดหน้า "โยนเอกสารให้ AI" แล้วกด ✅ บันทึก'].join('\n') }
  }
  if (spec.mode === 'unlinked') {
    const l = live.filter(x => x.d.status === 'saved' && PERSON.has(x.d.category) && (!spec.cat || x.d.category === spec.cat) && mine(x.d) && !x.d.savedTo?.customerId && x.day >= add(today, -60))
    if (!l.length) return { n: 0, text: '✅ เอกสารของลูกค้าใน 60 วันนี้ผูกกับลูกค้าครบทุกใบ' }
    return { n: l.length, text: [`🔗 เอกสารที่ยังไม่ผูกลูกค้า ${l.length} ใบ`, ...l.slice(0, max).map(x => `${row(x)} · ${dmy(x.day)}${x.d.code ? ` · ${x.d.code}` : ''}`), ...more(l.length), l[0].d.code ? `💡 รู้แล้วว่าของใคร พิมพ์ใน LINE: บันทึกเอกสาร ${l[0].d.code} ของ <ชื่อลูกค้า>` : '💡 เปิดหน้าโยนเอกสารให้ AI แตะเอกสาร แล้วเลือกลูกค้า'].join('\n') }
  }
  if (spec.mode === 'dates') {
    const w = spec.word || ''
    const l = (tasks || []).filter(t => t && !t.deleted && !['done', 'cancelled'].includes(t.status) && String(t.title || '').startsWith('📌') && String(t.dueDate || '').slice(0, 10) >= today && (!w || `${t.title} ${t.desc || ''}`.includes(w)))
      .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))
    if (!l.length) return { n: 0, text: `📌 ยังไม่มีกำหนดวัน${w ? `ส่งเอกสาร${w}` : ''}จากประกาศในระบบ\n💡 โยนรูปประกาศให้ AI ระบบเก็บวันกำหนดลงปฏิทินให้เอง` }
    const seen = new Set(), u = l.filter(t => { const k = t.dueDate + t.title; return seen.has(k) ? false : seen.add(k) })
    return { n: u.length, text: [`📌 วันกำหนดจากเอกสาร${w ? ` (${w})` : ''}`, ...u.slice(0, max).map(t => { const n = Math.round((Date.parse(String(t.dueDate).slice(0, 10)) - Date.parse(today)) / 864e5); return `• ${dmy(String(t.dueDate).slice(0, 10))} (${n === 0 ? 'วันนี้' : `อีก ${n} วัน`}) — ${cut(t.title.replace(/^📌\s*/u, ''), 90)}` }), ...more(u.length)].join('\n') }
  }
  if (spec.mode === 'latest') {
    const pool = live.filter(x => x.d.status !== 'error' && (spec.cat ? x.d.category === spec.cat || (spec.cat === 'knowledge' && ['campaign', 'finance_rate', 'sales_target'].includes(x.d.category)) : true))
    const x = (spec.cat === 'knowledge' && pool.find(y => y.d.category === 'knowledge')) || pool[0]
    if (!x) return { n: 0, text: `📄 ยังไม่มี${spec.cat ? cats[spec.cat]?.label || 'เอกสาร' : 'เอกสาร'}ในระบบ\n💡 โยนรูป/PDF ให้ AI อ่านได้เลย แล้วถามต่อจากเอกสารนั้นได้` }
    const d = x.d, kp = (Array.isArray(d.keyPoints) ? d.keyPoints : []).slice(0, 6).map(k => `• ${cut(k, 140)}`)
    return { n: 1, text: [`${cats[d.category]?.icon || '📄'} ล่าสุด: ${cut(d.title || '-', 90)} (${dmy(x.day)})`, d.validFrom || d.validTo ? `📅 ${d.validFrom ? dmy(d.validFrom) : ''}${d.validTo ? ` ถึง ${dmy(d.validTo)}` : ''}${d.validTo && d.validTo < today ? ' ⚠️ หมดเขตแล้ว' : ''}` : '', cut(d.summary, 500), ...kp].filter(Boolean).join('\n') }
  }
  const from = spec.day === 'yesterday' ? add(today, -1) : spec.day === 'month' ? `${today.slice(0, 7)}-01` : spec.day === 'week' ? add(today, -6) : today, to = spec.day === 'yesterday' ? from : today
  const label = { yesterday: 'เมื่อวาน', week: '7 วันล่าสุด', month: 'เดือนนี้' }[spec.day] || 'วันนี้', l = live.filter(x => x.day >= from && x.day <= to && x.d.status !== 'error' && (spec.mode !== 'rival' || (x.d.category === 'rival_quote' && x.d.rival)) && (!spec.cat || x.d.category === spec.cat))
  if (spec.mode === 'rival') {
    if (!l.length) return { n: 0, text: `🥊 ${label}ยังไม่มีใบเสนอร้านอื่นที่โยนให้ AI อ่าน\n💡 ลูกค้าเอาใบเสนอร้านอื่นมา ถ่ายรูปส่งได้เลย ระบบเทียบราคาให้` }
    const num = v => Number(v) || 0, disc = l.map(x => num(x.d.rival.discount)).filter(Boolean)
    return { n: l.length, text: [`🥊 ใบเสนอร้านอื่น${label} ${l.length} ใบ${disc.length ? ` · ลดเฉลี่ย ฿${Math.round(disc.reduce((s, v) => s + v, 0) / disc.length).toLocaleString('en-US')}` : ''}`,
      ...l.slice(0, max).map(x => { const v = x.d.rival; return `• ${cut(x.d.savedTo?.customerName || x.d.customerName || 'ไม่ระบุลูกค้า', 30)} · ${[v.dealer, v.brand, v.model].filter(Boolean).join(' ') || 'ไม่ระบุร้าน'}${num(v.price) ? ` ฿${num(v.price).toLocaleString('en-US')}` : ''}${num(v.discount) ? ` ลด ฿${num(v.discount).toLocaleString('en-US')}` : ''} · ${dmy(x.day)}` }), ...more(l.length)].join('\n') }
  }
  if (spec.cat) {
    const what = `${cats[spec.cat]?.icon || '📄'} ${spec.cat === 'payment_slip' ? 'สลิป' : cats[spec.cat]?.label || 'เอกสาร'}`
    return l.length ? { n: l.length, text: [`${what}ที่ AI อ่าน${label} ${l.length} ใบ`, ...l.slice(0, max).map(row), ...more(l.length)].join('\n') } : { n: 0, text: `${what}: ${label}ยังไม่มีที่โยนให้ AI อ่าน` }
  }
  if (!l.length) return { n: 0, text: `📥 ${label}ยังไม่มีเอกสารที่ AI อ่าน` }
  const wait = l.filter(x => DRAFT.includes(x.d.status)).length
  return { n: l.length, text: [`📥 เอกสารที่ AI อ่าน${label} ${l.length} รายการ${wait ? ` · ยังไม่บันทึก ${wait}` : ''}`, ...l.slice(0, max).map(x => `${row(x)}${DRAFT.includes(x.d.status) ? ' · ⏳ ยังไม่บันทึก' : ''}${x.d.byName ? ` · 👤 ${cut(x.d.byName, 20)}` : ''}`), ...more(l.length)].join('\n') }
}
