// (v1.0.2988) งานต่อจากเอกสาร: ลูกค้าที่โยนเอกสารเข้ามาแล้วแต่ยังไม่จอง → บอกก้าวถัดไปทีละคน
// ใช้ชุดเดียวกันทั้งหน้าโยนเอกสาร LAMI และ LINE · ฟังก์ชันล้วน (customers/docs = ที่ผู้ถามมีสิทธิ์เห็นเท่านั้น)
import { dmy } from './format.js'
import { personKey } from './personKey.js'
import { isCancelled } from './bookingStatus.js'
import { quotesByCustomer } from './customerSalesLines.js'
import { docsFor, docsProgress, finAppPrefillFromDoc, finDocsReady, pickFinApp } from './finDocList.js'

const full = c => [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || c.nickname || 'ลูกค้า'
const baht = v => '฿' + Math.round(Number(v) || 0).toLocaleString('en-US')
const p9 = v => { const d = String(v ?? '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
const dayOf = v => { const s = v?.toDate ? v.toDate().toISOString() : v?.seconds ? new Date(v.seconds * 1000).toISOString() : String(v || ''); const t = Date.parse(s); return /T/.test(s) && Number.isFinite(t) ? new Date(t + 7 * 36e5).toISOString().slice(0, 10) : s.slice(0, 10) }
const longAgo = (end, at) => !!end && !!at && (Date.parse(at) - Date.parse(end)) / 864e5 > 30
const BUY = ['customer_doc', 'payment_slip', 'finance_result', 'own_quote', 'rival_quote', 'trade_in', 'testdrive_form']
const RANK = { book: 0, finance: 1, retry: 2, quote: 3, docs: 4, wait: 5, call: 6 }

/** คำถาม → { kind:'docwork', m:'nobook'|'todo' } หรือ null */
export function docWorkAsk(q = '') {
  const s = String(q).replace(/\s+/g, '').replace(/[?？]+$/, '').replace(/(?:ครับ|คับ|ค่ะ|คะ|บ้าง|หน่อย|มีใคร|นะ)+$/, '')
  if (s.length < 8 || s.length > 50) return null
  if (/^(?:มี)?(?:ใคร|ลูกค้า(?:คนไหน)?|คนไหน)(?:บ้าง)?(?:ที่)?(?:ส่ง|โยน|ให้)เอกสาร(?:มา)?(?:แล้ว)?(?:แต่)?(?:ก็)?(?:ยัง)?ไม่(?:ได้)?(?:จอง|ทำใบจอง)(?:รถ)?$/.test(s)) return { kind: 'docwork', m: 'nobook' }
  // (v1.0.2989)
  if (/^(?:มี)?(?:ใคร|ลูกค้า(?:คนไหน)?|คนไหน)(?:บ้าง)?(?:ที่)?(?:เอกสาร)?พร้อม(?:จะ)?(?:ยื่น|ส่ง)(?:เรื่อง)?(?:ไฟแนนซ์|แบงก์|แบงค์|ธนาคาร|กู้)(?:ได้)?(?:แล้ว|เลย)?$/.test(s)) return { kind: 'docwork', m: 'ready' }
  if (/^(?:มี)?(?:ใคร|ลูกค้า(?:คนไหน)?|คนไหน)(?:ที่)?(?:ส่ง|โอน)(?:สลิป|เงินจอง|เงิน)(?:มา)?(?:แล้ว)?(?:แต่)?(?:ยัง)?ไม่(?:ได้)?(?:มี|ทำ|ออก)ใบจอง$/.test(s)) return { kind: 'docwork', m: 'slip' }
  if (/^(?:วันนี้|ตอนนี้)?(?:มี)?(?:งาน(?:ต่อ)?(?:จาก|เรื่อง)|งาน)เอกสาร(?:ที่)?(?:ค้าง|วันนี้)?(?:มีอะไร|ทำอะไรต่อ|ต้องทำต่อ|ต้องทำอะไรต่อ|ต้องทำอะไร|ต้องทำ)?(?:วันนี้)?$/.test(s)
    || /^(?:วันนี้|ตอนนี้)?(?:มี)?เอกสาร(?:อะไร|ไหน|ใคร|ที่โยน(?:มา|ไป)?|ที่อ่าน)?(?:แล้ว)?(?:ที่)?(?:ต้อง|ควร|รอ)(?:ทำต่อ|ทำอะไรต่อ|ตามต่อ|จัดการ(?:ต่อ)?|ทำ)(?:วันนี้)?$/.test(s)) return { kind: 'docwork', m: 'todo' }
  return null
}

/** ลูกค้าที่มีเอกสารบันทึกแล้วแต่ยังไม่มีใบจอง → [{ c, name, day, n, step, text, cmd }] เรียงใกล้ปิดก่อน */
export function docWorkRows({ docs = [], customers = [], bookings = [], apps = [], quotations = [] } = {}, { today = '', days = 60 } = {}) {
  const since = today ? new Date(Date.parse(today) - days * 864e5).toISOString().slice(0, 10) : ''
  const by = new Map()
  for (const d of docs || []) {
    const id = d?.savedTo?.customerId
    if (!id || d.deleted || d.status !== 'saved') continue
    const at = dayOf(d.createdAt)
    if (since && at && at < since) continue
    by.set(id, [...(by.get(id) || []), { d, at }])
  }
  // (v1.0.2992) ใบจองจับด้วยรหัส เบอร์ หรือชื่อเต็ม · ใบที่ส่งมอบไปนานแล้วไม่นับ (ลูกค้าเก่ากลับมาซื้อคันใหม่)
  const has = new Map(), put = (k, end) => { if (k && !(has.get(k) === '' || has.get(k) >= end && end)) has.set(k, end) }
  for (const b of bookings || []) if (b && !b.deleted && !isCancelled(b)) {
    const end = b.status === 'ส่งมอบแล้ว' ? dayOf(b.deliveryDate || b.bookingDate) || '' : '' // '' = ยังไม่จบ หรือไม่รู้วัน → กันไว้ก่อน
    put('i' + (b.customerId || ''), end); if (p9(b.phone || b.custPhone)) put('t' + p9(b.phone || b.custPhone), end)
    if (/\S\s+\S/.test(String(b.custName || '').trim())) put('n' + personKey(b.custName), end)
  }
  const bookedOf = (c, at) => [c.id && 'i' + c.id, p9(c.phone) && 't' + p9(c.phone), c.firstName && c.lastName && 'n' + personKey(full(c))].some(k => k && has.has(k) && (has.get(k) === '' || !longAgo(has.get(k), at)))
  const quotesOf = quotesByCustomer(quotations), out = []
  for (const c of customers || []) {
    const l = c && by.get(c.id)
    if (!l || c.deleted || c.isLost) continue
    l.sort((a, b) => b.at.localeCompare(a.at))
    const sent = dayOf(c.deliveryDate || c.deliveredAt), again = sent && longAgo(sent, l[0].at) && l.some(x => BUY.includes(x.d.category))
    if ((sent && !again) || (c.bookingId && !again) || bookedOf(c, l[0].at)) continue
    const who = c.firstName || full(c), own = l.filter(x => x.d.category === 'customer_doc' && !x.d.savedTo.other)
    const fin = l.map(x => x.d.savedTo.waitBk?.finance || x.d.savedTo.finAns).find(Boolean), slip = l.map(x => x.d.savedTo.waitBk?.slip).find(Boolean)
    const hasQuote = l.some(x => x.d.category === 'own_quote')
    const app = pickFinApp(apps, c, { withRejected: true }), q = quotesOf(c).find(x => x.status !== 'cancelled' && x.status !== 'rejected')
    const pre = own.length ? finAppPrefillFromDoc(c, '', own.map(({ d }) => `${d.title || ''} ${d.summary || ''} ${(d.savedTo.docTypes || []).join(' ')}`)) : null
    const miss = pre ? docsFor(pre.occupation).filter(x => !pre.documents.includes(x)) : []
    const row = (step, text, cmd, more = {}) => out.push({ c, name: full(c), day: l[0].at, n: l.length, step, text, cmd, ...more })
    if (fin?.result === 'approved' || app?.status === 'approved') row('book', `ไฟแนนซ์ผ่านแล้ว${fin?.bank || app?.bank ? ` (${fin?.bank || app.bank})` : ''} ทำใบจองได้เลย`, `ทำใบจองให้ ${who}`, { fin, app: app?.status === 'approved' ? app : null })
    else if (slip) row('book', `ส่งสลิป ${baht(slip.amount)} แล้ว ทำใบจองได้เลย`, `ทำใบจองให้ ${who}`, { slip })
    else if (app && app.status !== 'rejected') { const pg = docsProgress(app.documents, app.occupation); row(pg.missing.length ? 'docs' : 'wait', pg.missing.length ? `ใบยื่นไฟแนนซ์ยังขาด ${pg.missing.slice(0, 3).join(', ')}` : 'ยื่นไฟแนนซ์แล้ว รอผล', pg.missing.length ? `ทวงเอกสาร${who}` : `ผลไฟแนนซ์${who}`, { app, miss: pg.missing }) }
    else if (app || fin?.result === 'rejected') row('retry', `${fin?.bank || app?.bank || 'ไฟแนนซ์'} ไม่ผ่าน ลองธนาคารอื่น`, `ยื่นไฟแนนซ์ให้ ${who}`, { app, pre })
    else if (pre && !miss.length) row('finance', 'เอกสารครบแล้ว ยื่นไฟแนนซ์ได้เลย', `ยื่นไฟแนนซ์ให้ ${who}`, { pre })
    else if (!q && !hasQuote) row('quote', `ยังไม่มีใบเสนอราคา${miss.length && pre.documents.length ? ` · เอกสารยังขาด ${miss.slice(0, 2).join(', ')}` : ''}`, `ทำใบเสนอให้ ${who}`, { pre, miss })
    else if (pre) row('docs', `มีใบเสนอแล้ว · เอกสารยังขาด ${miss.slice(0, 3).join(', ')}`, `ทวงเอกสาร${who}`, { pre, miss, quoteId: q?.id || '' })
    else row('call', 'มีใบเสนอแล้ว โทรถามการตัดสินใจ', `โทรหา ${who}`, { quoteId: q?.id || '' })
  }
  return out.sort((a, b) => RANK[a.step] - RANK[b.step] || b.day.localeCompare(a.day))
}

/** unsaved/loose = จำนวนเอกสารของตัวเองที่ยังไม่บันทึก/ยังไม่รู้เจ้าของ (mine กรองตามชื่อคนโยน) */
export function docWorkAnswer(data, { m = 'nobook', today = '', mine = () => true, person = () => true } = {}, max = 10) {
  const rows = docWorkRows(data, { today }), day3 = today ? new Date(Date.parse(today) - 3 * 864e5).toISOString().slice(0, 10) : ''
  const my = m === 'todo' ? (data.docs || []).filter(d => d && !d.deleted && mine(d)) : []
  const unsaved = my.filter(d => d.status === 'read' && dayOf(d.createdAt) >= day3).length
  const loose = my.filter(d => d.status === 'saved' && person(d.category) && !d.savedTo?.customerId && dayOf(d.createdAt) >= day3).length
  if (m === 'ready' || m === 'slip') {
    const drafts = m === 'ready' ? finDocsReady((data.apps || []).filter(a => (data.customers || []).some(c => c && c.id === a?.customerId)), today) : []
    const x = rows.filter(r => m === 'slip' ? r.slip : r.step === 'finance'), n = x.length + drafts.length
    if (!n) return { n: 0, text: m === 'slip' ? '✅ สลิปที่โยนไว้มีใบจองครบทุกคน' : '📄 ยังไม่มีใครที่เอกสารครบรอยื่น\n💡 ถาม "ใครยังขาดเอกสาร" ดูคนที่ใกล้ครบ' }
    return { n, text: [m === 'slip' ? `💸 ส่งสลิปแล้วแต่ยังไม่มีใบจอง ${n} คน` : `🏦 เอกสารครบ พร้อมยื่นไฟแนนซ์ ${n} คน`, ...drafts.slice(0, max).map(({ a }) => `• ${a.custName || 'ลูกค้า'}${a.bank ? ` · ${a.bank}` : ''}\n   เปิดใบยื่นไว้แล้ว กดส่งไฟแนนซ์ในแอปได้เลย`), ...x.slice(0, max).map(r => `• ${r.name}${r.c.phone ? ` · ${r.c.phone}` : ''}\n   ${r.text}\n   👉 พิมพ์: ${r.cmd}`)].join('\n') }
  }
  const l = m === 'todo' ? rows.filter(r => r.step !== 'wait') : rows
  const own = [...(unsaved ? [`📥 อ่านแล้วยังไม่บันทึก ${unsaved} ใบ พิมพ์: เอกสารไหนยังไม่บันทึก`] : []), ...(loose ? [`🔗 ยังไม่รู้เจ้าของ ${loose} ใบ พิมพ์: เอกสารไหนยังไม่ผูกลูกค้า`] : [])]
  if (!l.length && !own.length) return { n: 0, text: m === 'todo' ? '✅ ไม่มีงานค้างจากเอกสารที่โยนไว้' : '✅ ไม่มีลูกค้าที่ส่งเอกสารแล้วค้างอยู่โดยยังไม่จอง (60 วัน)' }
  const text = [m === 'todo' ? '📥 งานต่อจากเอกสารที่โยนไว้' : `📥 ส่งเอกสารแล้วแต่ยังไม่จอง ${l.length} คน (ใกล้ปิดขึ้นก่อน)`, ...own,
    ...l.slice(0, max).map(r => `• ${r.name}${r.c.phone ? ` · ${r.c.phone}` : ''} · ${dmy(r.day)}\n   ${r.text}\n   👉 พิมพ์: ${r.cmd}`), ...(l.length > max ? [`…และอีก ${l.length - max} คน`] : [])]
  return { n: l.length + own.length, text: text.join('\n') }
}
