// (v1.0.2874) ถามเรื่องเอกสารที่โยนให้ AI: "เอกสารไหนยังไม่บันทึก" · "ประกาศล่าสุดว่ายังไง" · "ส่งเอกสารเคลมภายในวันไหน" · "สลิปที่รอตรวจมีกี่ใบ"
// ฟังก์ชันล้วน ใช้ทั้ง LAMI (opsQuestions) และ LINE (lineOps)
import { dmy } from './format.js'
import { finDocsPending } from './finDocList.js'

const TOPIC = { campaign: /แคมเปญ|โปร/, finance_rate: /ดอกเบี้ย|เรท/, price_list: /ราคา|สเปค/, sales_target: /เป้า/, stock_list: /รถเข้า|ใบส่งรถ/, knowledge: /ประกาศ|หนังสือเวียน|นโยบาย|คู่มือ/ }
/** ใครขาดเอกสาร(ไฟแนนซ์)บ้าง */
export const isFinDocsWho = q => /^(?:มี)?(?:ใคร|ลูกค้าคนไหน|คนไหน|ลูกค้า)(?:ที่)?(?:ยัง)?(?:ขาดเอกสาร(?:ไฟแนนซ์)?|(?:ส่ง)?เอกสาร(?:ไฟแนนซ์)?(?:ยัง)?ไม่ครบ|(?:ยัง)?ส่งเอกสารไม่ครบ)$|^(?:เอกสารไฟแนนซ์(?:ของ)?ใคร(?:ยัง)?(?:ขาด|ไม่ครบ)|ใบยื่นไฟแนนซ์(?:ไหน|ที่)(?:ยัง)?(?:ขาดเอกสาร|เอกสารไม่ครบ))$/.test(String(q || '').replace(/\s+/g, '').replace(/[?？]+$/, '').replace(/(?:ครับ|ค่ะ|คะ|บ้าง|อยู่)+$/, ''))
/** apps = finance_applications ที่คนนี้ดูได้ */
export function finDocsWhoAnswer(apps = []) {
  const l = finDocsPending(apps).sort((a, b) => a.pg.missing.length - b.pg.missing.length)
  if (!l.length) return { n: 0, text: '✅ ไม่มีใบยื่นไฟแนนซ์ที่เอกสารไม่ครบ' }
  return { n: l.length, text: [`📄 ใบยื่นไฟแนนซ์ที่เอกสารยังไม่ครบ ${l.length} ราย (ใกล้ครบขึ้นก่อน)`, ...l.slice(0, 10).map(({ a, pg }) => `• ${a.custName || 'ลูกค้า'}${a.bank ? ` (${a.bank})` : ''} · ได้ ${pg.have.length}/${pg.need.length} · ขาด ${pg.missing.slice(0, 3).join(', ')}${pg.missing.length > 3 ? ` +${pg.missing.length - 3}` : ''}`), ...(l.length > 10 ? [`…และอีก ${l.length - 10} ราย`] : []), '💡 โยนรูปเอกสารให้ AI ระบบติ๊กให้เอง'].join('\n') }
}
/** คำถาม → { kind:'docask', mode:'unsaved'|'list'|'latest'|'dates', … } | { kind:'slipwait' } | null */
export function docAskSpec(q) {
  const z = String(q || '').replace(/\s+/g, '').replace(/[?？]+$/, '').replace(/(?:ครับ|ค่ะ|คะ|บ้าง)+$/, '')
  if (z.length < 6 || z.length > 60) return null
  if (isFinDocsWho(q)) return { kind: 'findocswho' }
  if (/^(?:มี)?(?:สลิป|ใครส่งสลิป)/.test(z) && /รอตรวจ|รอการเงิน|รอยืนยัน|ยังไม่(?:ได้)?(?:ตรวจ|ยืนยัน)|ค้าง|ใครส่งสลิป/.test(z)) return { kind: 'slipwait' }
  if (/(?:เอกสาร|ไฟล์)/.test(z) && /ยังไม่(?:ได้)?(?:กด)?บันทึก|(?:ค้าง|รอ)(?:กด)?บันทึก/.test(z)) return { kind: 'docask', mode: 'unsaved' }
  if (/(?:กำหนด|ภายใน|วันสุดท้าย|ต้องส่ง|ถึงวันไหน).*|^ส่ง/.test(z) && /เอกสารเคลม|เคลมแคมเปญ|ส่งเคลม|เอกสารแคมเปญ/.test(z) && /วันไหน|เมื่อไหร่|เมื่อไร|วันที่เท่าไหร่|กำหนด|วันสุดท้าย/.test(z)) return { kind: 'docask', mode: 'dates', word: 'เคลม' }
  if (/^(?:กำหนดการ|วันกำหนด|วันสำคัญ)(?:จาก|ใน|ตาม)(?:เอกสาร|ประกาศ)/.test(z)) return { kind: 'docask', mode: 'dates' }
  if (/^(?:สรุป|อ่าน|ขอ|ดู|เปิด)?(?:ประกาศ|หนังสือเวียน|นโยบาย|คู่มือ)(?:จาก\S{1,12})?(?:ล่าสุด|ใหม่ล่าสุด|ฉบับล่าสุด)/.test(z)) return { kind: 'docask', mode: 'latest', cat: 'knowledge' }
  if (/(?:อัปโหลด|อัพโหลด|โยน|ที่อ่าน|เอกสาร).*ล่าสุด/.test(z) && !/ของ|ใบเสนอ|ใบจอง/.test(z)) return { kind: 'docask', mode: 'latest', cat: Object.keys(TOPIC).find(k => TOPIC[k].test(z)) || '' }
  if (/^(?:สรุป)?(?:เอกสาร|ไฟล์)(?:ที่)?(?:ทีม|เรา|ฉัน)?(?:อ่าน|โยน|ส่งให้AI|ให้AIอ่าน|AIอ่าน)/i.test(z) || /^(?:วันนี้|เมื่อวาน)?AIอ่านเอกสาร/i.test(z)) return { kind: 'docask', mode: 'list', day: /เมื่อวาน/.test(z) ? 'yesterday' : /สัปดาห์|อาทิตย์|7วัน/.test(z) ? 'week' : 'today' }
  return null
}

