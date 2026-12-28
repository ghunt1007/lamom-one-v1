// (v1.0.3265) ช่องเลือกอะไหล่ในใบงานซ่อม — เลือกจากคลังหรือพิมพ์เอง · บันทึกแล้วหน้าเป็นคนตัดสต็อก
import { escHtml } from './escape.js'
import { formatCurrency } from './format.js'
import { jobParts } from './partsFlow.js'

export function mountJobParts(host, { stock = [], initial = [], before = initial, labor = () => 0, label = 'อะไหล่ที่ใช้', note = '(บันทึกแล้วตัดสต็อกให้เอง)', onChange = null } = {}) {
  let rows = jobParts({ parts: initial })
  const had = new Map(jobParts({ parts: before }).filter(r => r.partId).map(r => [r.partId, r.qty]))
  const left = r => { const p = stock.find(s => s.id === r.partId); return p ? (Number(p.qty) || 0) + (had.get(p.id) || 0) : null }
  const live = stock.filter(p => !p.deleted)
  host.innerHTML = `<label class="input-label" for="jp-add">${label} <span style="font-weight:400;color:var(--text-muted)">${note}</span></label>
    <div style="display:flex;gap:6px"><input class="input" id="jp-add" list="jp-list" placeholder="${live.length ? 'พิมพ์ชื่อหรือรหัสอะไหล่' : 'พิมพ์ชื่ออะไหล่'}" style="flex:1;min-width:0"><button type="button" class="btn btn-secondary" id="jp-btn">+ เพิ่ม</button></div>
    <datalist id="jp-list">${live.map(p => `<option value="${escHtml(p.name || '')}${p.sku ? ` [${escHtml(p.sku)}]` : ''}">เหลือ ${Number(p.qty) || 0} ${escHtml(p.unit || 'ชิ้น')}</option>`).join('')}</datalist>
    <div id="jp-rows"></div>`
  const box = host.querySelector('#jp-rows'), inp = host.querySelector('#jp-add')
  const total = () => rows.reduce((s, r) => s + r.price * r.qty, 0)
  const sumLine = () => { if (onChange) return onChange(); const s = box.querySelector('.jp-sum'); if (s) s.textContent = `อะไหล่ ${formatCurrency(total())} + ค่าแรง ${formatCurrency(labor())} = ${formatCurrency(total() + labor())}` }
  function draw() {
    box.innerHTML = rows.map((r, i) => {
      const have = left(r), over = have != null && r.qty > have
      return `<div class="jp-row" data-i="${i}"><div class="jp-name"><b>${escHtml(r.name)}</b><small style="color:var(--${over ? 'danger' : 'text-muted'})">${have == null ? 'ไม่ได้ผูกกับคลัง' : over ? `มีในคลังแค่ ${have}` : `ในคลัง ${have}`}</small></div>
        <label class="jp-f">จำนวน<input class="input jp-qty" type="number" min="1" step="any" inputmode="decimal" value="${r.qty}"></label>
        <label class="jp-f">ราคา/หน่วย<input class="input jp-price" type="number" min="0" inputmode="decimal" value="${r.price || ''}" placeholder="0"></label>
        <button type="button" class="btn btn-ghost btn-sm jp-del" aria-label="เอาออก">✕</button></div>`
    }).join('') + (rows.length && !onChange ? '<div class="jp-sum"></div>' : '')
    sumLine()
  }
  const add = () => {
    const t = inp.value.trim()
    if (!t) return
    const sku = t.match(/\[([^\]]+)\]$/)?.[1], bare = t.replace(/\s*\[[^\]]+\]$/, '').toLowerCase()
    const hit = sku ? live.filter(p => p.sku === sku) : live.filter(p => String(p.name || '').toLowerCase() === bare || String(p.sku || '').toLowerCase() === bare)
    const p = hit.length === 1 ? hit[0] : null, dup = p && rows.find(r => r.partId === p.id)
    if (dup) dup.qty += 1
    else rows.push(p ? { partId: p.id, name: p.name, qty: 1, price: Number(p.unitPrice) || 0, cost: Number(p.unitCost) || 0, unit: p.unit || '' } : { partId: '', name: t, qty: 1, price: 0, cost: 0, unit: '' })
    inp.value = ''; draw()
  }
  host.querySelector('#jp-btn').addEventListener('click', add)
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add() } })
  box.addEventListener('input', e => {
    const r = rows[e.target.closest('.jp-row')?.dataset.i]
    if (!r) return
    if (e.target.matches('.jp-qty')) r.qty = Math.max(0, Number(e.target.value) || 0)
    if (e.target.matches('.jp-price')) r.price = Math.max(0, Number(e.target.value) || 0)
    sumLine()
  })
  box.addEventListener('change', e => { if (e.target.matches('.jp-qty')) draw() })
  box.addEventListener('click', e => { const b = e.target.closest('.jp-del'); if (b) { rows.splice(b.closest('.jp-row').dataset.i, 1); draw() } })
  draw()
  return { value: () => rows.filter(r => r.qty > 0).map(r => ({ ...r })), refresh: sumLine }
}
