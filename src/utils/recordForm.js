// (v1.0.3291) หน้าต่างเพิ่ม/แก้/ลบรายการแบบเดียวกันทุกหน้า (recordBook ใช้ทั้งหน้า · หน้าอื่นเรียก openRecord ให้ปุ่มแก้ไข)
import { openModal, confirmDialog } from './modal.js'
import { showToast } from '../core/store.js'
import { createDoc, updateDocData, softDelete } from '../core/db.js'
import { myEffectiveCompanyId } from '../core/companyScope.js'
import { escHtml } from './escape.js'
import { onlyChanged } from './freshEdit.js'
import { deletedToast } from './undoDelete.js'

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

function input(f, v, rows) {
  const id = `id="rb-${f.key}"`, val = escHtml(Array.isArray(v) ? v.join(f.list === ',' ? ', ' : '\n') : v ?? '')
  if (f.type === 'select') { const o = { ...f.options, ...(v && !f.options[v] ? { [v]: v } : {}) }; return `<select class="input" ${id}>${f.required ? '' : '<option value="">ไม่ระบุ</option>'}${Object.entries(o).map(([k, l]) => `<option value="${escHtml(k)}" ${String(v) === k ? 'selected' : ''}>${escHtml(l)}</option>`).join('')}</select>` }
  if (f.type === 'textarea') return `<textarea class="input" ${id} rows="3">${val}</textarea>`
  const sug = f.suggest ? [...new Set([...f.suggest, ...rows.map(r => r[f.key])].filter(Boolean))] : null
  return `<input class="input" ${id} type="${f.type || 'text'}" ${f.type === 'number' ? 'inputmode="decimal" min="0" step="any"' : ''} value="${val}" ${sug ? `list="rb-${f.key}-l" autocomplete="off"` : ''}>${sug ? `<datalist id="rb-${f.key}-l">${sug.map(x => `<option value="${escHtml(x)}"></option>`).join('')}</datalist>` : ''}`
}

/** cfg: { icon, addText, editText, col, fields, defaults(), formValue(r), check(row, r), ask(row, r) → Promise<ให้บันทึกต่อไหม>, toSave(row, r), extra, scoped, detail(r), more: { html, bind, read }, actions(r) → [{ label, run }],
 *  step: true = หน้าต่างย่อยที่ไม่มีปุ่มลบ, after(r, data) หลังบันทึก, nameOf(r) หรือ card(r).title, keep(r) → เหตุผลที่ลบไม่ได้ ('' = ลบได้), afterDelete(r) } · r = null คือเพิ่มใหม่ */
