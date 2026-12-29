/**
 * ป้าย QR ติดรถ — ลูกค้าสแกนแล้วฝากชื่อกับเบอร์ ระบบรู้ว่าสนใจรุ่นไหน
 * Route: /dms/qr-vehicle
 */
import { carOf, colorLabel } from '../../utils/carLabel.js'
import { formatCurrency } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listLive, updateDocData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { qrSvg } from '../../utils/qr.js'
import { showroomUrl } from '../../utils/publicLinks.js'
import { getOrgInfo } from '../../utils/print.js'
import { kpi } from '../../utils/kpiCard.js'
import { labelRows } from '../../utils/qrLabels.js'
import { renderKeepFocus } from '../../utils/keepFocus.js'

const ST = { new: ['ยังไม่พิมพ์', 'warning'], changed: ['ราคาเปลี่ยนแล้ว', 'danger'], done: ['พิมพ์แล้ว', 'success'] }
const facts = v => [colorLabel(v.color), v.year && `ปี ${v.year}`, v.plate].filter(Boolean).join(' · ')

function printLabels(list) {
  const w = window.open('', '_blank', 'width=800,height=900')
  if (!w) { showToast('เบราว์เซอร์กันหน้าต่างพิมพ์ไว้ กดอนุญาตแล้วลองใหม่', 'warning'); return false }
  const org = getOrgInfo()
  const label = v => `<div class="lb"><div class="qr">${qrSvg(showroomUrl(carOf(v)), { size: 170 })}</div>
    <div class="m">${escHtml(carOf(v, true))}</div><div class="s">${escHtml([colorLabel(v.color), v.price ? formatCurrency(v.price) : ''].filter(Boolean).join(' · '))}</div>
    <div class="t">สแกนรับข้อเสนอหรือนัดทดลองขับ</div><div class="v">${escHtml([String(v.vin || '').slice(-8), org.name].filter(Boolean).join(' · '))}</div></div>`
  w.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8"><title>ป้าย QR ติดรถ ${list.length} คัน</title><style>
    body{font-family:sans-serif;margin:16px}.g{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}
    .lb{border:1px dashed #999;border-radius:10px;padding:12px;text-align:center;break-inside:avoid}
    .qr{line-height:0;margin-bottom:6px}.m{font-size:18px;font-weight:700}.s{font-size:13px;color:#333;margin-top:2px}
    .t{font-size:12px;color:#555;margin-top:6px}.v{font-size:10px;color:#888;margin-top:4px}
  </style></head><body><div class="g">${list.map(label).join('')}</div><script>window.print()<\/script></body></html>`)
  w.document.close()
  return true
}

export default async function QrVehiclePage(container) {
  const myGen = container.__routerGen
  let rows = [], view = 'todo', q = '', shown = 40, failed = false
  async function load() {
    try { rows = labelRows(await listLive('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 3000)); failed = false } catch { failed = true }
    if (container.__routerGen === myGen) render()
  }
  async function print(list) {
    if (!list.length || !printLabels(list)) return
    const done = await Promise.allSettled(list.map(v => updateDocData('vehicles', v.id, { printed: true, labelPrice: Number(v.price) || 0 })))
    const bad = done.filter(d => d.status === 'rejected').length
    if (bad) showToast(`พิมพ์แล้ว แต่จำไว้ไม่ได้ ${bad} คัน`, 'warning')
    await load()
  }
  function big(v) {
    openModal({ title: `📱 ${escHtml(carOf(v, true))}`, size: 'sm', footer: '', body: `<div style="background:#fff;border-radius:14px;padding:14px;max-width:280px;margin:0 auto;line-height:0">${qrSvg(showroomUrl(carOf(v)), { size: '100%' })}</div>
      <div style="text-align:center;margin-top:12px;font-weight:700">${v.price ? formatCurrency(v.price) : ''}</div><div style="text-align:center;font-size:0.84rem;color:var(--text-muted);margin-top:4px">${escHtml(facts(v))}<br>ให้ลูกค้าสแกนจากจอนี้ได้เลย</div>` })
  }
  function render() {
    const n = k => rows.filter(v => v._st === k).length, todo = rows.filter(v => v._st !== 'done'), s = q.trim().toLowerCase()
    const list = (view === 'todo' ? todo : rows).filter(v => !s || [carOf(v, true), v.color, v.vin, v.plate].join(' ').toLowerCase().includes(s))
    renderKeepFocus(container, `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">📱 ป้าย QR ติดรถ</div><div class="page-subtitle">ลูกค้าสแกนแล้วฝากชื่อกับเบอร์ ระบบรู้ว่าสนใจรุ่นไหน</div></div>
          ${list.length ? `<div class="page-actions"><button class="btn btn-primary" id="qv-all">🖨 พิมพ์ ${list.length} คัน</button></div>` : ''}</div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:14px">${kpi('🚗 รถในสต็อก', rows.length, 'primary')}${kpi('🖨 ยังไม่พิมพ์', n('new'), 'warning')}${kpi('💰 ราคาเปลี่ยนแล้ว', n('changed'), n('changed') ? 'danger' : 'success')}${kpi('✅ พิมพ์แล้ว', n('done'), 'success')}</div>
        <div style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:12px"><input class="input" id="qv-q" type="search" placeholder="ค้นหารุ่น สี เลขถัง" value="${escHtml(q)}" style="flex:1 1 200px;min-width:0">
          ${[['todo', `ต้องพิมพ์ ${todo.length}`], ['all', `ทั้งหมด ${rows.length}`]].map(([k, l]) => `<button class="btn btn-sm ${view === k ? 'btn-primary' : 'btn-secondary'} qv-v" data-v="${k}" aria-pressed="${view === k}">${l}</button>`).join('')}</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:10px">${list.slice(0, shown).map(v => `<div class="card" style="padding:12px;display:flex;gap:12px">
          <button type="button" class="qv-b" data-id="${escHtml(v.id)}" aria-label="ขยาย QR ${escHtml(carOf(v))}" style="flex:none;width:92px;height:92px;background:#fff;border:0;border-radius:10px;padding:6px;line-height:0;cursor:pointer">${qrSvg(showroomUrl(carOf(v)), { size: '100%' })}</button>
          <div style="flex:1;min-width:0"><div style="font-weight:700;overflow-wrap:anywhere">${escHtml(carOf(v, true) || '-')}</div><div style="font-size:0.8rem;color:var(--text-muted);margin-top:2px;overflow-wrap:anywhere">${escHtml([facts(v), v.vin && String(v.vin).slice(-8)].filter(Boolean).join(' · '))}</div>
            <div style="font-weight:700;margin-top:4px">${v.price ? formatCurrency(v.price) : '<span style="font-weight:400;color:var(--text-muted)">ยังไม่ใส่ราคา</span>'}</div>
            <div style="display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin-top:8px"><span class="badge badge-${ST[v._st][1]}">${ST[v._st][0]}</span><button class="btn btn-xs btn-secondary qv-p" data-id="${escHtml(v.id)}">🖨 พิมพ์</button></div>
            ${v._st === 'changed' ? `<div style="font-size:0.78rem;color:var(--danger);margin-top:6px">บนป้าย ${formatCurrency(v.labelPrice)}</div>` : ''}</div></div>`).join('')}</div>
        ${list.length > shown ? `<button class="btn btn-secondary" id="qv-m" style="display:block;margin:14px auto 0">ดูอีก ${Math.min(40, list.length - shown)} คัน</button>` : ''}
        ${!list.length ? `<div class="card empty-state" style="padding:30px"><div class="empty-title">${failed ? 'โหลดไม่สำเร็จ ลองเปิดหน้าใหม่' : q ? 'ไม่เจอรถที่ค้นหา' : rows.length ? '🎉 พิมพ์ครบทุกคันแล้ว' : 'ยังไม่มีรถในสต็อก'}</div></div>` : ''}
      </div>`)
    const on = (s, fn) => container.querySelectorAll(s).forEach(b => b.addEventListener('click', () => fn(b.dataset.v || rows.find(v => v.id === b.dataset.id))))
    on('.qv-v', v => { view = v; shown = 40; render() }); on('#qv-m', () => { shown += 40; render() }); on('.qv-b', big); on('.qv-p', v => print([v])); on('#qv-all', () => print(list))
    container.querySelector('#qv-q').addEventListener('input', e => { q = e.target.value; shown = 40; render() })
  }
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await load()
}
