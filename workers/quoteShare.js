// (v1.0.2544) ลิงก์ใบเสนอราคาออนไลน์ — GET /quote/view?t=รหัส (หน้า public/quote.html เรียก) · POST /quote/reply { t, act }
// ไม่ต้องล็อกอิน: รหัสสุ่ม 22 ตัวในลิงก์คือกุญแจ · ส่งออกเฉพาะ publicQuote() (ไม่มีเบอร์/นามสกุล/โน้ตภายใน)
// deps (ฉีดจาก daily-report.js เพื่อทดสอบได้): findByToken(t) → quote|null, patch(id, data) → bool,
//   shop() → { name, phone }, notifySeller(salesName, text) → bool, now (ms), today 'YYYY-MM-DD'
import { cleanTestDrive, mapUrl } from './leadIntake.js'
import { needsBooking } from '../src/utils/orderNeeds.js'
import { quoteStock, quoteShareUrl, publicQuote, validShareToken, quoteShareClosed, shouldNotifyView, quoteViewedText, quoteReplyText, SHARE_REPLIES, planMonthly, viewedFollowText, compareQuotes, quoteDocsInfo } from '../src/utils/quoteShare.js'

// (v1.0.2561) กล่องแยกใน LINE (ค่าเดียวกับ MSG_SPLIT ใน daily-report.js) — ข้อความทักลูกค้าพร้อมคัดลอกต่อท้ายแจ้งเตือน
const BOX = '\n\u2063\n'
const followBox = (q, today) => { const t = viewedFollowText(q, today); return t ? `${BOX}💬 ข้อความทักลูกค้า (กดค้างที่กล่องถัดไป → คัดลอก)${BOX}${t}` : '' }

const hits = new Map() // ต่อ IP กันยิงถี่ (ต่อ isolate)
export function rateOk(ip, nowMs, max = 30) {
  if (!ip) return true
  const h = (hits.get(ip) || []).filter(t => nowMs - t < 600e3)
  if (h.length >= max) { hits.set(ip, h); return false }
  h.push(nowMs); hits.set(ip, h)
  if (hits.size > 2000) hits.clear()
  return true
}

// (v1.0.2612) ลิงก์ Google Maps ของโชว์รูม (ชื่อ + ที่อยู่จากหน้าข้อมูลบริษัท) — ไม่มีที่อยู่ = ไม่มีปุ่ม
export const mapLink = shop => mapUrl(shop)

