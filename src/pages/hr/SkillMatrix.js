/**
 * ตารางทักษะ — พนักงานแต่ละคนทำอะไรได้ระดับไหน และทักษะไหนพึ่งคนเดียวอยู่
 * Route: /hr/skills
 */
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, on } from '../../core/store.js'
import { listLive, createDoc, updateDocData, softDelete } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { openRecord } from '../../utils/recordForm.js'
import { LEVELS, skillGrid } from '../../utils/skillGrid.js'

const CATS = ['ขาย', 'ช่าง', 'ทั่วไป']

export default async function SkillMatrixPage(container) {
  const myGen = container.__routerGen
  let staff = [], records = [], skills = [], dept = ''
  async function load() {
    const f = companyScopeFilters()
    try { [staff, records, skills] = await Promise.all([listLive('staff', f, 'firstName', 'asc', 1000), listLive('staff_skills', f, 'name', 'asc', 1000), listLive('skill_definitions', [], 'order', 'asc', 300)]) } catch { showToast('โหลดข้อมูลไม่สำเร็จ', 'error') }
    if (container.__routerGen === myGen) render()
  }
  const FORM = {
    icon: '🧩', addText: 'เพิ่มทักษะ', editText: 'แก้ไขทักษะ', col: 'skill_definitions', nameOf: k => k.name,
    fields: [{ key: 'name', label: 'ชื่อทักษะ', required: true, wide: true }, { key: 'category', label: 'หมวด', suggest: CATS }, { key: 'icon', label: 'ไอคอน' }],
    toSave: (r, old) => ({ ...r, icon: r.icon || '🔹', ...(old ? {} : { order: Math.max(0, ...skills.map(s => s.order || 0)) + 1 }) }),
  }
  async function setLevel(p, k, n) {
    const levels = { ...p.levels, [k.id]: n }
    try {
      if (p.docId) await updateDocData('staff_skills', p.docId, { skills: levels, ...(p.staffId ? { staffId: p.staffId } : {}) })
      else await createDoc('staff_skills', { staffId: p.staffId, name: p.name, role: p.role, skills: levels, companyId: myEffectiveCompanyId() })
      await load()
    } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
  }
  function pick(p, k) {
    const cur = Number(p.levels[k.id]) || 0
    const { el, close } = openModal({ title: `${escHtml(k.icon || '🔹')} ${escHtml(k.name)}`, size: 'sm', body: `<b style="font-size:0.9rem">${escHtml(p.name)}</b><div style="display:grid;gap:8px;margin-top:12px">${LEVELS.map(([l, t, c], i) => `<button type="button" class="btn ${i === cur ? 'btn-primary' : 'btn-secondary'} sk-n" data-n="${i}" style="justify-content:flex-start;gap:10px;text-align:left"><span style="width:26px;height:26px;border-radius:7px;background:${c};display:inline-grid;place-items:center;font-weight:800;flex:none">${l}</span>${t}</button>`).join('')}</div>` })
    el.querySelectorAll('.sk-n').forEach(b => b.addEventListener('click', () => { close(); if (+b.dataset.n !== cur) setLevel(p, k, +b.dataset.n) }))
  }

  function render() {
    const g = skillGrid({ staff, records, skills }), depts = [...new Set(g.people.map(p => p.dept).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th')), list = g.people.filter(p => !dept || p.dept === dept)
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">🧩 ตารางทักษะ</div><div class="page-subtitle">แตะช่องเพื่อให้ระดับ รายชื่อมาจากทะเบียนพนักงาน</div></div><div class="page-actions"><button class="btn btn-primary" id="sk-add">+ เพิ่มทักษะ</button></div></div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:14px">${kpi('👥 พนักงาน', g.people.filter(p => !p.old).length + ' คน', 'primary')}${kpi('🏆 สอนคนอื่นได้', g.cols.reduce((a, c) => a + c.teach, 0) + ' ช่อง', 'success')}${kpi('⚠️ พึ่งคนเดียว', g.risk.length + ' ทักษะ', g.risk.length ? 'danger' : 'success')}</div>
        ${g.risk.length ? `<div class="card" style="padding:12px 15px;margin-bottom:12px;--tone:var(--warning);font-size:0.86rem">⚠️ <b>ควรฝึกเพิ่ม</b> มีคนทำเองได้ไม่ถึง 2 คน: ${g.risk.map(c => `${escHtml(c.name)} (${c.solo})`).join(' · ')}</div>` : ''}
        ${depts.length > 1 ? `<select class="input" id="sk-dept" aria-label="แผนก" style="width:auto;max-width:100%;margin-bottom:12px"><option value="">ทุกแผนก</option>${depts.map(d => `<option ${d === dept ? 'selected' : ''}>${escHtml(d)}</option>`).join('')}</select>` : ''}
        ${g.cols.length && g.people.length ? `<div class="card" style="overflow-x:auto;padding:0"><table class="sk-t" style="border-collapse:separate;border-spacing:0;min-width:100%;font-size:0.84rem"><thead><tr><th style="position:sticky;left:0;z-index:2;background:var(--bg-2,var(--surface));padding:10px 14px;text-align:left;min-width:130px">พนักงาน</th>${g.cols.map(c => `<th style="padding:8px 6px;min-width:86px;text-align:center;vertical-align:bottom"><button type="button" class="sk-e" data-id="${escHtml(c.id)}" title="แก้ไขทักษะ" style="border:0;background:none;color:inherit;font:inherit;font-size:0.78rem;cursor:pointer;line-height:1.35"><span style="font-size:1.1rem">${escHtml(c.icon || '🔹')}</span><br>${escHtml(c.name)}</button></th>`).join('')}</tr></thead>
          <tbody>${list.map(p => `<tr><td style="position:sticky;left:0;z-index:1;background:var(--bg-2,var(--surface));padding:9px 14px;border-top:1px solid var(--border)"><b>${escHtml(p.name)}</b><div style="font-size:0.75rem;color:var(--${p.old ? 'warning' : 'text-muted'})">${p.old ? 'ไม่อยู่ในทะเบียนพนักงาน' : escHtml(p.role)}</div>${p.old ? `<button class="btn btn-xs btn-ghost sk-d" data-d="${escHtml(p.docId)}" style="color:var(--danger);padding:2px 0">ลบแถว</button>` : ''}</td>${g.cols.map(c => { const n = Number(p.levels[c.id]) || 0, [l, t, bg] = LEVELS[n] || LEVELS[0]; return `<td style="padding:6px;text-align:center;border-top:1px solid var(--border)"><button type="button" class="sk-c" data-p="${g.people.indexOf(p)}" data-k="${escHtml(c.id)}" aria-label="${escHtml(`${p.name} ${c.name}: ${t}`)}" style="width:40px;height:40px;border-radius:10px;border:1px solid var(--border);background:${bg};color:var(--text);font-weight:800;font-size:0.95rem;cursor:pointer">${l}</button></td>` }).join('')}</tr>`).join('')}</tbody></table></div>
        <div style="display:flex;flex-wrap:wrap;gap:8px 16px;margin-top:12px;font-size:0.78rem;color:var(--text-muted)">${LEVELS.slice(1).map(([l, t, c]) => `<span style="display:flex;align-items:center;gap:6px"><span style="width:22px;height:22px;border-radius:6px;background:${c};display:grid;place-items:center;font-weight:800;color:var(--text)">${l}</span>${t}</span>`).join('')}</div>`
          : `<div class="empty-state"><div class="empty-icon">🧩</div><div class="empty-title">${g.people.length ? 'ยังไม่มีทักษะที่จะให้ระดับ' : 'ยังไม่มีพนักงานในทะเบียน'}</div>${g.people.length ? '<div class="empty-desc">เริ่มจากงานที่ถ้าคนทำลาแล้วสะดุด เช่น เช็คระยะ ยื่นไฟแนนซ์ ส่งมอบรถ</div>' : '<a class="btn btn-primary" href="/hr/staff">เพิ่มพนักงาน</a>'}</div>`}
      </div>`
    container.querySelector('#sk-add').addEventListener('click', () => openRecord(FORM, null, { rows: skills, reload: load }))
    container.querySelector('#sk-dept')?.addEventListener('change', e => { dept = e.target.value; render() })
    container.querySelectorAll('.sk-e').forEach(b => b.addEventListener('click', () => openRecord(FORM, skills.find(k => k.id === b.dataset.id), { rows: skills, reload: load })))
    container.querySelectorAll('.sk-c').forEach(b => b.addEventListener('click', () => pick(g.people[+b.dataset.p], skills.find(k => k.id === b.dataset.k))))
    container.querySelectorAll('.sk-d').forEach(b => b.addEventListener('click', async () => { if (!await confirmDialog({ title: 'ลบแถว', message: 'ลบแถวนี้ออกจากตารางทักษะ?', confirmText: 'ลบ', danger: true })) return; try { await softDelete('staff_skills', b.dataset.d); await load() } catch { showToast('ลบไม่สำเร็จ', 'error') } }))
  }
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await load()
  const off = on('activeCompanyFilter', load)
  return () => off()
}
