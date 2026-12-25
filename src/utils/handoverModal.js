import { listDocs, listAllDocs, updateDocData } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { showToast } from '../core/store.js'
import { normName } from '../core/hierarchy.js'
import { openModal } from './modal.js'
import { escHtml } from './escape.js'
import { staffChoices } from './leadAssign.js'
import { notifyTeam } from './teamNotify.js'
import { HANDOVER_COLS, sellersWithCustomers, matchSeller, planHandover, handoverSummary, applyHandover, reverseHandover } from './handover.js'

async function load() {
  const f = companyScopeFilters(), cols = Object.keys(HANDOVER_COLS)
  const [customers, staff, ...rest] = await Promise.all([
    listAllDocs('customers', f, 'createdAt', 'desc', 500), listDocs('staff', f, 'firstName', 'asc', 1000).catch(() => []),
    ...cols.map(c => listAllDocs(c, f, 'createdAt', 'desc', 500).catch(() => listDocs(c, f, 'createdAt', 'desc', 3000))),
  ])
  return { customers, staff, ...Object.fromEntries(cols.map((c, i) => [c, rest[i]])) }
}

/** จำนวนลูกค้าที่ยังอยู่ในมือของพนักงานคนนี้ (ไว้ถามตอนลาออก/ลบ) */
export async function customersHeldBy(name, nickname = '') {
  try { return matchSeller(sellersWithCustomers(await listAllDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 500)), name, nickname) } catch { return null }
}

/** พนักงานคนเดิมแต่แก้ชื่อ → ผู้ดูแลที่เป็นชื่อเดิมเป๊ะๆ เปลี่ยนตาม · ไม่ throw */
export async function renameSellerWork(oldName, newName) {
  if (!normName(oldName) || !normName(newName) || normName(oldName) === normName(newName)) return { done: 0, failed: 0 }
  try {
    const d = await load()
    // มีพนักงานอีกคนใช้ชื่อเดิมนี้อยู่จริง → ไม่แตะ (ไม่รู้ว่าลูกค้าเป็นของใคร)
    if (staffChoices((d.staff || []).map(s => s && { ...s, status: '' })).some(s => normName(s.name) === normName(oldName))) return { done: 0, failed: 0 }
    const r = await applyHandover(planHandover({ ...d, from: oldName, to: [newName] }).writes, updateDocData)
    return { done: r.done.length, failed: r.failed }
  } catch { return { done: 0, failed: 0 } }
}

