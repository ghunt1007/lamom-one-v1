/**
 * ตรวจนับรถ — เดินนับรถจริงเทียบกับระบบ แตะที่จอดที่พบ แล้วปิดรอบเก็บผลให้บัญชี
 * Route: /dms/stock-audit
 */
import { formatDate, todayBangkok } from '../../utils/format.js'
import { showToast, getState, on } from '../../core/store.js'
import { listLive, updateDocData, createDoc } from '../../core/db.js'
import { exportToExcel } from '../../utils/importExport.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { confirmDialog, promptDialog } from '../../utils/modal.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { LOST, countRows, countSum, countResult, clearPatch } from '../../utils/stockCount.js'

const PLACES = ['โชว์รูม', 'ลานหลัง A', 'ลานหลัง B', 'ศูนย์บริการ']
const resultText = a => [`พบ ${a.found}/${a.total} คัน`, a.missing?.length && `หาไม่เจอ ${a.missing.length}`, a.skipped && `ไม่ได้นับ ${a.skipped}`, a.moved && `ย้ายที่จอด ${a.moved}`, a.extra?.length && `ไม่มีในระบบ ${a.extra.length}`, a.place ? `เฉพาะ${a.place}` : a.partial && !a.skipped && 'นับบางส่วน'].filter(Boolean).join(' · ')

