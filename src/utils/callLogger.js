// "โทรเสร็จแล้วบันทึกผลทันที" — กดปุ่ม 📞 โทร บนมือถือ แอปจะถูกพักไว้ระหว่างคุย พอกลับมาที่แอป
// ระบบถามผลการโทรด้วยปุ่มเดียว (สนใจ / ขอคิดก่อน / ไม่รับสาย / ไม่สนใจ) แล้วบันทึกลงไทม์ไลน์ลูกค้า + นัดครั้งถัดไปให้
import { carWanted } from './carWanted.js'
import { createDoc, updateDocData } from '../core/db.js'
import { getState, showToast } from '../core/store.js'
import { myEffectiveCompanyId } from '../core/companyScope.js'
import { openModal } from './modal.js'
import { touchCustomerContact } from './customerContact.js'
import { offerNextFollowup } from './addFollowupModal.js'
import { escHtml } from './escape.js'
import { copyText } from './copyText.js'
import { reasonChipsHtml, bindReasonChips } from './lostReason.js'
import { getOrgInfo } from './print.js'

export const CALL_OUTCOMES = [
  { k: 'interested', label: '😊 คุยแล้ว สนใจ', contacted: true, next: '' },
  { k: 'thinking', label: '🤔 ขอคิดดูก่อน', contacted: true, next: '' },
  { k: 'noanswer', label: '📵 ไม่รับสาย', contacted: false, next: 'โทรใหม่พรุ่งนี้' },
  { k: 'notinterested', label: '🙅 ไม่สนใจ', contacted: true, next: 'ไม่สนใจ' },
]
const CALL_TEMPS = [['hot', '🔴 Hot'], ['warm', '🟡 Warm'], ['cold', '🔵 Cold']]
const MIN_MS = 4000          // กลับมาเร็วกว่านี้ = ยังไม่ได้โทรจริง (กดผิด/ยกเลิก)
const MAX_MS = 2 * 3600e3    // ทิ้งไว้นานเกินนี้ไม่ถามแล้ว

// ข้อความที่บันทึกลงไทม์ไลน์ + ข้อความที่ใช้เดาวันนัดถัดไป
export function callLogText(outcomeKey, note = '') {
  const o = CALL_OUTCOMES.find(x => x.k === outcomeKey) || CALL_OUTCOMES[0]
  const n = String(note || '').trim()
  return { log: `${o.label.replace(/^\S+\s/, '')}${n ? ` — ${n}` : ''}`, nextHint: `${n} ${o.next}`.trim(), contacted: o.contacted }
}

export { afterCallMessage } from './afterCallMsg.js'
// (v1.0.2481) โปรของรุ่นที่ลูกค้าสนใจ — โหลดล่วงหน้าตอนเปิดหน้าต่างบันทึกผลโทร (กดคัดลอกต้องไม่รอเน็ต)
let progCache = null
function prefetchPrograms() {
  if (progCache) return
  progCache = []
  Promise.all([import('../core/db.js'), import('./salesPrograms.js')]).then(([{ listDocs }, { normalizeProgram }]) => listDocs('sales_programs', [], 'dateFrom', 'desc', 1000).then(rows => { progCache = rows.filter(r => !r.deleted).map(r => ({ ...normalizeProgram(r), id: r.id })) })).catch(() => {})
}
let promoMods = null
Promise.all([import('./campaignLeads.js'), import('../data/vehicleDatabase.js')]).then(([m, vd]) => { promoMods = { ...m, getVehicles: vd.getVehicles } }).catch(() => {})
function promoForModel(model) {
  try {
    if (!model || !promoMods || !progCache?.length) return null
    const brand = (promoMods.getVehicles?.() || []).find(v => String(v.model || '').toLowerCase() === String(model).toLowerCase())?.brand || ''
    if (!brand) return null // ไม่รู้ยี่ห้อ = อาจได้โปรยี่ห้ออื่นปน → ไม่แนบ
    const list = promoMods.customerPrograms(progCache, model, { brand, today: new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10) })
    return list.length ? { lines: promoMods.promoLines(list), until: list.map(p => p.dateTo).filter(Boolean).sort()[0] || '' } : null
  } catch { return null }
}
import { afterCallMessage } from './afterCallMsg.js'

// (v1.0.2215) ลิงก์โทรที่มีรหัสลูกค้า (callLink cid) ทุกหน้า → วางสายกลับมาแอปถามผลให้เอง
// ฟังแบบ capture เพราะ callLink มี onclick stopPropagation · ติดตั้งครั้งเดียว
export function initCallLinkLogging() {
  if (globalThis.__lamomCallLinkLog || !globalThis.document) return
  globalThis.__lamomCallLinkLog = true
  document.addEventListener('click', e => {
    const a = e.target?.closest?.('a.call-pill[data-cid], a.bk-call[data-cid]')
    if (a?.dataset.cid) armCallLog({ id: a.dataset.cid, name: a.dataset.cname || '' })
  }, true)
}

