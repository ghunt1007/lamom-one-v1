/**
 * การปฏิบัติตามกฎ — รายการที่ต้องตรวจเป็นรอบ กดผลได้เลย ไม่ผ่านส่งเป็นงานให้คนแก้
 * Route: /quality/compliance
 */
import { formatDate, todayBangkok, addDaysBangkok } from '../../utils/format.js'
import { openRecord } from '../../utils/recordForm.js'
import { showToast } from '../../core/store.js'
import { listLive, createDoc, updateDocData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as esc } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { getSalesStaff } from '../../data/masterData.js'
import { EVERY, checkPatch, checkGroups } from '../../utils/ruleChecks.js'

const CATS = { pdpa: '🛡 ข้อมูลส่วนบุคคล', labor: '👥 แรงงาน', tax: '🧾 ภาษี', safety: '⛑ ความปลอดภัย', ev_reg: '⚡ กฎเรื่องรถไฟฟ้า', finance: '💰 การเงิน', dealer: '🏪 มาตรฐานดีลเลอร์' }
const STATUS = { na: 'ยังไม่ได้ตรวจ', pass: 'ผ่าน', partial: 'ผ่านบางส่วน', fail: 'ไม่ผ่าน' }
const CRIT = { critical: 'สำคัญมาก', high: 'สำคัญ', normal: 'ปกติ' }