export async function openHandover({ name = '', nickname = '', to = '', onDone } = {}) {
  let d
  try { d = await load() } catch { showToast('โหลดรายชื่อลูกค้าไม่สำเร็จ ลองใหม่อีกครั้ง', 'error'); return }
  const sellers = sellersWithCustomers(d.customers)
  if (!sellers.length) { showToast('ยังไม่มีลูกค้าที่มีผู้ดูแล', 'info'); return }
  const hit = matchSeller(sellers, name, nickname)
  if (name && !hit) { showToast(`${name} ไม่มีลูกค้าค้างอยู่ในมือ`, 'info'); return }
  let from = hit?.name || ''
  const picked = new Set()
  const people = staffChoices((d.staff || []).filter(s => s.status !== 'inactive')).map(s => s.name)
  sellers.forEach(s => { if (!people.some(p => normName(p) === normName(s.name) || normName(p).split(' ')[0] === normName(s.name))) people.push(s.name) })
  // (v1.0.3128) LAMI "โอนลูกค้าสมชายทั้งหมดไปให้กมล" → เลือกคนรับไว้ให้ (ชื่อเต็มหรือชื่อแรกตรงกัน)
  if (to) { const t = normName(to), p = people.find(x => normName(x) !== normName(from) && (normName(x) === t || normName(x).split(' ')[0] === t)); if (p) picked.add(p) }
  let plan = null
  const m = openModal({
    title: '🤝 โอนลูกค้าให้คนอื่นดูแล', size: 'md',
    body: `<div style="display:grid;gap:14px">
      <div class="input-group"><label class="input-label" for="ho-from">โอนจาก</label>
        <select class="input" id="ho-from"><option value="">— เลือกคนที่จะโอนออก —</option>${sellers.map(s => `<option value="${escHtml(s.name)}" ${s.name === from ? 'selected' : ''}>${escHtml(s.name)} (${s.n} คน)</option>`).join('')}</select></div>
      <div><div class="input-label" style="margin-bottom:6px">ให้ใครดูแลต่อ <span style="color:var(--text-muted);font-weight:400">(เลือกหลายคน = แบ่งเท่าๆ กัน)</span></div>
        <div id="ho-to" data-wrap style="display:flex;flex-wrap:wrap;gap:8px"></div></div>
      <div id="ho-sum" role="status" style="padding:12px;border-radius:10px;background:var(--surface-2);font-size:0.85rem;line-height:1.7"></div>
      <div style="font-size:0.75rem;color:var(--text-muted);line-height:1.6">ใบจองยังเป็นชื่อคนขายเดิม ค่าคอมจึงไม่เปลี่ยน · โอนแล้วกดย้อนกลับได้</div>
    </div>`,
    footer: '<button class="btn btn-secondary" id="ho-no">ปิด</button><button class="btn btn-primary" id="ho-ok" disabled>🤝 โอนเลย</button>',
  })
  const $ = s => m.el.querySelector(s)
  const paint = () => {
    $('#ho-to').innerHTML = people.filter(p => normName(p) !== normName(from)).map(p => `<button type="button" class="btn btn-sm ${picked.has(p) ? 'btn-primary' : 'btn-secondary'}" data-p="${escHtml(p)}" aria-pressed="${picked.has(p)}" style="min-height:40px">${picked.has(p) ? '✓ ' : ''}${escHtml(p)}</button>`).join('') || '<span style="color:var(--text-muted)">ยังไม่มีพนักงานคนอื่นในระบบ</span>'
    $('#ho-to').querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => { picked.has(b.dataset.p) ? picked.delete(b.dataset.p) : picked.add(b.dataset.p); paint() }))
    plan = planHandover({ ...d, from, to: [...picked] })
    $('#ho-sum').innerHTML = !from ? 'เลือกคนที่จะโอนออกก่อน' : !plan.writes.length ? 'แตะชื่อคนที่จะรับช่วงต่อ'
      : `<b>${escHtml(handoverSummary(plan.counts))}</b><br>${plan.per.map(p => `${escHtml(p.name)} รับ ${p.n} คน`).join('<br>')}`
    $('#ho-ok').disabled = !plan.writes.length
  }
  $('#ho-from').addEventListener('change', e => { from = e.target.value; [...picked].forEach(p => { if (normName(p) === normName(from)) picked.delete(p) }); paint() })
  $('#ho-no').addEventListener('click', () => m.close())
  $('#ho-ok').addEventListener('click', async () => {
    const btn = $('#ho-ok'), todo = plan
    btn.disabled = true; $('#ho-from').disabled = true; $('#ho-to').querySelectorAll('button').forEach(b => { b.disabled = true })
    const res = await applyHandover(todo.writes, updateDocData, (n, all) => { btn.textContent = `กำลังโอน ${n}/${all}` })
    btn.remove()
    $('#ho-sum').innerHTML = `${res.failed ? `⚠️ โอนได้ ${res.done.length} รายการ ไม่สำเร็จ ${res.failed} รายการ — เปิดหน้านี้แล้วโอนอีกครั้งเพื่อเก็บส่วนที่เหลือ` : `✅ โอนเรียบร้อย <b>${escHtml(handoverSummary(todo.counts))}</b>`}<br><button class="btn btn-sm btn-secondary" id="ho-undo" style="margin-top:8px;min-height:40px">↩️ ย้อนกลับ</button>`
    if (res.done.length) for (const p of todo.per.filter(x => x.n)) notifyTeam({ type: 'customer', title: `🤝 ได้รับลูกค้าใหม่ ${p.n} คน`, body: `โอนมาจาก ${from} — นัดที่ค้างย้ายมาให้แล้ว`, link: '/crm/customers', names: [p.name] }).catch(() => {})
    $('#ho-undo').addEventListener('click', async e => {
      e.currentTarget.disabled = true
      const back = await applyHandover(reverseHandover(res.done), updateDocData, (n, all) => { e.target.textContent = `กำลังย้อนกลับ ${n}/${all}` })
      m.close(); showToast(back.failed ? `⚠️ ย้อนกลับไม่ครบ ${back.failed} รายการ` : `↩️ ย้อนกลับแล้ว ลูกค้าอยู่กับ ${from} เหมือนเดิม`, back.failed ? 'warning' : 'success'); onDone?.({ undone: true })
    })
    onDone?.({ undone: false })
  })
  paint()
}
