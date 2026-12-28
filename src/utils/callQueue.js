// (v1.0.2193) 📞 โทรไล่ทีละคน — รวมทุกคนที่มีปุ่มโทรในหน้า "งานวันนี้" เป็นคิวเดียว
// แตะ 📞 โทร → คุยเสร็จกลับมาแอป บันทึกผล (callLogger) → คิวเลื่อนไปคนถัดไปเอง ไม่ต้องเลื่อนหาเองทีละหมวด
import { openModal } from './modal.js'
import { armCallLog, afterCallMessage, askCallResultNow } from './callLogger.js'
import { escHtml } from './escape.js'
import { formatDate } from './format.js'
import { salesSteps, salesSignals } from './salesBoost.js'
import { customerCallHint } from './callTimes.js'

const digits = p => String(p || '').replace(/\D/g, '')

// entries = [{ cid, why }] ตามลำดับในหน้า → ตัดคนซ้ำ (คนเดียวอยู่หลายหมวด เก็บหมวดแรก = ด่วนสุด)
// และตัดคนที่ไม่มีเบอร์ / หาไม่เจอ
export function buildCallQueue(entries, customers) {
  const byId = new Map((customers || []).map(c => [c.id, c]))
  const seen = new Set(), out = []
  for (const e of entries || []) {
    const c = byId.get(e?.cid)
    if (!c || seen.has(c.id) || digits(c.phone).length < 9) continue
    seen.add(c.id)
    out.push({ c, why: String(e.why || '') })
  }
  return out
}

// (v1.0.2197) คุยอะไรดี — ก่อนโทรเห็นว่าลูกค้าอยู่ขั้นไหน ขั้นต่อไปควรชวนอะไร + งานขายที่เกิดขึ้นจริง
// ctx = { finApps, quotes, testDrives, tradeIns } (ไม่ส่ง = ไม่แสดง) · pure → ทดสอบได้
const NEXT_TALK = {
  contact: 'แนะนำตัว ถามรุ่นที่สนใจ งบ และช่วงที่อยากได้รถ',
  td: 'ชวนมาทดลองขับ — เสนอวัน/เวลาให้เลือก',
  quote: 'ส่งใบเสนอราคา + ค่างวดให้ดู',
  fin: 'ชวนยื่นไฟแนนซ์ ขอเอกสาร',
  book: 'ปิดการขาย ชวนวางเงินจอง',
  deliver: 'นัดวันส่งมอบรถ',
}
export function callTalk(c, ctx) {
  if (!c || !ctx) return null
  const j = salesSteps(c, ctx)
  const sig = salesSignals(c, ctx).signals
  if (!j.steps.length) return null
  return {
    journey: j.steps.map(s => (s.skipped ? '–' : s.done ? '✓' : j.next?.key === s.key ? '▶' : '○') + s.label).join(' → '),
    next: j.next ? { key: j.next.key, label: j.next.label, talk: NEXT_TALK[j.next.key] || '' } : null,
    signals: sig,
  }
}

// (v1.0.2202) ครั้งก่อนคุยอะไรไว้ — บันทึกติดต่อล่าสุดของลูกค้า (โทร/LINE/จด) ก่อนกดโทร
// logs = comm_logs ของลูกค้าคนนี้ · คืนข้อความบรรทัดเดียวหรือ ''
export function lastContactLine(logs, fmt = {}) {
  const ts = v => { const t = v?.toDate ? v.toDate().getTime() : Date.parse(v); return Number.isFinite(t) ? t : 0 }
  const l = (logs || []).filter(x => x && !x.deleted && String(x.note || '').trim()).sort((a, b) => ts(b.createdAt) - ts(a.createdAt))[0]
  if (!l) return ''
  const icon = l.type === 'line' ? '💬' : l.type === 'call' ? '📞' : '🗒️'
  const when = ts(l.createdAt) && fmt.dmy ? ` · ${fmt.dmy(l.createdAt)}${fmt.hm ? ' ' + fmt.hm(l.createdAt) : ''}` : ''
  return `🕘 ครั้งก่อน ${icon} ${String(l.note).trim().slice(0, 120)}${when}${l.createdBy && !/@/.test(l.createdBy) ? ` (${l.createdBy})` : ''}`
}
// (v1.0.2204) โทรไม่ติดกี่ครั้งติดกัน (นับจากล่าสุด หยุดเมื่อเจอการติดต่อแบบอื่น)
export function noAnswerStreak(logs) {
  const ts = v => { const t = v?.toDate ? v.toDate().getTime() : Date.parse(v); return Number.isFinite(t) ? t : 0 }
  let n = 0
  for (const l of (logs || []).filter(x => x && !x.deleted).sort((a, b) => ts(b.createdAt) - ts(a.createdAt))) {
    if (l.type === 'call' && /^ไม่รับสาย|โทรไม่ติด/.test(String(l.note || ''))) n++
    else break
  }
  return n
}
const lastCache = new Map()
async function loadLast(cid) {
  if (!cid) return []
  if (lastCache.has(cid)) return lastCache.get(cid)
  const [{ listDocs }, { companyScopeFilters }] = await Promise.all([import('../core/db.js'), import('../core/companyScope.js')])
  const rows = await listDocs('comm_logs', [['customerId', '==', cid], ...companyScopeFilters()], 'createdAt', 'desc', 10).catch(() => [])
  lastCache.set(cid, rows)
  return rows
}

