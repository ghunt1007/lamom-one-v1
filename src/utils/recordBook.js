// (v1.0.3289) หน้าทะเบียนแบบเดียวกันทุกหน้า: เพิ่ม แก้ ลบ ค้นหา ส่งออก (เดิมบางหน้าเพิ่มได้แต่แก้หรือลบไม่ได้ พิมพ์ผิดแล้วค้างตลอด)
import { openRecord } from './recordForm.js'
import { listLive } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { escHtml } from './escape.js'
import { exportToExcel } from './importExport.js'
import { renderKeepFocus } from './keepFocus.js'
import { kpi } from './kpiCard.js'

/** cfg = ของ recordForm บวก { title, sub, icon, addText, col, sort, scoped, fields[], defaults, card(row) → { title, badge:[label,color], lines:[html] }, kpis(rows) → [[label, value, color]], groups: { key, all, labels }, excel(row), empty, load() แทนการอ่าน col เอง, prepare(rows) เติมข้อมูลจากที่อื่นก่อนวาด, openNew() = true เปิดฟอร์มเพิ่มให้เลย (มาจากปุ่มหน้าอื่น), tap(row) = true ถ้าพาไปที่อื่นแทนการเปิดฟอร์ม } */
export async function recordBook(container, cfg) {
  const myGen = container.__routerGen
  let rows = [], q = '', group = 'all'
  const load = async () => {
    rows = cfg.load ? await cfg.load().catch(() => []) : await listLive(cfg.col, cfg.scoped ? companyScopeFilters() : [], cfg.sort[0], cfg.sort[1], 1000).catch(() => [])
    await cfg.prepare?.(rows)
    if (container.__routerGen === myGen) render()
  }

  function render() {
    const g = cfg.groups, s = q.trim().toLowerCase(), order = Object.keys(g?.labels || {}), keys = g ? [...new Set(rows.map(r => r[g.key]).filter(Boolean))].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99)) : []
    const list = rows.filter(r => (group === 'all' || r[g.key] === group) && (!s || cfg.fields.map(f => r[f.key]).join(' ').toLowerCase().includes(s)))
    renderKeepFocus(container, `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">${cfg.icon} ${cfg.title}</div><div class="page-subtitle">${cfg.sub}</div></div>
          <div class="page-actions">${rows.length ? '<button class="btn btn-secondary" id="rb-xls">📥 ส่งออก</button>' : ''}${cfg.readOnly ? '' : `<button class="btn btn-primary" id="rb-add">+ ${cfg.addText}</button>`}</div>
        </div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr));margin-bottom:14px">${cfg.kpis(rows).map(k => kpi(...k)).join('')}</div>
        ${rows.length > 5 || q ? `<input class="input" id="rb-q" type="search" placeholder="🔍 ค้นหา" value="${escHtml(q)}" style="max-width:360px;margin-bottom:10px">` : ''}
        ${keys.length > 1 ? `<div style="display:flex;gap:6px;margin-bottom:14px;overflow-x:auto">${['all', ...keys].map(k => `<button class="btn btn-sm ${group === k ? 'btn-primary' : 'btn-secondary'} rb-g" data-g="${escHtml(k)}" aria-pressed="${group === k}" style="flex:none">${escHtml(k === 'all' ? 'ทั้งหมด' : g.labels?.[k] || k)}</button>`).join('')}</div>` : ''}
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:10px">
          ${list.map(r => { const c = cfg.card(r); return `<button type="button" class="card" data-id="${escHtml(r.id)}" style="padding:14px;text-align:left;font:inherit;color:inherit;cursor:pointer;width:100%;display:flex;flex-direction:column;justify-content:flex-start;align-items:stretch">
            <span style="display:flex;gap:10px;align-items:flex-start"><b style="flex:1;min-width:0;overflow-wrap:anywhere">${escHtml(c.title)}</b>${c.badge ? `<span class="badge badge-${c.badge[1]}" style="flex:none">${escHtml(c.badge[0])}</span>` : ''}</span>
            ${c.lines.filter(Boolean).map(l => `<span style="display:block;font-size:0.82rem;color:var(--text-muted);margin-top:4px;overflow-wrap:anywhere">${l}</span>`).join('')}</button>` }).join('') || `<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">${cfg.icon}</div><div class="empty-title">${rows.length ? 'ไม่พบรายการที่ค้นหา' : cfg.empty}</div></div>`}
        </div>
      </div>`)
    container.querySelector('#rb-add')?.addEventListener('click', () => form())
    container.querySelector('#rb-xls')?.addEventListener('click', () => exportToExcel(list.map(cfg.excel || (r => Object.fromEntries(cfg.fields.map(f => [f.label, f.options?.[r[f.key]] || (Array.isArray(r[f.key]) ? r[f.key].join(', ') : r[f.key]) || ''])))), cfg.col))
    container.querySelector('#rb-q')?.addEventListener('input', e => { q = e.target.value; render() })
    container.querySelectorAll('.rb-g').forEach(b => b.addEventListener('click', () => { group = b.dataset.g; render() }))
    container.querySelectorAll('[data-id]').forEach(b => b.addEventListener('click', () => { const r = rows.find(x => x.id === b.dataset.id); if (!cfg.tap?.(r) && !cfg.readOnly) form(r) }))
  }

  const form = r => openRecord(cfg, r || null, { rows, reload: load })
  await load()
  if (cfg.openNew?.() && container.__routerGen === myGen) form()
}
