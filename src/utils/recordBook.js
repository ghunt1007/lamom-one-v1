// (v1.0.3289) หน้าทะเบียนแบบเดียวกันทุกหน้า: เพิ่ม แก้ ลบ ค้นหา ส่งออก (เดิมบางหน้าเพิ่มได้แต่แก้หรือลบไม่ได้ พิมพ์ผิดแล้วค้างตลอด)
import { openModal, confirmDialog } from './modal.js'
import { showToast } from '../core/store.js'
import { listLive, createDoc, updateDocData, softDelete } from '../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../core/companyScope.js'
import { escHtml } from './escape.js'
import { exportToExcel } from './importExport.js'
import { renderKeepFocus } from './keepFocus.js'
import { kpi } from './kpiCard.js'

/** ตรวจค่าที่กรอกตามรายการช่อง → { row, bad } (bad = ข้อความแรกที่ต้องแก้) */
export function readFields(fields, get) {
  const row = {}
  let bad = ''
  for (const f of fields) {
    const raw = String(get(f.key) ?? '').trim()
    row[f.key] = f.type === 'number' ? (raw === '' ? null : Number(raw)) : f.list ? raw.split(f.list === ',' ? /[,\n]/ : '\n').map(x => x.trim()).filter(Boolean) : raw
    if (bad) continue
    if (f.required && (raw === '' || (f.type === 'number' && !(row[f.key] > 0)))) bad = `ใส่${f.label}`
    else if (f.type === 'number' && raw !== '' && !(row[f.key] >= 0)) bad = `${f.label}ไม่ถูกต้อง`
  }
  return { row, bad }
}

/** cfg: { title, sub, icon, addText, col, sort, scoped, fields[], defaults, card(row) → { title, badge:[label,color], lines:[html] }, kpis(rows) → [[label, value, color]], groups: { key, all, labels }, excel(row), empty } */
export async function recordBook(container, cfg) {
  const myGen = container.__routerGen
  let rows = [], q = '', group = 'all'
  const load = async () => {
    rows = cfg.load ? await cfg.load().catch(() => []) : await listLive(cfg.col, cfg.scoped ? companyScopeFilters() : [], cfg.sort[0], cfg.sort[1], 1000).catch(() => []); if (container.__routerGen === myGen) render()
  }

  function render() {
    const g = cfg.groups, s = q.trim().toLowerCase(), order = Object.keys(g?.labels || {}), keys = g ? [...new Set(rows.map(r => r[g.key]).filter(Boolean))].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99)) : []
    const list = rows.filter(r => (group === 'all' || r[g.key] === group) && (!s || cfg.fields.map(f => r[f.key]).join(' ').toLowerCase().includes(s)))
    renderKeepFocus(container, `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">${cfg.icon} ${cfg.title}</div><div class="page-subtitle">${cfg.sub}</div></div>
          <div class="page-actions">${rows.length ? '<button class="btn btn-secondary" id="rb-xls">📥 ส่งออก</button>' : ''}<button class="btn btn-primary" id="rb-add">+ ${cfg.addText}</button></div>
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
    container.querySelector('#rb-add').addEventListener('click', () => form())
    container.querySelector('#rb-xls')?.addEventListener('click', () => exportToExcel(list.map(cfg.excel || (r => Object.fromEntries(cfg.fields.map(f => [f.label, f.options?.[r[f.key]] || (Array.isArray(r[f.key]) ? r[f.key].join(', ') : r[f.key]) || ''])))), cfg.col))
    container.querySelector('#rb-q')?.addEventListener('input', e => { q = e.target.value; render() })
    container.querySelectorAll('.rb-g').forEach(b => b.addEventListener('click', () => { group = b.dataset.g; render() }))
    container.querySelectorAll('[data-id]').forEach(b => b.addEventListener('click', () => form(rows.find(r => r.id === b.dataset.id))))
  }

  function input(f, v) {
    const id = `id="rb-${f.key}"`, val = escHtml(Array.isArray(v) ? v.join(f.list === ',' ? ', ' : '\n') : v ?? '')
    if (f.type === 'select') { const o = { ...f.options, ...(v && !f.options[v] ? { [v]: v } : {}) }; return `<select class="input" ${id}>${f.required ? '' : '<option value="">ไม่ระบุ</option>'}${Object.entries(o).map(([k, l]) => `<option value="${escHtml(k)}" ${String(v) === k ? 'selected' : ''}>${escHtml(l)}</option>`).join('')}</select>` }
    if (f.type === 'textarea') return `<textarea class="input" ${id} rows="3">${val}</textarea>`
    const sug = f.suggest ? [...new Set([...f.suggest, ...rows.map(r => r[f.key])].filter(Boolean))] : null
    return `<input class="input" ${id} type="${f.type || 'text'}" ${f.type === 'number' ? 'inputmode="decimal" min="0"' : ''} value="${val}" ${sug ? `list="rb-${f.key}-l" autocomplete="off"` : ''}>${sug ? `<datalist id="rb-${f.key}-l">${sug.map(x => `<option value="${escHtml(x)}"></option>`).join('')}</datalist>` : ''}`
  }
  function form(r = null) {
    const v = r ? cfg.formValue?.(r) || r : (cfg.defaults ? cfg.defaults() : {})
    const { el, close } = openModal({
      title: `${cfg.icon} ${r ? 'แก้ไข' : cfg.addText}`, size: 'md',
      body: `${r && cfg.detail ? cfg.detail(r) : ''}<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:12px">${cfg.fields.map(f => `<div class="input-group" style="margin:0${f.wide || f.type === 'textarea' ? ';grid-column:1/-1' : ''}"><label class="input-label" for="rb-${f.key}">${f.label}${f.required ? ' *' : ''}</label>${input(f, v[f.key])}</div>`).join('')}</div>${cfg.more ? cfg.more.html(v) : ''}`,
      footer: `${r ? '<button class="btn btn-ghost" id="rb-del" style="color:var(--danger);margin-right:auto">ลบ</button>' : ''}<button class="btn btn-secondary" id="rb-x">ยกเลิก</button><button class="btn btn-primary" id="rb-ok">💾 บันทึก</button>`,
    })
    cfg.more?.bind(el)
    el.querySelector('#rb-x').addEventListener('click', close)
    el.querySelector('#rb-del')?.addEventListener('click', async () => {
      if (!await confirmDialog({ title: 'ลบรายการ', message: `ลบ "${escHtml(cfg.card(r).title)}"?`, confirmText: 'ลบ', danger: true })) return
      try { await softDelete(r._col || cfg.col, r.id); showToast('ลบแล้ว', 'success'); close(); await load() } catch { showToast('ลบไม่สำเร็จ', 'error') }
    })
    el.querySelector('#rb-ok').addEventListener('click', async e => {
      const btn = e.currentTarget, { row, bad } = readFields(cfg.fields, k => el.querySelector('#rb-' + k).value), more = bad || cfg.check?.(row) || ''
      if (more) return showToast('❗ ' + more, 'error')
      btn.disabled = true
      try {
        if (cfg.more) Object.assign(row, await cfg.more.read(el, r, row))
        const data = cfg.toSave?.(row) || row
        r ? await updateDocData(r._col || cfg.col, r.id, data) : await createDoc(cfg.col, { ...(cfg.extra || {}), ...data, ...(cfg.scoped ? { companyId: myEffectiveCompanyId() } : {}) })
        showToast('✅ บันทึกแล้ว', 'success'); close(); await load()
      } catch { btn.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }
  await load()
}