export async function handleQuoteView(url, deps = {}, ip = '') {
  const t = url.searchParams.get('t') || ''
  const nowMs = deps.now || Date.now()
  if (!validShareToken(t)) return { status: 404, body: { ok: false, error: 'ลิงก์ไม่ถูกต้อง' } }
  if (!rateOk(ip, nowMs)) return { status: 429, body: { ok: false, error: 'เปิดถี่เกินไป ลองใหม่อีกสักครู่' } }
  const q = await deps.findByToken(t).catch(() => null)
  if (!q || q.shareToken !== t) return { status: 404, body: { ok: false, error: 'ไม่พบใบเสนอราคานี้ หรือลิงก์ถูกเปลี่ยนแล้ว — ขอลิงก์ใหม่จากพนักงานขายได้เลย' } }
  const shop = await (deps.shop ? deps.shop().catch(() => ({})) : {})
  if (quoteShareClosed(q)) return { status: 410, body: { ok: false, error: 'ใบเสนอราคานี้ยกเลิกแล้ว — สอบถามราคาล่าสุดกับพนักงานขายได้เลย', ...(shop?.phone ? { tel: shop.phone } : {}) } }
  const closed = deps.closedDays ? await deps.closedDays().catch(() => []) : []
  const map = mapLink(shop) // (v1.0.2612)
  const body = { ok: true, ...(map ? { map } : {}), q: publicQuote(q, { shop: { name: shop?.name, tel: shop?.phone }, today: deps.today || '' }), ...(q.shareReply?.act && SHARE_REPLIES[q.shareReply.act] ? { replied: q.shareReply.act, ...(q.shareReply.date ? { replyWhen: `${q.shareReply.date} ${q.shareReply.time || ''}`.trim() } : {}) } : {}), ...(closed?.length ? { closed } : {}) }
  // (v1.0.2609) รุ่น/สีนี้มีรถพร้อมส่งไหม (ไม่บอกจำนวน)
  if (deps.stockRows && !q.bookingId) { try { const st = quoteStock(q, await deps.stockRows()); if (st) body.stock = st } catch { /* ไม่มีก็ได้ */ } }
  // (v1.0.2602) คะแนนรวมจากลูกค้าที่รับรถแล้ว (≥5 คน) → ความน่าเชื่อถือในหน้าใบเสนอ
  if (deps.shopRating) { try { const sr = await deps.shopRating(); if (sr && sr.n >= 5 && sr.avg >= 1 && sr.avg <= 5) body.rating = { avg: sr.avg, n: sr.n } } catch { /* ไม่มีก็ได้ */ } }
  // (v1.0.2562) ใบเสนอรุ่นอื่นของลูกค้าคนเดียวกัน → ตารางเทียบ
  if (deps.customerQuotes) { try { const cmp = compareQuotes(q, await deps.customerQuotes(q), deps.today || ''); if (cmp.length) body.compare = cmp } catch { /* ไม่มีตารางเทียบก็ได้ */ } }
  // (v1.0.2635) ผ่อน → เอกสารที่ต้องเตรียมตามอาชีพ (อาชีพจากแฟ้มลูกค้า ถ้ามี)
  let cust = null
  const getCust = async () => (cust ??= q.customerId && deps.getCustomer ? await deps.getCustomer(q.customerId).catch(() => null) || false : false) || null
  try { const dc = quoteDocsInfo(q, await getCust()); if (dc) body.docs = dc } catch { /* ไม่มีก็ได้ */ }
  // พนักงานกด "ดูตัวอย่าง" จากในแอป (?p=1) → ไม่นับ ไม่แจ้ง
  if (url.searchParams.get('p') === '1') return { status: 200, body }
  // (v1.0.2559) ลูกค้าในระบบยังไม่ผูก LINE → ปุ่มรับแจ้งทาง LINE
  if (q.customerId && deps.lineInvite && deps.getCustomer) { try { const line = await deps.lineInvite('customers', await getCust()); if (line) body.line = line } catch { /* ไม่มีปุ่มก็ได้ */ } }
  const iso = new Date(nowMs).toISOString()
  const views = (Number(q.shareViews) || 0) + 1
  const notify = shouldNotifyView(q, nowMs)
  const data = { shareViews: views, shareLastViewAt: iso, ...(q.shareFirstViewAt ? {} : { shareFirstViewAt: iso }), ...(notify ? { shareNotifiedAt: iso } : {}) }
  try { await deps.patch(q.id, data) } catch { /* นับไม่ได้ก็ยังเปิดดูได้ */ }
  if (notify && deps.notifySeller) { try { await deps.notifySeller(q.salesperson, quoteViewedText(q, views, deps.today || '') + followBox(q, deps.today || '')) } catch { /* ignore */ } }
  if (notify && views === 1 && deps.notifyApp) { try { await deps.notifyApp(q.salesperson, `👀 ${q.customerName || 'ลูกค้า'} เปิดดูใบเสนอราคาแล้ว`, quoteViewedText(q, views), q.id) } catch { /* ignore */ } }
  return { status: 200, body }
}