export default async function StockAuditPage(container) {
  const myGen = container.__routerGen
  let cars = [], audits = [], counting = false, q = '', failed = false
  async function load() {
    try { [cars, audits] = await Promise.all([listLive('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 5000), listLive('stock_audits', companyScopeFilters(), 'createdAt', 'desc', 60).catch(() => [])]); failed = false } catch { failed = true }
    audits = audits.filter(a => a.date).sort((a, b) => String(b.date).localeCompare(String(a.date)))
    if (container.__routerGen === myGen) render()
  }
  // บันทึกทีละคันโดยไม่โหลดทั้งสต็อกใหม่ เดินนับด้วยมือถือจึงไม่ต้องรอ
  async function mark(id, loc) {
    const v = cars.find(x => x.id === id), old = { auditChecked: v.auditChecked || false, auditFoundLoc: v.auditFoundLoc || null }, now = loc ? { auditChecked: true, auditFoundLoc: loc } : { auditChecked: false, auditFoundLoc: null }
    Object.assign(v, now); render()
    try { await updateDocData('vehicles', id, now) } catch { Object.assign(v, old); render(); showToast('บันทึกไม่สำเร็จ ลองแตะใหม่', 'error') }
  }
  async function reset(rows) {
    const busy = rows.filter(r => r.checked)
    if (!await confirmDialog({ title: 'เริ่มนับใหม่', message: `ล้างผลที่นับค้างไว้ ${busy.length} คัน`, confirmText: 'เริ่มใหม่', danger: true })) return
    try { await Promise.all(busy.map(r => updateDocData('vehicles', r.id, { auditChecked: false, auditFoundLoc: null }))) } catch { showToast('ล้างไม่ครบ ลองอีกครั้ง', 'error') }
    counting = true; await load()
  }
  async function finish(rows, btn) {
    const s = countSum(rows)
    if (!await confirmDialog({ title: 'ปิดรอบตรวจนับ', message: `พบ ${s.checked - s.lost} จาก ${s.total} คัน${s.lost ? ` หาไม่เจอ ${s.lost} คัน` : ''}${s.left ? ` <b>ยังไม่ได้นับ ${s.left} คัน</b>` : ''}${s.moved ? ` และจะแก้ที่จอดในระบบ ${s.moved} คัน` : ''}`, confirmText: 'ปิดรอบ' })) return
    btn.disabled = true
    // เก็บผลให้ได้ก่อน แล้วค่อยล้างที่ติ๊กไว้
    try { await createDoc('stock_audits', { ...countResult(rows, { date: todayBangkok(), by: getState('user')?.displayName || getState('user')?.email || '' }), companyId: myEffectiveCompanyId() }) } catch { btn.disabled = false; return showToast('เก็บผลไม่สำเร็จ ที่นับไว้ยังอยู่ครบ', 'error') }
    const bad = (await Promise.allSettled(rows.filter(r => r.checked).map(r => updateDocData('vehicles', r.id, clearPatch(r))))).filter(x => x.status === 'rejected').length
    showToast(bad ? `ปิดรอบแล้ว แต่อัปเดตรถไม่สำเร็จ ${bad} คัน` : '✅ ปิดรอบแล้ว', bad ? 'warning' : 'success')
    counting = false; await load()
  }
  const xls = a => exportToExcel((a.rows || []).map(r => ({ 'รุ่น': r.model, 'เลขตัวถัง': r.vin, 'ที่จอดในระบบ': r.systemLoc, 'ผลที่นับ': r.foundLoc === LOST ? 'หาไม่เจอ' : r.foundLoc || 'ไม่ได้นับ' })), `StockAudit_${a.date}`)

  function render() {
    if (failed) { container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⚠️</div><div class="empty-title">โหลดข้อมูลไม่สำเร็จ ลองเปิดหน้านี้ใหม่</div></div></div>'; return }
    const rows = countRows(cars), s = countSum(rows), pct = s.total ? Math.round(s.checked / s.total * 100) : 0, today = todayBangkok(), key = q.replace(/[\s-]/g, '').toUpperCase()
    const places = [...new Set([...PLACES, ...rows.map(r => r.systemLoc).filter(Boolean), ...rows.filter(r => r.checked && !r.lost).map(r => r.foundLoc).filter(Boolean)])]
    const list = key ? rows.filter(r => `${r.vin}${r.model}${r.systemLoc}`.replace(/[\s-]/g, '').toUpperCase().includes(key)) : rows
    const yearEnd = today.slice(5, 7) === '12' && !audits.some(a => String(a.date).startsWith(today.slice(0, 7)))
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">📋 ตรวจนับรถ</div><div class="page-subtitle">เดินนับรถจริงเทียบกับระบบ แตะที่จอดที่พบทีละคัน</div></div>
          <div class="page-actions">${counting ? '<button class="btn btn-secondary" id="sc-pause">พักไว้ก่อน</button><button class="btn btn-primary" id="sc-end">✅ ปิดรอบ</button>' : s.checked ? `<button class="btn btn-secondary" id="sc-new">เริ่มใหม่</button><button class="btn btn-primary" id="sc-go">▶️ นับต่อ (${s.checked}/${s.total})</button>` : '<button class="btn btn-primary" id="sc-go">▶️ เริ่มนับ</button>'}</div></div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:14px">${kpi('🚗 รถที่ควรอยู่ร้าน', s.total + ' คัน', 'primary')}${kpi('✅ นับแล้ว', s.checked + ' คัน', s.checked ? 'success' : 'text-muted')}${kpi('📍 จอดคนละที่', s.moved + ' คัน', s.moved ? 'warning' : 'success')}${kpi('🚨 หาไม่เจอ', s.lost + ' คัน', s.lost ? 'danger' : 'success')}</div>
        ${counting ? `<div style="height:9px;border-radius:5px;background:var(--surface-2);overflow:hidden;margin-bottom:12px" role="progressbar" aria-valuenow="${pct}"><div style="height:100%;width:${pct}%;background:var(--success)"></div></div>
          <input class="input" id="sc-q" inputmode="search" placeholder="🔍 เลขตัวถังท้าย ๆ รุ่น หรือที่จอด" aria-label="ค้นหารถ" value="${escHtml(q)}" style="margin-bottom:12px">
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(340px,100%),1fr));gap:10px">${list.slice(0, 300).map(r => `<div class="card" style="padding:12px 14px;--tone:var(--${!r.checked ? 'border' : r.lost ? 'danger' : r.moved ? 'warning' : 'success'})">
            <div style="display:flex;justify-content:space-between;gap:10px"><div style="min-width:0"><b style="overflow-wrap:anywhere">${escHtml(r.model || 'ไม่ระบุรุ่น')}</b><div style="font-size:0.8rem;color:var(--text-muted);overflow-wrap:anywhere">${r.vin ? `…<b style="color:var(--text)">${escHtml(r.vin.slice(-6))}</b>` : 'ไม่มีเลขตัวถัง'} · ระบบ: ${escHtml(r.systemLoc || 'ยังไม่ใส่ที่จอด')}</div></div>${r.checked ? `<button class="btn btn-sm btn-ghost sc-m" data-id="${escHtml(r.id)}" data-l="" aria-label="นับคันนี้ใหม่" style="flex:none">↺</button>` : ''}</div>
            ${r.checked ? `<div style="font-size:0.84rem;margin-top:4px;color:var(--${r.lost ? 'danger' : r.moved ? 'warning' : 'success'})">${r.lost ? '🚨 หาไม่เจอ' : r.place ? `📍 พบที่ ${escHtml(r.foundLoc)}` : '✅ พบตามที่ระบบบอก'}</div>`
              : `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:9px">${[r.systemLoc, ...places.filter(p => p !== r.systemLoc)].filter(Boolean).map((p, i) => `<button class="btn btn-sm ${i === 0 && p === r.systemLoc ? 'btn-primary' : 'btn-secondary'} sc-m" data-id="${escHtml(r.id)}" data-l="${escHtml(p)}">${escHtml(p)}</button>`).join('')}<button class="btn btn-sm btn-secondary sc-o" data-id="${escHtml(r.id)}">ที่อื่น…</button><button class="btn btn-sm btn-ghost sc-m" data-id="${escHtml(r.id)}" data-l="${LOST}" style="color:var(--danger)">หาไม่เจอ</button></div>`}</div>`).join('') || '<div class="empty-state" style="grid-column:1/-1"><div class="empty-title">ไม่พบรถที่ค้นหา</div></div>'}</div>`
          : `${yearEnd ? `<div class="card" style="padding:12px 15px;margin-bottom:12px;--tone:var(--warning);font-size:0.86rem">🗓 ใกล้สิ้นปี นับรถก่อน 31/12 แล้วส่งออกผลให้บัญชีใช้ปิดงบปี ${+today.slice(0, 4) + 543}</div>` : ''}
          <div class="card" style="padding:14px 16px"><b>🗂 รอบที่ผ่านมา</b>${audits.slice(0, 24).map(a => `<div style="display:flex;justify-content:space-between;gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid var(--border);font-size:0.86rem"><span style="min-width:0;overflow-wrap:anywhere"><b>${formatDate(a.date)}</b>${a.by ? ` · ${escHtml(a.by)}` : ''}<br><span style="font-size:0.8rem;color:var(--text-muted)">${escHtml(resultText(a))}</span></span><button class="btn btn-sm btn-secondary sc-x" data-id="${escHtml(a.id)}" style="flex:none">📥 ส่งออก</button></div>`).join('') || '<div style="font-size:0.86rem;color:var(--text-muted);padding-top:8px">ยังไม่เคยปิดรอบตรวจนับ</div>'}</div>`}
      </div>`
    const $ = id => container.querySelector('#' + id)
    $('sc-go')?.addEventListener('click', () => { counting = true; render() }); $('sc-pause')?.addEventListener('click', () => { counting = false; render() })
    $('sc-new')?.addEventListener('click', () => reset(rows)); $('sc-end')?.addEventListener('click', e => s.checked ? finish(rows, e.currentTarget) : showToast('ยังไม่ได้นับสักคัน', 'warning'))
    $('sc-q')?.addEventListener('input', e => { q = e.target.value; const at = e.target.selectionStart; render(); const i = $('sc-q'); i?.focus(); i?.setSelectionRange(at, at) })
    container.querySelectorAll('.sc-m').forEach(b => b.addEventListener('click', () => mark(b.dataset.id, b.dataset.l)))
    container.querySelectorAll('.sc-o').forEach(b => b.addEventListener('click', async () => { const p = await promptDialog({ title: 'พบรถที่ไหน', label: 'ที่จอด' }); if (p?.trim()) mark(b.dataset.id, p.trim()) }))
    container.querySelectorAll('.sc-x').forEach(b => b.addEventListener('click', () => xls(audits.find(a => a.id === b.dataset.id))))
  }
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await load()
  const off = on('activeCompanyFilter', load)
  return () => off()
}