export function openRecord(cfg, r = null, { rows = [], reload } = {}) {
  const v = r ? cfg.formValue?.(r) || r : cfg.defaults?.() || {}, locked = r ? cfg.keep?.(r) || '' : '', acts = r ? cfg.actions?.(r, reload) || [] : []
  const { el, close } = openModal({
    title: `${cfg.icon || '✏️'} ${r ? cfg.editText || 'แก้ไข' : cfg.addText}`, size: 'md',
    body: `${r && cfg.detail ? cfg.detail(r) : ''}${acts.length ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">${acts.map((a, i) => `<button type="button" class="btn btn-sm btn-secondary" data-act="${i}">${a.label}</button>`).join('')}</div>` : ''}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:12px">${cfg.fields.map(f => `<div class="input-group${f.cls ? ' ' + f.cls : ''}" style="margin:0${f.wide || f.type === 'textarea' ? ';grid-column:1/-1' : ''}"><label class="input-label" for="rb-${f.key}">${f.label}${f.required ? ' *' : ''}</label>${input(f, v[f.key], rows)}</div>`).join('')}</div>${cfg.more ? cfg.more.html(v, r) : ''}${locked ? `<div style="font-size:0.8rem;color:var(--text-muted);margin-top:12px">${escHtml(locked)}</div>` : ''}`,
    footer: `${r && !locked && !cfg.step ? '<button class="btn btn-ghost" id="rb-del" style="color:var(--danger);margin-right:auto">ลบ</button>' : ''}<button class="btn btn-secondary" id="rb-x">ยกเลิก</button><button class="btn btn-primary" id="rb-ok">💾 บันทึก</button>`,
  })
  const name = () => cfg.nameOf ? cfg.nameOf(r) : cfg.card(r).title, col = r?._col || cfg.col
  cfg.more?.bind?.(el, r)
  const opened = r && { ...r } // (v1.0.3342) ค่าตอนเปิด ใช้เขียนเฉพาะช่องที่ต่างจากที่บันทึกไว้
  el.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => { close(); acts[b.dataset.act].run() }))
  el.querySelector('#rb-x').addEventListener('click', close)
  el.querySelector('#rb-del')?.addEventListener('click', async () => {
    if (!await confirmDialog({ title: 'ลบรายการ', message: `ลบ "${escHtml(name())}"?`, confirmText: 'ลบ', danger: true })) return
    try { await softDelete(col, r.id); await cfg.afterDelete?.(r); cfg.afterDelete ? showToast('ลบแล้ว', 'success') : deletedToast(col, r.id, reload); close(); await reload?.() } catch { showToast('ลบไม่สำเร็จ', 'error') }
  })
  el.querySelector('#rb-ok').addEventListener('click', async e => {
    const btn = e.currentTarget, { row, bad } = readFields(cfg.fields, k => el.querySelector('#rb-' + k).value), more = bad || cfg.check?.(row, r) || ''
    if (more) return showToast('❗ ' + more, 'error')
    btn.disabled = true
    if (cfg.ask && !await cfg.ask(row, r)) { btn.disabled = false; return }
    try {
      if (cfg.more?.read) Object.assign(row, await cfg.more.read(el, r, row))
      const data = cfg.toSave?.(row, r) || row
      const patch = r && onlyChanged(data, opened)
      r ? Object.keys(patch).length && await updateDocData(col, r.id, patch) : await createDoc(cfg.col, { ...(cfg.extra || {}), ...data, ...(cfg.scoped ? { companyId: myEffectiveCompanyId() } : {}) })
      await cfg.after?.(r, data)
      showToast('✅ บันทึกแล้ว', 'success'); close(); await reload?.()
    } catch { btn.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
  })
}
/** ปุ่มกดครั้งเดียวในรายการ (เปลี่ยนสถานะ ฯลฯ) */
export const setTo = (col, r, label, patch, reload, msg = '✅ บันทึกแล้ว') => ({ label, run: async () => { try { await updateDocData(col, r.id, typeof patch === 'function' ? patch() : patch); showToast(msg, 'success'); await reload?.() } catch { showToast('บันทึกไม่สำเร็จ', 'error') } } })
/** ปุ่มแก้ไขบนการ์ดของหน้าที่วาดเอง: ใส่ editBtn(id) ในการ์ด แล้วเรียก bindEdit หลังวาด */
export const editBtn = id => `<button class="btn btn-xs btn-secondary rec-edit" data-rec="${escHtml(id)}" aria-label="แก้ไข">✏️ แก้ไข</button>`
export const bindEdit = (root, cfg, rows, reload) => root.querySelectorAll('.rec-edit').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); const r = rows.find(x => x.id === b.dataset.rec); if (r) openRecord(cfg, r, { rows, reload }) }))
/** ปุ่มลบบนการ์ดของหน้าที่มีฟอร์มแก้ของตัวเอง · cfg: { col, nameOf, keep, afterDelete } */
export const delBtn = id => `<button class="btn btn-xs btn-ghost rec-del" data-rec="${escHtml(id)}" style="color:var(--danger)">ลบ</button>`
export const bindDel = (root, cfg, rows, reload) => root.querySelectorAll('.rec-del').forEach(b => b.addEventListener('click', async e => {
  e.stopPropagation()
  const r = rows.find(x => x.id === b.dataset.rec), locked = r && cfg.keep?.(r)
  if (!r) return
  if (locked) return showToast(locked, 'warning')
  if (!await confirmDialog({ title: 'ลบรายการ', message: `ลบ "${escHtml(cfg.nameOf(r))}"?`, confirmText: 'ลบ', danger: true })) return
  try { await softDelete(r._col || cfg.col, r.id); await cfg.afterDelete?.(r); cfg.afterDelete ? showToast('ลบแล้ว', 'success') : deletedToast(r._col || cfg.col, r.id, reload); await reload?.() } catch { showToast('ลบไม่สำเร็จ', 'error') }
}))