// (v1.0.2206) สรุปคิวโทร: results = [{ name, log }] (log = callLogText().log) → { head, text }
export function queueSummary(results) {
  const n = { ok: 0, think: 0, na: 0, no: 0, appt: 0 }
  for (const r of results || []) {
    const l = String(r.log || '')
    if (/^คุยแล้ว สนใจ/.test(l)) n.ok++
    else if (/^ขอคิด/.test(l)) n.think++
    else if (/^ไม่รับสาย/.test(l)) n.na++
    else if (/^ไม่สนใจ/.test(l)) n.no++
    else if (/^(จองคิว|นัด)/.test(l)) n.appt++
  }
  const head = [n.ok && `😊 สนใจ ${n.ok}`, n.think && `🤔 ขอคิด ${n.think}`, n.na && `📵 ไม่รับ ${n.na}`, n.no && `🙅 ไม่สนใจ ${n.no}`, n.appt && `📅 นัดได้ ${n.appt}`].filter(Boolean).join(' · ')
  const text = [`📞 สรุปโทร ${(results || []).length} สาย${head ? ' — ' + head : ''}`, ...(results || []).map((r, k) => `${k + 1}. ${r.name}: ${r.log}`)].join('\n')
  return { head, text }
}

// (v1.0.2241) คนที่ไม่รับสายในคิวรอบนี้ (ตัดคนซ้ำ) → เปิดคิวใหม่โทรซ้ำ
export function noAnswerRetry(results) {
  const seen = new Set()
  return (results || []).filter(r => r?.entry?.c && /^ไม่รับสาย/.test(String(r.log || '')) && !seen.has(r.entry.c.id) && seen.add(r.entry.c.id)).map(r => r.entry)
}

export const custName = c => [c.firstName, c.lastName].filter(Boolean).join(' ') || c.name || 'ลูกค้า'

// queue = buildCallQueue(...) · hasPending(c) = มีนัดค้างอยู่แล้วไหม · onSaved = ส่งต่อให้หน้าเดิม (เช่น render ใหม่)
// onOpen(c) = เปิดข้อมูลลูกค้า (ปิดคิวก่อน)
// (v1.0.2198) onCall(entry, advance) = หน้าที่มีฟอร์มบันทึกผลของตัวเอง (เช่น นัดติดตาม) จัดการเอง แล้วเรียก advance() เมื่อบันทึกผลแล้ว
// (v1.0.2229) advance('ข้อความผล') → ขึ้นในสรุปท้ายคิวด้วย
// (v1.0.2205) onNext(c) = ไปทำขั้นต่อไปของลูกค้า (นัดลองขับ/ใบเสนอ/ไฟแนนซ์/ใบจอง) — ปุ่มขึ้นเมื่อรู้ขั้นต่อไป
const NEXT_GO = { td: '🚙 นัดทดลองขับ', quote: '📄 ทำใบเสนอราคา', fin: '🏦 ยื่นไฟแนนซ์', book: '📝 ทำใบจอง' }
export function nextGoLabel(talk) { return talk?.next ? NEXT_GO[talk.next.key] || '' : '' }
// (v1.0.2210) จำคนที่โทร/ข้ามไปแล้ววันนี้ (เครื่องนี้) → เปิดคิวใหม่ (เช่น กลับจากทำใบเสนอ) ต่อจากคนที่ยังไม่ได้โทร
const DONE_KEY = 'lamom_cq_done'
const bkkDay = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
function readDone() {
  try { const o = JSON.parse(globalThis.localStorage?.getItem(DONE_KEY) || 'null'); return new Set(o?.date === bkkDay() ? o.ids || [] : []) } catch { return new Set() }
}
function markDone(id) {
  try { const d = readDone(); d.add(id); globalThis.localStorage?.setItem(DONE_KEY, JSON.stringify({ date: bkkDay(), ids: [...d].slice(-500) })) } catch { /* ไม่ได้ก็แค่ไม่จำ */ }
}
// คนที่ยังไม่ได้โทรขึ้นก่อน (คงลำดับเดิม) คนที่ทำแล้วไปท้ายคิว · คืน { queue, done }
export function orderByDone(queue, done) {
  const a = [], b = []
  for (const e of queue || []) (done?.has(e.c.id) ? b : a).push(e)
  return { queue: a.length ? [...a, ...b] : [...(queue || [])], done: a.length ? b.length : 0 }
}