const bkk = v => { const d = v?.toDate ? v.toDate() : new Date(v || 0); return Number.isNaN(+d) || !+d ? '' : new Date(+d + 7 * 36e5).toISOString().slice(0, 10) }
const add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10)
const cut = (t, n) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s }
const DRAFT = ['read']

/** docs = ai_documents · tasks = งานในปฏิทิน · cats = DOC_CATEGORIES (ไว้แสดงไอคอน/ชื่อ) · see(d) = เอกสารที่คนนี้ดูได้ · mine(d) = เอกสารที่ตัวเองส่ง */
export function docAskAnswer({ docs = [], tasks = [], cats = {} } = {}, spec = {}, { today = '', see = () => true, mine = () => true } = {}) {
  const live = (docs || []).filter(d => d && !d.deleted && see(d)).map(d => ({ d, day: bkk(d.createdAt) })).sort((a, b) => b.day.localeCompare(a.day))
  const row = ({ d }) => `• ${cats[d.category]?.icon || '📄'} ${cut(d.title || cats[d.category]?.label || 'เอกสาร', 60)}${d.customerName ? ` · ${cut(d.customerName, 30)}` : ''}`
  const max = 8, more = n => n > max ? [`…และอีก ${n - max} รายการ`] : []
  if (spec.mode === 'unsaved') {
    const l = live.filter(x => DRAFT.includes(x.d.status) && mine(x.d) && x.day >= add(today, -14))
    if (!l.length) return { n: 0, text: '✅ ไม่มีเอกสารที่ค้างบันทึกใน 14 วันที่ผ่านมา' }
    return { n: l.length, text: [`📥 เอกสารที่ AI อ่านแล้ว ยังไม่กดบันทึก ${l.length} รายการ`, ...l.slice(0, max).map(x => `${row(x)} · ${dmy(x.day)}`), ...more(l.length), '💡 เปิดหน้า "โยนเอกสารให้ AI" แล้วกด ✅ บันทึก'].join('\n') }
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
  const from = spec.day === 'yesterday' ? add(today, -1) : spec.day === 'week' ? add(today, -6) : today, to = spec.day === 'yesterday' ? from : today
  const label = { yesterday: 'เมื่อวาน', week: '7 วันล่าสุด' }[spec.day] || 'วันนี้', l = live.filter(x => x.day >= from && x.day <= to && x.d.status !== 'error')
  if (!l.length) return { n: 0, text: `📥 ${label}ยังไม่มีเอกสารที่ AI อ่าน` }
  const wait = l.filter(x => DRAFT.includes(x.d.status)).length
  return { n: l.length, text: [`📥 เอกสารที่ AI อ่าน${label} ${l.length} รายการ${wait ? ` · ยังไม่บันทึก ${wait}` : ''}`, ...l.slice(0, max).map(x => `${row(x)}${DRAFT.includes(x.d.status) ? ' · ⏳ ยังไม่บันทึก' : ''}${x.d.byName ? ` · 👤 ${cut(x.d.byName, 20)}` : ''}`), ...more(l.length)].join('\n') }
}