export function shouldAsk(pending, now) {
  return !!pending && now - pending.at >= MIN_MS && now - pending.at <= MAX_MS
}

let pending = null
let listening = false
// (v1.0.2194) แบบทั่วไป: กดโทรแล้วกลับมาที่แอป (คุยจริง ≥ 4 วิ) → เรียก fn เช่น เปิดฟอร์มบันทึกผลนัดติดตาม
let after = null
export function armAfterCall(fn) {
  if (typeof fn !== 'function') return
  after = { fn, at: Date.now() }
  if (!listening) { document.addEventListener('visibilitychange', onVisible); listening = true }
}
function onVisible() {
  if (document.visibilityState !== 'visible') return
  if (after) {
    const a = after
    if (shouldAsk(a, Date.now())) { after = null; a.fn() } else if (Date.now() - a.at > MAX_MS) after = null
  }
  if (!pending) return
  const p = pending
  if (!shouldAsk(p, Date.now())) { if (Date.now() - p.at > MAX_MS) pending = null; return }
  pending = null
  askOutcome(p)
}

// (v1.0.2239) ถามผลโทรทันที — กรณีโทรจากมือถืออีกเครื่อง/คอมพิวเตอร์ (ไม่มีการสลับแอป จึงไม่มี visibilitychange)
// คืน true ถ้ามีอะไรให้ถาม
export function askCallResultNow() {
  if (pending) { const p = pending; pending = null; askOutcome(p); return true }
  if (after) { const a = after; after = null; a.fn(); return true }
  return false
}

// เรียกตอนกดปุ่มโทร — customer = เอกสารลูกค้า (ต้องมี id) — hasPending() = ลูกค้ามีนัดค้างอื่นอยู่แล้วหรือไม่
export function armCallLog(customer, { hasPending = () => false, onSaved, incoming = false } = {}) {
  if (!customer?.id) return
  pending = { customer, hasPending, onSaved, incoming, at: Date.now() }
  if (!listening) { document.addEventListener('visibilitychange', onVisible); listening = true }
}