function showResultHint() { import('../core/store.js').then(m => m.showToast('กด 📞 โทร ก่อน แล้วค่อยบันทึกผล', 'info')).catch(() => {}) }

export function openCallQueue(queue, opts = {}) {
  const { hasPending = () => false, onSaved, onOpen, ctx = null, onCall = null, onNext = null, fresh = false } = opts
  if (!queue?.length) return
  const od = fresh ? { queue, done: 0 } : orderByDone(queue, readDone())
  queue = od.queue
  let i = 0, called = 0, closed = false
  const results = [] // (v1.0.2206) ผลโทรในคิวนี้ → สรุปตอนจบ
  const { el, close } = openModal({
    title: `📞 โทรไล่ทีละคน (${queue.length} คน)`, size: 'sm',
    body: '<div id="cq-body"></div>',
    footer: '<button class="btn btn-secondary" id="cq-skip">⏭ ข้าม</button><button class="btn btn-secondary" id="cq-close">ปิด</button>',
    onClose: () => { closed = true },
  })
  const body = el.querySelector('#cq-body')
  const next = () => { if (queue[i]) markDone(queue[i].c.id); i++; paint() }
  function paint() {
    if (closed || !el.isConnected) return
    const skip = el.querySelector('#cq-skip')
    if (i >= queue.length) {
      body.innerHTML = `<div style="text-align:center;padding:18px 6px"><div style="font-size:2.2rem">🎉</div>
        <div style="font-weight:700;font-size:1.05rem;margin-top:6px">ครบคิวแล้ว</div>
        <div style="color:var(--text-muted);margin-top:4px">บันทึกผลโทร ${called} จาก ${queue.length} คน</div>
        ${results.length ? `<div style="margin-top:10px;font-size:0.88rem">${escHtml(queueSummary(results).head)}</div>
        <button type="button" class="btn btn-secondary btn-sm" id="cq-sum" style="margin-top:10px">📋 คัดลอกสรุปส่งหัวหน้า</button>` : ''}</div>`
      // (v1.0.2241) โทรซ้ำเฉพาะคนที่ไม่รับสายในรอบนี้
      { const retry = noAnswerRetry(results)
        if (retry.length) {
          const rb = document.createElement('button')
          rb.type = 'button'; rb.className = 'btn btn-primary btn-sm'; rb.id = 'cq-retry'; rb.style.cssText = 'margin-top:8px;width:100%'
          rb.textContent = `🔁 โทรซ้ำคนที่ไม่รับสาย (${retry.length})`
          rb.addEventListener('click', () => { close(); openCallQueue(retry, { ...opts, fresh: true }) })
          body.firstElementChild?.appendChild(rb)
        } }
      body.querySelector('#cq-sum')?.addEventListener('click', () => import('./copyText.js').then(m => m.copyText(queueSummary(results).text, '📋 คัดลอกสรุปแล้ว — วางใน LINE ได้เลย')).catch(() => {}))
      if (skip) skip.style.display = 'none'
      return
    }
    const { c, why } = queue[i]
    const tel = digits(c.phone)
    const pct = Math.round(i / queue.length * 100)
    body.innerHTML = `
      ${od.done && i === 0 ? `<div class="cq-resume" style="font-size:0.78rem;color:var(--text-muted);margin-bottom:6px">↻ ${od.done} คนที่โทร/ข้ามไปแล้ววันนี้ ย้ายไปท้ายคิว</div>` : ''}
      <div style="display:flex;justify-content:space-between;font-size:0.8rem;color:var(--text-muted);margin-bottom:6px"><span>คนที่ ${i + 1} / ${queue.length}</span><span>โทรแล้ว ${called}</span></div>
      <div style="height:6px;border-radius:3px;background:var(--surface-2);margin-bottom:14px"><div style="height:100%;width:${pct}%;border-radius:3px;background:var(--success)"></div></div>
      <div style="font-weight:800;font-size:1.15rem;overflow-wrap:anywhere">${escHtml(custName(c))}</div>
      ${why ? `<div style="margin-top:4px"><span class="badge badge-warning">${escHtml(why)}</span></div>` : ''}
      <div style="color:var(--text-muted);margin-top:6px;font-size:0.88rem">${[c.interestedModel ? '🚗 ' + escHtml(c.interestedModel) : '', c.lastContactAt ? 'ติดต่อล่าสุด ' + formatDate(c.lastContactAt) : c._pseudo ? '' : 'ยังไม่เคยติดต่อ'].filter(Boolean).join(' · ')}</div>
      ${(() => { let t = null; try { t = callTalk(c, ctx) } catch { t = null } const go = onNext ? nextGoLabel(t) : ''; return t ? `<div class="cq-talk" style="margin-top:8px;font-size:0.82rem;padding:8px 10px;border-radius:10px;border:1px solid var(--border);overflow-wrap:anywhere">
        <div style="color:var(--text-muted)">🧭 ${escHtml(t.journey)}</div>
        ${t.next ? `<div style="margin-top:4px;font-weight:700">💬 คุยเรื่อง: ${escHtml(t.next.talk || t.next.label)}</div>` : ''}
        ${t.signals.length ? `<div style="margin-top:4px;color:var(--text-muted)">${t.signals.map(escHtml).join(' · ')}</div>` : ''}
        ${go ? `<button type="button" class="btn btn-secondary btn-xs" id="cq-next" style="margin-top:6px">➡️ ${escHtml(go)}</button>` : ''}</div>` : '' })()}
      <div class="cq-last" style="margin-top:6px;font-size:0.82rem;color:var(--text-muted);overflow-wrap:anywhere"></div>
      ${c.notes ? `<div style="margin-top:8px;font-size:0.82rem;padding:8px 10px;border-radius:10px;background:var(--surface-2);overflow-wrap:anywhere;max-height:4.5em;overflow:hidden">📝 ${escHtml(String(c.notes).slice(0, 160))}</div>` : ''}
      <a class="btn btn-primary" id="cq-call" href="tel:${escHtml(tel)}" style="display:flex;justify-content:center;width:100%;margin-top:14px;padding:14px;font-size:1.05rem">📞 โทร ${escHtml(c.phone)}</a>
      <button type="button" class="btn btn-success btn-sm" id="cq-result" style="display:none;width:100%;margin-top:8px">📝 คุยจบแล้ว — บันทึกผลโทร</button>
      ${onOpen ? '<button type="button" class="btn btn-secondary btn-sm" id="cq-open" style="width:100%;margin-top:8px">👤 ดูข้อมูลลูกค้า</button>' : ''}
      <div style="font-size:0.75rem;color:var(--text-muted);margin-top:10px;text-align:center">วางสายแล้วกลับมาที่แอป → เลือกผลการโทร → ขึ้นคนถัดไปให้เอง</div>`
    { const at = i, box = body.querySelector('.cq-last'), cid = c.customerId || c.id
      if (!c._noLog && !/^bk_|^booking/.test(String(cid))) loadLast(cid).then(rows => {
        if (closed || at !== i || !box.isConnected) return
        import('./format.js').then(({ dmy, hm }) => {
          // (v1.0.2211) ช่วงเวลาที่ลูกค้าคนนี้เคยรับสาย (callTimes.customerCallHint เดียวกับหน้าลูกค้า)
          let tip = ''; try { tip = customerCallHint(rows) } catch { tip = '' }
          box.textContent = [lastContactLine(rows, { dmy, hm }), /^⏰/.test(tip) ? tip : ''].filter(Boolean).join('\n')
          box.style.whiteSpace = 'pre-line'
          const na = noAnswerStreak(rows)
          if (na >= 2) {
            const w = document.createElement('div')
            w.className = 'cq-na'
            w.style.cssText = 'margin-top:6px;padding:8px 10px;border-radius:10px;background:var(--warning-dim, rgba(245,165,36,.12));color:var(--text);font-size:0.82rem'
            w.innerHTML = `📵 ไม่รับสาย ${na} ครั้งติดกัน — ลองทัก LINE/SMS ก่อน แล้วค่อยโทร <button type="button" class="btn btn-secondary btn-xs cq-na-copy" style="margin-top:6px">💬 คัดลอกข้อความ</button> <button type="button" class="btn btn-secondary btn-xs cq-na-sent" style="margin-top:6px;display:none">✅ ส่งแล้ว → คนถัดไป</button>`
            // (v1.0.2214) ส่งข้อความแล้ว → จดในไทม์ไลน์ลูกค้า (type line) แล้วขึ้นคนถัดไป ไม่ต้องโทรซ้ำ
            w.querySelector('.cq-na-sent').addEventListener('click', async e => {
              e.currentTarget.disabled = true
              try {
                const [{ createDoc }, { getState }, { myEffectiveCompanyId }] = await Promise.all([import('../core/db.js'), import('../core/store.js'), import('../core/companyScope.js')])
                const me = getState('user') || {}
                await createDoc('comm_logs', { customerId: c.customerId || c.id, type: 'line', note: 'ทักข้อความแล้ว (โทรไม่ติด)', createdBy: me.displayName || me.email || me.uid || '', companyId: c.companyId ?? myEffectiveCompanyId() })
                lastCache.delete(c.customerId || c.id)
              } catch { /* จดไม่ได้ก็ไปต่อ */ }
              if (at === i && !closed) next()
            })
            w.querySelector('.cq-na-copy').addEventListener('click', async () => {
              const [{ copyText }, { getState }, { getOrgInfo }] = await Promise.all([import('./copyText.js'), import('../core/store.js'), import('./print.js')])
              const me = getState('user') || {}
              const seller = /@/.test(me.displayName || '') ? '' : String(me.displayName || '').trim().split(/\s+/)[0]
              let shop = ''; try { shop = getOrgInfo().name || '' } catch { shop = '' }
              copyText(afterCallMessage('noanswer', c, { seller, shop }), '📋 คัดลอกแล้ว — วางใน LINE/SMS ส่งลูกค้าได้เลย')
              const sent = w.querySelector('.cq-na-sent'); if (sent) sent.style.display = ''
            })
            box.after(w)
          }
        }).catch(() => {})
      }).catch(() => {}) }
    // (v1.0.2239) โทรจากเครื่องอื่น/คอมฯ ไม่มีการสลับแอป → ปุ่มบันทึกผลเอง
    body.querySelector('#cq-result')?.addEventListener('click', () => { if (!askCallResultNow()) showResultHint() })
    body.querySelector('#cq-call').addEventListener('click', () => {
      lastCache.delete(c.customerId || c.id)
      { const rb = body.querySelector('#cq-result'); if (rb) setTimeout(() => { if (rb.isConnected) rb.style.display = '' }, 1500) }
      let moved = false
      if (onCall) { onCall(queue[i], log => { if (!moved) { moved = true; called++; if (typeof log === 'string' && log.trim()) results.push({ name: custName(c), log: log.trim().slice(0, 120), entry: queue[i] }); next() } }); return }
      armCallLog(c, {
        hasPending: () => hasPending(c),
        onSaved: r => {
          onSaved?.(r, c)
          // callLogger เรียก onSaved 2 ครั้ง: ผลโทร (มี .log) แล้วนัดถัดไป — เลื่อนคิวครั้งเดียวตอนบันทึกผล
          if (r?.log !== undefined && !moved) { moved = true; called++; results.push({ name: custName(c), log: r.log, entry: queue[i] }); next() }
        },
      })
    })
    body.querySelector('#cq-open')?.addEventListener('click', () => { close(); onOpen(c) })
    body.querySelector('#cq-next')?.addEventListener('click', () => { close(); onNext(c) })
  }
  el.querySelector('#cq-skip').addEventListener('click', next)
  el.querySelector('#cq-close').addEventListener('click', close)
  paint()
}