export default async function ComplianceCheckPage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  let items = [], cat = '', err = false
  const FORM = {
    icon: '✅', col: 'compliance_checklist', addText: 'เพิ่มรายการตรวจ', editText: 'แก้รายการตรวจ', nameOf: c => c.title, scoped: true,
    defaults: () => ({ cat: cat || 'safety', criticality: 'normal', every: '12', nextCheck: today }),
    formValue: c => ({ ...c, every: String(c.every || ''), status: c.status || 'na' }),
    fields: [
      { key: 'title', label: 'ต้องตรวจอะไร', required: true, wide: true }, { key: 'cat', label: 'หมวด', type: 'select', options: CATS, required: true }, { key: 'criticality', label: 'ความสำคัญ', type: 'select', options: CRIT, required: true },
      { key: 'owner', label: 'ผู้รับผิดชอบ', suggest: getSalesStaff() }, { key: 'every', label: 'ตรวจซ้ำ', type: 'select', options: EVERY }, { key: 'nextCheck', label: 'ตรวจครั้งถัดไป', type: 'date' }, { key: 'notes', label: 'หมายเหตุ', type: 'textarea' },
    ],
    toSave: (row, c) => ({ ...row, every: Number(row.every) || 0, ...(c ? {} : { status: 'na', lastCheck: '' }) }),
  }
  async function load() {
    try { items = await listLive('compliance_checklist', companyScopeFilters(), 'nextCheck', 'asc', 500); err = false } catch { err = true }
    if (container.__routerGen === myGen) render()
  }
  async function result(c, status, btn) {
    btn.disabled = true
    const patch = checkPatch(c, status, today)
    try { await updateDocData('compliance_checklist', c.id, patch) } catch { btn.disabled = false; return showToast('บันทึกไม่สำเร็จ', 'error') }
    Object.assign(c, patch)
    let sent = false
    if (status === 'fail' && c.owner && c.owner !== '-') try { await createDoc('tasks', { title: `📌 แก้ข้อที่ไม่ผ่าน: ${c.title}`, desc: `จากการตรวจ${(CATS[c.cat] || '').replace(/^\S+ /, '')} ${formatDate(today)}`, priority: 'high', status: 'todo', dueDate: addDaysBangkok(3), assignedTo: c.owner, department: '', originDept: '', companyId: myEffectiveCompanyId() || null }); sent = true } catch { /* บอกในข้อความด้านล่าง */ }
    render()
    if (status === 'pass') showToast(patch.nextCheck ? `✅ ผ่าน ตรวจอีกครั้ง ${formatDate(patch.nextCheck)}` : '✅ ผ่านแล้ว ตั้งรอบตรวจซ้ำได้ที่ ✏️', 'success')
    else showToast(sent ? `ส่งงานแก้ให้ ${c.owner} แล้ว ครบกำหนดใน 3 วัน` : 'บันทึกแล้ว ใส่ผู้รับผิดชอบเพื่อส่งงานแก้ให้ได้', sent ? 'success' : 'warning')
  }
  const card = (c, tone) => {
    const late = c.nextCheck && c.nextCheck < today && tone !== 'success'
    return `<div class="card" style="padding:14px 16px;--tone:var(--${tone})">
      <div style="display:flex;justify-content:space-between;gap:10px;font-size:0.82rem;color:var(--text-muted)"><span>${CATS[c.cat] || ''}</span><span>${c.criticality && c.criticality !== 'normal' ? `<b style="color:var(--${c.criticality === 'critical' ? 'danger' : 'warning'})">${CRIT[c.criticality] || ''}</b>` : ''}</span></div>
      <div style="font-weight:700;margin-top:4px;overflow-wrap:anywhere">${esc(c.title)}</div>
      <div style="font-size:0.84rem;color:var(--text-muted);margin-top:3px">${[STATUS[c.status] || STATUS.na, c.owner && c.owner !== '-' ? esc(c.owner) : '', c.nextCheck ? `<span${late ? ' style="color:var(--danger);font-weight:700"' : ''}>${late ? 'เลยกำหนด' : 'ตรวจ'} ${formatDate(c.nextCheck)}</span>` : '', EVERY[c.every]].filter(Boolean).join(' · ')}</div>
      ${c.notes ? `<div style="font-size:0.84rem;margin-top:5px;white-space:pre-line;overflow-wrap:anywhere">${esc(c.notes)}</div>` : ''}
      <div style="display:flex;gap:7px;margin-top:10px">${tone === 'success' ? '' : `<button class="btn btn-sm btn-success cp-r" data-id="${c.id}" data-s="pass">✓ ${tone === 'danger' ? 'แก้แล้ว ผ่าน' : 'ผ่าน'}</button>${tone === 'danger' ? '' : `<button class="btn btn-sm btn-secondary cp-r" data-id="${c.id}" data-s="fail">✗ ไม่ผ่าน</button>`}`}<button class="btn btn-sm btn-ghost cp-e" data-id="${c.id}" aria-label="แก้ไข">✏️</button></div>
    </div>`
  }
  function render() {
    const g = checkGroups(items.filter(c => !cat || c.cat === cat), today), all = checkGroups(items, today), used = Object.keys(CATS).filter(k => items.some(c => c.cat === k))
    const sec = (t, l, tone) => l.length ? `<div style="font-weight:700;margin:16px 0 8px">${t} <span style="font-weight:400;color:var(--text-muted)">${l.length}</span></div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:10px">${l.map(c => card(c, tone)).join('')}</div>` : ''
    container.innerHTML = `<div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">✅ การปฏิบัติตามกฎ</div><div class="page-subtitle">ถึงรอบแล้วกดผลได้เลย ข้อที่ไม่ผ่านส่งเป็นงานให้คนแก้</div></div><div class="page-actions"><button class="btn btn-primary" id="cp-n">+ เพิ่มรายการ</button></div></div></section>
      <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:14px">${kpi('❌ ต้องแก้', all.fix.length, all.fix.length ? 'danger' : 'secondary')}${kpi('⏰ ถึงรอบตรวจ', all.due.length, all.due.length ? 'warning' : 'secondary')}${kpi('✅ เรียบร้อย', all.ok.length, 'success')}</div>
      ${used.length > 1 ? `<div style="display:flex;gap:6px;flex-wrap:wrap">${['', ...used].map(k => `<button class="btn btn-sm ${cat === k ? 'btn-primary' : 'btn-secondary'} cp-c" data-k="${k}">${k ? CATS[k] : 'ทุกหมวด'}</button>`).join('')}</div>` : ''}
      ${err ? '<div class="card" style="padding:14px;--tone:var(--danger)">โหลดข้อมูลไม่ได้ ลองเปิดหน้านี้ใหม่</div>' : ''}
      ${sec('❌ ต้องแก้', g.fix, 'danger')}${sec('⏰ ถึงรอบตรวจ', g.due, 'warning')}${sec('✅ เรียบร้อย', g.ok, 'success')}
      ${!err && !items.length ? '<div class="card empty-state" style="padding:34px"><div class="empty-icon">✅</div><div class="empty-title">ยังไม่มีรายการตรวจ</div><div class="empty-desc">เช่น ถังดับเพลิง ใบอนุญาต ป้ายราคา ตั้งรอบตรวจไว้แล้วระบบเตือนในปฏิทินงาน</div></div>' : ''}
    </div>`
    const at = (q, f) => container.querySelectorAll(q).forEach(b => b.addEventListener('click', () => f(items.find(c => c.id === b.dataset.id), b)))
    at('#cp-n', () => openRecord(FORM, null, { rows: items, reload: load }))
    at('.cp-c', (_, b) => { cat = b.dataset.k; render() })
    at('.cp-e', c => openRecord(FORM, c, { rows: items, reload: load }))
    at('.cp-r', (c, b) => result(c, b.dataset.s, b))
  }
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await load()
}