export async function handleQuoteReply(request, deps = {}, ip = '') {
  const nowMs = deps.now || Date.now()
  const raw = await request.text()
  if (raw.length > 500) return { status: 413, body: { ok: false } }
  let b = {}
  try { b = JSON.parse(raw) || {} } catch { return { status: 400, body: { ok: false } } }
  const t = String(b.t || ''), act = String(b.act || '')
  if (!validShareToken(t) || !SHARE_REPLIES[act]) return { status: 400, body: { ok: false, error: 'ส่งข้อมูลไม่ถูกต้อง' } }
  if (!rateOk('r:' + ip, nowMs, 10)) return { status: 429, body: { ok: false, error: 'กดถี่เกินไป ลองใหม่อีกสักครู่' } }
  const q = await deps.findByToken(t).catch(() => null)
  if (!q || q.shareToken !== t || quoteShareClosed(q)) return { status: 404, body: { ok: false, error: 'ไม่พบใบเสนอราคานี้' } }
  // (v1.0.2547) ขอนัดดูรถ/ทดลองขับ เลือกวันเวลาได้เลย (กติกาเดียวกับฟอร์มลีด: วันนี้–60 วัน, 08:00–19:00, วันโชว์รูมปิดเลือกไม่ได้)
  let td = null
  if (act === 'visit' && (b.date || b.time)) {
    td = cleanTestDrive({ td: true, tdDate: b.date, tdTime: b.time }, nowMs)
    if (td?.error) return { status: 400, body: { ok: false, error: td.error } }
    if (deps.closedDays && (await deps.closedDays().catch(() => [])).includes(td.date)) return { status: 400, body: { ok: false, error: `โชว์รูมปิดวันที่ ${td.label.slice(0, 10)} กรุณาเลือกวันอื่น` } }
  }
  // (v1.0.2556) ลูกค้าเลือกดาวน์/งวดเอง → คิดค่างวดฝั่งเซิร์ฟเวอร์ด้วยดอกเบี้ยของใบเดิม (ไม่เชื่อตัวเลขจากหน้าเว็บ)
  let plan = null
  if (act === 'plan') {
    const monthly = planMonthly(q.finalPrice, b.down, b.term, q.rate)
    if (!monthly) return { status: 400, body: { ok: false, error: 'เลือกเงินดาวน์/จำนวนงวดไม่ถูกต้อง' } }
    plan = { down: Math.round(Number(b.down)), term: Math.round(Number(b.term)), monthly }
  }
  // (v1.0.2604) ลูกค้าพิมพ์คำถามเอง (2–200 ตัวอักษร)
  let ask = ''
  if (act === 'ask') {
    ask = String(b.text || '').replace(/[<>\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200)
    if (ask.length < 2) return { status: 400, body: { ok: false, error: 'พิมพ์คำถามก่อนส่งนะคะ/ครับ' } }
  }
  // ปุ่มเดิม (วันเวลาเดิม) ซ้ำภายใน 1 ชม. → ตอบสำเร็จแต่ไม่แจ้งซ้ำ
  const last = Date.parse(q.shareReply?.at || '')
  if (q.shareReply?.act === act && String(q.shareReply?.date || '') === String(td?.date || '') && String(q.shareReply?.time || '') === String(td?.time || '') && Number(q.shareReply?.down || 0) === Number(plan?.down || 0) && Number(q.shareReply?.term || 0) === Number(plan?.term || 0) && String(q.shareReply?.text || '') === ask && Number.isFinite(last) && nowMs - last < 3600e3) return { status: 200, body: { ok: true, act } }
  const iso = new Date(nowMs).toISOString()
  const ok = await deps.patch(q.id, { shareReply: { act, at: iso, ...(td ? { date: td.date, time: td.time } : {}), ...(plan || {}), ...(ask ? { text: ask } : {}) } }).catch(() => false)
  if (!ok) return { status: 503, body: { ok: false, error: 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง' } }
  let booked = false
  if (td && deps.createVisit) { try { booked = !!(await deps.createVisit(q, td)) } catch { booked = false } }
  const qName = String(q.customerName || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim()
  // (v1.0.2587) ปุ่ม ✅ โทรแล้ว — โทรเสร็จแตะเดียวบันทึกว่าติดต่อแล้ว (คำสั่งเดิม "โทรแล้ว <ชื่อ>")
  const qFirst = qName.split(/\s+/)[0]
  const qQuick = qName ? [{ label: '📄 ดูใบเสนอนี้', text: `ส่งใบเสนอ ${qName}` }, ...(act !== 'think' && qFirst ? [{ label: '✅ โทรแล้ว', text: `โทรแล้ว ${qFirst}` }] : [])] : []
  if (deps.notifySeller) { try { await deps.notifySeller(q.salesperson, quoteReplyText(q, act, plan, ask) + (td ? `\n📅 ลูกค้าเลือกวัน ${td.label}${booked ? ' — ลงนัดทดลองขับให้แล้ว โทรยืนยันกับลูกค้าด้วย' : ''}` : '') + followBox({ ...q, shareReply: { act, ...(td ? { date: td.date, time: td.time } : {}) } }, deps.today || ''), qQuick) } catch { /* ignore */ } }
  if (deps.notifyApp) { try { await deps.notifyApp(q.salesperson, `🙋 ${q.customerName || 'ลูกค้า'} กด "${SHARE_REPLIES[act].say}" ในใบเสนอราคา`, quoteReplyText(q, act, plan, ask) + (td ? `\n📅 ${td.label}` : ''), q.id) } catch { /* ignore */ } }
  return { status: 200, body: { ok: true, act, ...(td ? { when: td.label } : {}), ...(plan ? { monthly: plan.monthly } : {}) } }
}

// (v1.0.2551) ลิงก์ติดตามรถ — GET /track/view?t= · POST /track/reply { t } (ขอให้โทรกลับ)
// deps: findBooking(t), patchBooking(id, data), journeyRows() (ใบจองทั้งร้านแค่ช่องวันที่ — ใช้ตัดขั้นที่ร้านไม่กรอก), shop(), notifySeller(name, text), notifyApp(name, title, body, link)
import { publicBooking, bookingShareClosed, trackCallText, trackDocsMissing, DOC_STAGES, canPickDelivery, deliveryWishText, canRate, cleanRating, ratingText, trackAskText, trackEta } from '../src/utils/bookingShare.js'
export async function handleTrackView(url, deps = {}, ip = '') {
  const t = url.searchParams.get('t') || ''
  const nowMs = deps.now || Date.now()
  if (!validShareToken(t)) return { status: 404, body: { ok: false, error: 'ลิงก์ไม่ถูกต้อง' } }
  if (!rateOk('t:' + ip, nowMs)) return { status: 429, body: { ok: false, error: 'เปิดถี่เกินไป ลองใหม่อีกสักครู่' } }
  const b = await deps.findBooking(t).catch(() => null)
  const shop = await (deps.shop ? deps.shop().catch(() => ({})) : {})
  if (!b || b.shareToken !== t) return { status: 404, body: { ok: false, error: 'ไม่พบข้อมูลการจองนี้ หรือลิงก์ถูกเปลี่ยนแล้ว — สอบถามพนักงานขายได้เลย', ...(shop?.phone ? { tel: shop.phone } : {}) } }
  if (bookingShareClosed(b)) return { status: 410, body: { ok: false, error: 'การจองนี้ถูกยกเลิกแล้ว — สอบถามพนักงานขายได้เลย', ...(shop?.phone ? { tel: shop.phone } : {}) } }
  const rows = deps.journeyRows ? await deps.journeyRows().catch(() => []) : []
  const docs = DOC_STAGES.includes(b.status) && deps.finApps ? trackDocsMissing(b, await deps.finApps().catch(() => [])) : []
  const map = mapLink(shop) // (v1.0.2612)
  const body = { ok: true, ...(map ? { map } : {}), b: publicBooking(b, { shop: { name: shop?.name, tel: shop?.phone }, bookings: rows, docs }), ...(b.trackCallAt && nowMs - Date.parse(b.trackCallAt) < 864e5 ? { asked: true } : {}) }
  // (v1.0.2610) ยังไม่ได้รถ → คาดว่ารถจะมาเมื่อไหร่
  if (deps.etaFor && needsBooking(b)) { try { const te = trackEta(await deps.etaFor(b), deps.today || ''); if (te) body.b.eta = te } catch { /* ไม่มีก็ได้ */ } }
  if (body.b.pick && deps.closedDays) { const cd = await deps.closedDays().catch(() => []); if (cd?.length) body.closed = cd }
  if (url.searchParams.get('p') !== '1') { try { await deps.patchBooking(b.id, { shareViews: (Number(b.shareViews) || 0) + 1, shareLastViewAt: new Date(nowMs).toISOString() }) } catch { /* ignore */ } }
  if (url.searchParams.get('p') !== '1' && deps.lineInvite) { try { const line = await deps.lineInvite('bookings', b); if (line) body.line = line } catch { /* ไม่มีปุ่มก็ได้ */ } }
  // (v1.0.2563) รับรถแล้ว → ลิงก์แนะนำเพื่อนของลูกค้าคนนี้ (ลีดที่เข้ามาติดรหัสผู้แนะนำ ร้านจ่ายค่าแนะนำตามหน้า QR แนะนำเพื่อน)
  if (url.searchParams.get('p') !== '1' && b.status === 'ส่งมอบแล้ว' && deps.referInvite) { try { const refer = await deps.referInvite(b); if (refer) body.refer = refer } catch { /* ไม่มีปุ่มก็ได้ */ } }
  return { status: 200, body }
}
export async function handleTrackReply(request, deps = {}, ip = '') {
  const nowMs = deps.now || Date.now()
  const raw = await request.text()
  if (raw.length > 700) return { status: 413, body: { ok: false } }
  let b0 = {}
  try { b0 = JSON.parse(raw) || {} } catch { return { status: 400, body: { ok: false } } }
  const t = String(b0.t || '')
  if (!validShareToken(t)) return { status: 400, body: { ok: false, error: 'ส่งข้อมูลไม่ถูกต้อง' } }
  if (!rateOk('tr:' + ip, nowMs, 10)) return { status: 429, body: { ok: false, error: 'กดถี่เกินไป ลองใหม่อีกสักครู่' } }
  const b = await deps.findBooking(t).catch(() => null)
  if (!b || b.shareToken !== t || bookingShareClosed(b)) return { status: 404, body: { ok: false, error: 'ไม่พบข้อมูลการจองนี้' } }
  // (v1.0.2569) ลูกค้าเลือกวันรับรถ (เฉพาะรถพร้อมแล้วแต่ยังไม่นัด) → เก็บเป็น deliveryWish + แจ้งเซลส์ (ไม่ตั้งวันส่งมอบเอง)
  if (b0.act === 'delivery') {
    if (!canPickDelivery(b)) return { status: 400, body: { ok: false, error: 'ตอนนี้ยังเลือกวันรับรถไม่ได้ — สอบถามพนักงานขายได้เลย' } }
    const td = cleanTestDrive({ td: true, tdDate: b0.date, tdTime: b0.time }, nowMs)
    if (!td || td.error) return { status: 400, body: { ok: false, error: (td && td.error ? td.error.replace('ทดลองขับ', 'รับรถ') : 'เลือกวันเวลาไม่ถูกต้อง') } }
    if (deps.closedDays && (await deps.closedDays().catch(() => [])).includes(td.date)) return { status: 400, body: { ok: false, error: `โชว์รูมปิดวันที่ ${td.label.slice(0, 10)} กรุณาเลือกวันอื่น` } }
    if (b.deliveryWish?.date === td.date && b.deliveryWish?.time === td.time) return { status: 200, body: { ok: true, when: td.label } }
    const ok = await deps.patchBooking(b.id, { deliveryWish: { date: td.date, time: td.time, at: new Date(nowMs).toISOString() } }).catch(() => false)
    if (!ok) return { status: 503, body: { ok: false, error: 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง' } }
    const text = deliveryWishText(b, td)
    const first = String(b.custName || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)[0] || String(b.bookingNo || '')
    if (deps.notifySeller) { try { await deps.notifySeller(b.salesName, text, first ? [{ label: '✅ ตกลงวันนี้', text: `ตกลงวันรับรถ ${first}` }] : []) } catch { /* ignore */ } }
    if (deps.notifyApp) { try { await deps.notifyApp(b.salesName, `📅 ${b.custName || 'ลูกค้า'} เลือกวันรับรถ ${td.label}`, text, '/crm/bookings?id=' + encodeURIComponent(b.id)) } catch { /* ignore */ } }
    return { status: 200, body: { ok: true, when: td.label } }
  }
  // (v1.0.2588) ให้คะแนนหลังรับรถ → csat (หน้า CSAT/LAMI "ความพึงพอใจ") + booking.rated + แจ้งเซลส์ (≤2 ดาว แจ้งเจ้าของด้วย)
  if (b0.act === 'rate') {
    if (!canRate(b)) return { status: Number(b.rated?.score) >= 1 ? 200 : 400, body: Number(b.rated?.score) >= 1 ? { ok: true, already: true } : { ok: false, error: 'ให้คะแนนได้หลังรับรถแล้วเท่านั้น' } }
    const r = cleanRating(b0.score, b0.comment)
    if (!r) return { status: 400, body: { ok: false, error: 'เลือกคะแนน 1–5 ดาวก่อนนะคะ/ครับ' } }
    const iso = new Date(nowMs).toISOString()
    const ok = await deps.patchBooking(b.id, { rated: { score: r.score, at: iso, ...(r.comment ? { comment: r.comment } : {}) } }).catch(() => false)
    if (!ok) return { status: 503, body: { ok: false, error: 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง' } }
    if (deps.addCsat) { try { await deps.addCsat({ customer: String(b.custName || 'ลูกค้า').slice(0, 80), phone: String(b.phone || b.custPhone || ''), model: String(b.model || '').slice(0, 60), date: deps.today || iso.slice(0, 10), csat: r.score, comment: r.comment, surveyed: true, source: 'track', bookingId: b.id, salesName: String(b.salesName || ''), customerId: String(b.customerId || ''), companyId: String(b.companyId || '') }, iso) } catch { /* ignore */ } }
    const text = ratingText(b, r)
    const rFirst = String(b.custName || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)[0]
    if (deps.notifySeller) { try { await deps.notifySeller(b.salesName, text, r.score <= 3 && rFirst ? [{ label: '✅ โทรแล้ว', text: `โทรแล้ว ${rFirst}` }] : []) } catch { /* ignore */ } }
    if (r.score <= 2 && deps.notifyOwner) { try { await deps.notifyOwner(text, b.salesName) } catch { /* ignore */ } }
    if (deps.notifyApp) { try { await deps.notifyApp(b.salesName, `${r.score <= 3 ? '⚠️' : '🌟'} ${b.custName || 'ลูกค้า'} ให้คะแนน ${r.score}/5`, text, '/crm/csat') } catch { /* ignore */ } }
    // (v1.0.2590) 4–5 ดาว → ชวนรีวิว Google ต่อ (ถ้าตั้งลิงก์ไว้ในหน้าข้อมูลบริษัท)
    let review = ''
    if (r.score >= 4 && deps.shop) { try { review = String((await deps.shop())?.reviewUrl || '') } catch { /* ไม่มีก็ได้ */ } }
    return { status: 200, body: { ok: true, score: r.score, ...(/^https:\/\//.test(review) ? { review } : {}) } }
  }
  // (v1.0.2605) ลูกค้าพิมพ์คำถาม (2–200 ตัวอักษร) → เซลส์ (คำถามเดิมซ้ำใน 1 ชม. ไม่แจ้งซ้ำ)
  if (b0.act === 'ask') {
    const ask = String(b0.text || '').replace(/[<>\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200)
    if (ask.length < 2) return { status: 400, body: { ok: false, error: 'พิมพ์คำถามก่อนส่งนะคะ/ครับ' } }
    const la = Date.parse(b.trackAsk?.at || '')
    if (b.trackAsk?.text === ask && Number.isFinite(la) && nowMs - la < 3600e3) return { status: 200, body: { ok: true } }
    const okA = await deps.patchBooking(b.id, { trackAsk: { text: ask, at: new Date(nowMs).toISOString() } }).catch(() => false)
    if (!okA) return { status: 503, body: { ok: false, error: 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง' } }
    const txt = trackAskText(b, ask)
    const aFirst = String(b.custName || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)[0]
    if (deps.notifySeller) { try { await deps.notifySeller(b.salesName, txt, aFirst ? [{ label: '✅ โทรแล้ว', text: `โทรแล้ว ${aFirst}` }] : []) } catch { /* ignore */ } }
    if (deps.notifyApp) { try { await deps.notifyApp(b.salesName, `❓ ${b.custName || 'ลูกค้า'} ถามเรื่องรถที่จอง`, txt, '/crm/bookings?id=' + encodeURIComponent(b.id)) } catch { /* ignore */ } }
    return { status: 200, body: { ok: true } }
  }
  const last = Date.parse(b.trackCallAt || '')
  if (Number.isFinite(last) && nowMs - last < 3600e3) return { status: 200, body: { ok: true } }
  const ok = await deps.patchBooking(b.id, { trackCallAt: new Date(nowMs).toISOString() }).catch(() => false)
  if (!ok) return { status: 503, body: { ok: false, error: 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง' } }
  const text = trackCallText(b)
  const tFirst = String(b.custName || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)[0]
  if (deps.notifySeller) { try { await deps.notifySeller(b.salesName, text, tFirst ? [{ label: '✅ โทรแล้ว', text: `โทรแล้ว ${tFirst}` }] : []) } catch { /* ignore */ } }
  if (deps.notifyApp) { try { await deps.notifyApp(b.salesName, `📦 ${b.custName || 'ลูกค้า'} ขอให้โทรกลับเรื่องรถที่จอง`, text, '/crm/bookings?id=' + encodeURIComponent(b.id)) } catch { /* ignore */ } }
  return { status: 200, body: { ok: true } }
}

// (v1.0.2616) ลิงก์ยืนยันนัดทดลองขับ — GET /td/view?t= · POST /td/reply { t, act: confirm|move|call, date, time }
// (v1.0.2618) นัดเข้าโชว์รูมใช้ร่วม: findTd คืน { ...นัด, _col: 'appointments', kind: 'showroom' }
// deps: findTd(t), patchTd(id, data, col), shop(), notifySeller(name, text, quick), notifyApp(name, title, body, link), closedDays()
import { publicTd, tdShareClosed, tdCanReply, tdCanAskQuote, tdReplyText, tdReplyQuick } from '../src/utils/tdShare.js'
export async function handleTdView(url, deps = {}, ip = '') {
  const t = url.searchParams.get('t') || ''
  const nowMs = deps.now || Date.now()
  if (!validShareToken(t)) return { status: 404, body: { ok: false, error: 'ลิงก์ไม่ถูกต้อง' } }
  if (!rateOk('d:' + ip, nowMs)) return { status: 429, body: { ok: false, error: 'เปิดถี่เกินไป ลองใหม่อีกสักครู่' } }
  const td = await deps.findTd(t).catch(() => null)
  const shop = await (deps.shop ? deps.shop().catch(() => ({})) : {})
  const tel = shop?.phone ? { tel: shop.phone } : {}
  if (!td || td.shareToken !== t) return { status: 404, body: { ok: false, error: 'ไม่พบนัดนี้ หรือลิงก์ถูกเปลี่ยนแล้ว — สอบถามพนักงานขายได้เลย', ...tel } }
  if (tdShareClosed(td)) return { status: 410, body: { ok: false, error: 'นัดนี้ถูกยกเลิกแล้ว — อยากนัดใหม่ โทรหาเราได้เลย', ...tel } }
  const map = mapLink(shop)
  const body = { ok: true, ...(map ? { map } : {}), d: publicTd(td, { shop: { name: shop?.name, tel: shop?.phone }, today: deps.today || '' }) }
  if (body.d.open && deps.closedDays) { const cd = await deps.closedDays().catch(() => []); if (cd?.length) body.closed = cd }
  // (v1.0.2622) ลูกค้ามีใบเสนอราคาที่ส่งลิงก์ไว้แล้ว → ปุ่ม "ดูใบเสนอราคาของคุณ" (ใบล่าสุดที่ยังเปิดอยู่)
  if (deps.customerQuotes && (td.customerId || td.phone)) {
    try {
      const qs = (await deps.customerQuotes({ customerId: td.customerId || '', phone: td.customerId ? '' : String(td.phone || '') })) || []
      const q = qs.filter(x => x && !quoteShareClosed(x) && x.status !== 'rejected' && validShareToken(x.shareToken)).sort((a, b) => String(b.createdDate || '').localeCompare(String(a.createdDate || '')))[0]
      if (q) body.quote = quoteShareUrl(q.shareToken)
    } catch { /* ไม่มีปุ่มก็ได้ */ }
  }
  if (url.searchParams.get('p') !== '1') { try { await deps.patchTd(td.id, { shareViews: (Number(td.shareViews) || 0) + 1, shareLastViewAt: new Date(nowMs).toISOString() }, td._col || 'test_drives') } catch { /* ignore */ } }
  return { status: 200, body }
}
export async function handleTdReply(request, deps = {}, ip = '') {
  const nowMs = deps.now || Date.now()
  const raw = await request.text()
  if (raw.length > 400) return { status: 413, body: { ok: false } }
  let b0 = {}
  try { b0 = JSON.parse(raw) || {} } catch { return { status: 400, body: { ok: false } } }
  const t = String(b0.t || '')
  if (!validShareToken(t) || !['confirm', 'move', 'call', 'quote'].includes(b0.act)) return { status: 400, body: { ok: false, error: 'ส่งข้อมูลไม่ถูกต้อง' } }
  if (!rateOk('dr:' + ip, nowMs, 10)) return { status: 429, body: { ok: false, error: 'กดถี่เกินไป ลองใหม่อีกสักครู่' } }
  const td = await deps.findTd(t).catch(() => null)
  if (!td || td.shareToken !== t || tdShareClosed(td)) return { status: 404, body: { ok: false, error: 'ไม่พบนัดนี้' } }
  const iso = new Date(nowMs).toISOString()
  // (v1.0.2623) หลังขับ/มาโชว์รูม: ลูกค้าขอใบเสนอราคา → เซลส์ได้ปุ่ม 📄 ออกใบเสนอ (ครั้งเดียวต่อ 1 ชม.)
  if (b0.act === 'quote') {
    if (!tdCanAskQuote(td, deps.today || '')) return { status: 400, body: { ok: false, error: 'ตอนนี้ขอใบเสนอผ่านลิงก์นี้ไม่ได้ — สอบถามพนักงานขายได้เลย' } }
    const lq = Date.parse(td.quoteAskAt || '')
    if (Number.isFinite(lq) && nowMs - lq < 3600e3) return { status: 200, body: { ok: true } }
    const okQ = await deps.patchTd(td.id, { quoteAskAt: iso }, td._col || 'test_drives').catch(() => false)
    if (!okQ) return { status: 503, body: { ok: false, error: 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง' } }
    if (deps.notifySeller) { try { await deps.notifySeller(td.staff, tdReplyText(td, 'quote'), tdReplyQuick(td, 'quote')) } catch { /* ignore */ } }
    if (deps.notifyApp) { try { await deps.notifyApp(td.staff, `📄 ${td.customerName || 'ลูกค้า'} ขอใบเสนอราคา`, tdReplyText(td, 'quote'), '/crm/quotation') } catch { /* ignore */ } }
    return { status: 200, body: { ok: true } }
  }
  if (!tdCanReply(td, deps.today || '') && !(b0.act === 'call' && tdCanAskQuote(td, deps.today || ''))) return { status: 400, body: { ok: false, error: 'นัดนี้ผ่านไปแล้ว — สอบถามพนักงานขายได้เลย' } }
  let patch = null, wish = null
  if (b0.act === 'confirm') {
    if (td.custConfirmedAt) return { status: 200, body: { ok: true } }
    patch = { custConfirmedAt: iso, ...(td.status === 'confirmed' ? {} : { status: 'confirmed' }), ...(td.moveWish ? { moveWish: null } : {}) }
  } else if (b0.act === 'move') {
    const w = cleanTestDrive({ td: true, tdDate: b0.date, tdTime: b0.time }, nowMs)
    if (!w || w.error) return { status: 400, body: { ok: false, error: w?.error || 'เลือกวันเวลาไม่ถูกต้อง' } }
    if (deps.closedDays && (await deps.closedDays().catch(() => [])).includes(w.date)) return { status: 400, body: { ok: false, error: `โชว์รูมปิดวันที่ ${w.label.slice(0, 6)}${Number(w.date.slice(0, 4)) + 543} กรุณาเลือกวันอื่น` } }
    if (td.moveWish?.date === w.date && td.moveWish?.time === w.time) return { status: 200, body: { ok: true, when: `${w.label.slice(0, 6)}${Number(w.date.slice(0, 4)) + 543} ${w.time}` } }
    wish = w
    patch = { moveWish: { date: w.date, time: w.time, at: iso }, custConfirmedAt: '' }
  } else {
    const last = Date.parse(td.tdCallAt || '')
    if (Number.isFinite(last) && nowMs - last < 3600e3) return { status: 200, body: { ok: true } }
    patch = { tdCallAt: iso }
  }
  const ok = await deps.patchTd(td.id, patch, td._col || 'test_drives').catch(() => false)
  if (!ok) return { status: 503, body: { ok: false, error: 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง' } }
  const text = tdReplyText(td, b0.act, wish)
  const quick = tdReplyQuick(td, b0.act, wish)
  if (deps.notifySeller) { try { await deps.notifySeller(td.staff, text, quick) } catch { /* ignore */ } }
  const kn = td.kind === 'showroom' ? 'นัดโชว์รูม' : 'ทดลองขับ'
  const title = { confirm: `✅ ${td.customerName || 'ลูกค้า'} ยืนยันมาตามนัด (${kn})`, move: `📅 ${td.customerName || 'ลูกค้า'} ขอเลื่อน${kn}`, call: `📞 ${td.customerName || 'ลูกค้า'} ขอให้โทรกลับ (${kn})` }[b0.act]
  if (deps.notifyApp) { try { await deps.notifyApp(td.staff, title, text, td.kind === 'showroom' ? '/crm/showroom' : '/crm/testdrive') } catch { /* ignore */ } }
  return { status: 200, body: { ok: true, ...(wish ? { when: `${wish.label.slice(0, 6)}${Number(wish.date.slice(0, 4)) + 543} ${wish.time}` } : {}) } }
}