function askOutcome({ customer: c, hasPending, onSaved, incoming }) {
  const name = [c.firstName, c.lastName].filter(Boolean).join(' ') || c.name || c.customerName || 'ลูกค้า'
  let choice = ''
  prefetchPrograms()
  const { el, close } = openModal({
    title: incoming ? `📲 ${escHtml(name)} ติดต่อมา — คุยแล้วเป็นยังไง?` : `📞 โทรหา ${escHtml(name)} เป็นยังไงบ้าง?`, size: 'sm',
    body: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px" data-keep>
        ${CALL_OUTCOMES.map(o => `<button type="button" class="btn btn-secondary cl-o" data-k="${o.k}" style="padding:12px 8px">${o.label}</button>`).join('')}
      </div>
      ${['lead', 'pp'].includes(c.stage) && !c.isLost ? `<div id="cl-temp" style="display:none;margin-top:10px;font-size:0.85rem"><div style="color:var(--text-muted);margin-bottom:4px">ความสนใจตอนนี้</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">${CALL_TEMPS.map(([k, l]) => `<button type="button" class="btn btn-xs ${c.temperature === k ? 'btn-primary' : 'btn-secondary'} cl-t" data-t="${k}">${l}</button>`).join('')}</div></div>` : ''}
      ${['lead', 'pp'].includes(c.stage) && !c.isLost ? `<div id="cl-lost" style="display:none;margin-top:10px;font-size:0.85rem">
        <label style="display:flex;gap:8px;align-items:center;cursor:pointer"><input type="checkbox" id="cl-lost-on"> ⬛ ปิดเป็นเสียดีลเลย (เลือกเหตุผล)</label>
        <div id="cl-lost-chips" style="display:none;margin-top:6px">${reasonChipsHtml('cl-lost-chip')}</div></div>` : ''}
      <button type="button" class="btn btn-ghost btn-sm" id="cl-msg" style="display:none;width:100%;margin-top:8px">💬 คัดลอกข้อความส่ง LINE ลูกค้า</button>
      ${['lead', 'pp'].includes(c.stage) && !c.isLost ? '<button type="button" class="btn btn-ghost btn-sm" id="cl-quote" style="display:none;width:100%;margin-top:6px">📄 บันทึกแล้วทำใบเสนอราคาเลย</button>' : ''}
      <textarea class="input" id="cl-note" data-mic rows="2" style="margin-top:10px;width:100%;font-size:16px" placeholder="รายละเอียดเพิ่ม (ไม่บังคับ) เช่น นัดทดลองขับเสาร์นี้"></textarea>`,
    footer: `<button class="btn btn-secondary" id="cl-skip">ข้าม</button><button class="btn btn-primary" id="cl-save" disabled>💾 บันทึก</button>`,
  })
  el.querySelectorAll('.cl-o').forEach(b => b.addEventListener('click', () => {
    choice = b.dataset.k
    el.querySelectorAll('.cl-o').forEach(x => { x.className = `btn ${x.dataset.k === choice ? 'btn-primary' : 'btn-secondary'} cl-o` })
    el.querySelector('#cl-save').disabled = false
    const mb = el.querySelector('#cl-msg'); if (mb) mb.style.display = afterCallMessage(choice, c) ? '' : 'none'
    const tb = el.querySelector('#cl-temp'); if (tb) tb.style.display = choice === 'interested' || choice === 'thinking' ? '' : 'none'
    const qb = el.querySelector('#cl-quote'); if (qb) qb.style.display = choice === 'interested' ? '' : 'none'
    const lb = el.querySelector('#cl-lost'); if (lb) lb.style.display = choice === 'notinterested' ? '' : 'none'
  }))
  // (v1.0.2223) ไม่สนใจ → ติ๊กปิดเป็นเสียดีลพร้อมเหตุผลในขั้นเดียว (เหตุผลเข้าช่องรายละเอียด)
  el.querySelector('#cl-lost-on')?.addEventListener('change', e => { el.querySelector('#cl-lost-chips').style.display = e.target.checked ? '' : 'none' })
  if (el.querySelector('#cl-lost')) bindReasonChips(el, 'cl-lost-chip', el.querySelector('#cl-note'))
  // (v1.0.2222) คุยแล้ว → แตะปรับความสนใจ Hot/Warm/Cold ไปพร้อมกัน (ไม่แตะ = คงเดิม)
  let temp = c.temperature || ''
  el.querySelectorAll('.cl-t').forEach(b => b.addEventListener('click', () => {
    temp = b.dataset.t
    el.querySelectorAll('.cl-t').forEach(x => { x.className = `btn btn-xs ${x.dataset.t === temp ? 'btn-primary' : 'btn-secondary'} cl-t` })
  }))
  el.querySelector('#cl-msg')?.addEventListener('click', () => {
    const me = getState('user') || {}
    const seller = /@/.test(me.displayName || '') ? '' : String(me.displayName || '').trim().split(/\s+/)[0]
    let shop = ''; try { shop = getOrgInfo().name || '' } catch { shop = '' }
    const t = afterCallMessage(choice, c, { seller, shop, promo: promoForModel(c.interestedModel) })
    if (t) copyText(t, '📋 คัดลอกแล้ว — วางใน LINE ส่งลูกค้าได้เลย')
  })
  // (v1.0.2501) คุยแล้วสนใจ → บันทึกผลแล้วเปิดฟอร์มใบเสนอที่กรอกชื่อ/เบอร์/รุ่นให้ (ใบเสนอสร้างนัดตามเอง)
  let goQuote = false
  el.querySelector('#cl-quote')?.addEventListener('click', () => { goQuote = true; el.querySelector('#cl-save')?.click() })
  el.querySelector('#cl-skip').addEventListener('click', close)
  el.querySelector('#cl-save').addEventListener('click', async () => {
    if (!choice) return
    const t = callLogText(choice, String(el.querySelector('#cl-note').value || '').trim().replace(/\s*[-–—:]$/, ''))
    const me = getState('user') || {}
    el.querySelector('#cl-save').disabled = true
    try {
      await createDoc('comm_logs', { customerId: c.id, type: 'call', note: t.log, createdBy: me.displayName || me.email || me.uid || '', companyId: c.companyId ?? myEffectiveCompanyId() })
      if (t.contacted) { await touchCustomerContact(c.id); c.lastContactAt = new Date().toISOString() }
      if (choice === 'notinterested' && el.querySelector('#cl-lost-on')?.checked) {
        const reason = String(el.querySelector('#cl-note').value || '').trim().replace(/\s*[-–—:]$/, '').trim() || 'ไม่สนใจ (โทรคุยแล้ว)'
        try { await updateDocData('customers', c.id, { isLost: true, lostReason: reason, lostAt: new Date().toISOString() }); c.isLost = true; c.lostReason = reason } catch { /* ผลโทรบันทึกแล้ว */ }
      }
      if (temp && temp !== (c.temperature || '') && (choice === 'interested' || choice === 'thinking')) { try { await updateDocData('customers', c.id, { temperature: temp }); c.temperature = temp } catch { /* ผลโทรบันทึกแล้ว */ } }
      close(); showToast('✅ บันทึกผลการโทรแล้ว', 'success')
      onSaved?.(t)
      if (goQuote) {
        try { sessionStorage.setItem('lamom_quote_prefill', JSON.stringify({ customerId: c.id, customerName: name, phone: c.phone || '', email: c.email || '', lineId: c.lineId || '', interestedModel: carWanted(c), salesperson: c.assignedTo || me.displayName || '' })) } catch { /* เปิดฟอร์มเปล่า */ }
        const { navigate } = await import('../core/router.js'); navigate('/crm/quotation'); return
      }
      offerNextFollowup(c, t.nextHint, { me: me.displayName || '', hasPending: hasPending(), onSaved })
    } catch { goQuote = false; showToast('บันทึกไม่สำเร็จ', 'error'); el.querySelector('#cl-save').disabled = false }
  })
}
