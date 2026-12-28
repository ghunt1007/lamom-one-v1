/**
 * ตรวจรถก่อนส่งมอบ (PDI) — เลือกรถในสต็อก ตรวจทีละข้อ แล้วกดผ่านเมื่อครบ
 * Route: /dms/pdi
 */
import { listLive, readDoc, createDoc, updateDocData, softDelete } from '../../core/db.js'
import { showToast, on, getState } from '../../core/store.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { formatDate, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { navigate } from '../../core/router.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { carOf } from '../../utils/carLabel.js'
import { PDI_STATUS, PDI_CHECKS, PDI_ITEMS, readItems, pdiSummary, afterPass } from '../../utils/pdiCheck.js'

const SOLD = ['sold', 'ขายแล้ว', 'delivered', 'ส่งมอบแล้ว'], ANS = [['pass', '✓', 'ผ่าน', 'success'], ['fail', '✕', 'ไม่ผ่าน', 'danger'], ['na', '–', 'ไม่มีในรุ่นนี้', 'text-muted']]

export default async function PdiPage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  let rows = [], cars = [], view = 'open'
  async function load() {
    try { [rows, cars] = await Promise.all([listLive('pdi', companyScopeFilters(), 'startDate', 'desc', 3000), listLive('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 5000).catch(() => [])]) } catch { showToast('โหลดข้อมูลไม่สำเร็จ', 'error') }
    if (container.__routerGen === myGen) render()
  }
  const save = async (p, data, msg) => { try { await updateDocData('pdi', p.id, data); showToast(msg, 'success'); await load(); return true } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false } }

  function openCheck(p) {
    const items = readItems(p), locked = p.status === 'passed'
    let defects = [...(p.defects || [])].map(d => typeof d === 'string' ? d : d?.text || d?.part || '').filter(Boolean)
    const { el, close } = openModal({
      title: `🔧 ${escHtml([carOf(p), p.color].filter(Boolean).join(' '))}`, size: 'lg',
      body: `<div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:10px;overflow-wrap:anywhere">${escHtml(p.vin || 'ยังไม่มีเลขตัวถัง')}</div>
        <div style="position:sticky;top:0;z-index:2;background:var(--bg-2,var(--surface));padding:6px 0 10px"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center;font-size:0.84rem"><b id="pd-n"></b>${locked ? '' : '<button type="button" class="btn btn-xs btn-secondary" id="pd-all">✓ ข้อที่เหลือผ่านหมด</button>'}</div><div style="height:7px;border-radius:4px;background:var(--surface-2);margin-top:6px;overflow:hidden"><div id="pd-bar" style="height:100%;background:var(--success);transition:width .2s"></div></div></div>
        ${PDI_CHECKS.map(([g, list], gi) => `<div style="margin-bottom:14px"><b style="font-size:0.88rem;color:var(--primary)">${g}</b>${list.map((t, i) => `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid var(--border)"><span style="min-width:0;font-size:0.86rem">${escHtml(t)}</span><span role="radiogroup" aria-label="${escHtml(t)}" style="display:flex;gap:5px;flex:none">${ANS.map(([k, s, l]) => `<button type="button" role="radio" class="pd-a" data-k="${gi}-${i}" data-v="${k}" title="${l}" aria-label="${l}" ${locked ? 'disabled' : ''} style="width:36px;height:36px;border-radius:9px;border:1px solid var(--border);font-weight:800;font-size:1rem;cursor:pointer">${s}</button>`).join('')}</span></div>`).join('')}</div>`).join('')}
        <div class="input-group"><label class="input-label" for="pd-tech">ช่างตรวจ</label><input class="input" id="pd-tech" value="${escHtml(p.techName || '')}" ${locked ? 'disabled' : ''}></div>
        <div class="input-group"><label class="input-label" for="pd-def">ตำหนิที่พบ (บรรทัดละเรื่อง)</label><textarea class="input" id="pd-def" rows="2" ${locked ? 'disabled' : ''}>${escHtml(defects.join('\n'))}</textarea></div>
        <div class="input-group"><label class="input-label" for="pd-note">หมายเหตุ</label><textarea class="input" id="pd-note" rows="2" ${locked ? 'disabled' : ''}>${escHtml(p.notes || '')}</textarea></div>`,
      footer: locked ? '<button class="btn btn-secondary" id="pd-re">ตรวจซ้ำ</button><button class="btn btn-primary" id="pd-x">ปิด</button>'
        : '<button class="btn btn-ghost" id="pd-del" style="color:var(--danger);margin-right:auto">ลบ</button><button class="btn btn-secondary" id="pd-save">💾 เก็บไว้ก่อน</button><button class="btn btn-primary" id="pd-pass">✅ ผ่านแล้ว</button>',
    })
    const $ = id => el.querySelector('#' + id)
    const paint = () => {
      const s = pdiSummary(items)
      $('pd-n').textContent = `ตรวจแล้ว ${s.done}/${s.total}${s.bad.length ? ` · ไม่ผ่าน ${s.bad.length}` : ''}`; $('pd-bar').style.width = `${s.done / s.total * 100}%`; $('pd-bar').style.background = `var(--${s.bad.length ? 'danger' : 'success'})`
      el.querySelectorAll('.pd-a').forEach(b => { const on = items[b.dataset.k] === b.dataset.v, c = ANS.find(a => a[0] === b.dataset.v)[3]; b.setAttribute('aria-checked', on); b.style.background = on ? `var(--${c})` : 'var(--surface-2)'; b.style.color = on ? '#fff' : 'var(--text-muted)' })
    }
    paint()
    el.querySelectorAll('.pd-a').forEach(b => b.addEventListener('click', () => { if (items[b.dataset.k] === b.dataset.v) delete items[b.dataset.k]; else items[b.dataset.k] = b.dataset.v; paint() }))
    $('pd-all')?.addEventListener('click', () => { PDI_ITEMS.forEach(i => { items[i.key] ||= 'pass' }); paint() })
    const read = () => { defects = $('pd-def').value.split('\n').map(x => x.trim()).filter(Boolean); return { items, defects, techName: $('pd-tech').value.trim(), notes: $('pd-note').value.trim() } }
    $('pd-x')?.addEventListener('click', close)
    $('pd-re')?.addEventListener('click', async () => { if (await save(p, { status: 'inprogress', endDate: '' }, 'เปิดให้ตรวจซ้ำแล้ว')) { close(); openCheck(rows.find(x => x.id === p.id) || p) } })
    $('pd-del')?.addEventListener('click', async () => { if (await confirmDialog({ title: 'ลบใบตรวจ', message: `ลบใบตรวจของ ${escHtml(carOf(p))}?`, confirmText: 'ลบ', danger: true })) { try { await softDelete('pdi', p.id); close(); showToast('ลบแล้ว', 'success'); await load() } catch { showToast('ลบไม่สำเร็จ', 'error') } } })
    $('pd-save')?.addEventListener('click', async e => { const b = e.currentTarget, s = pdiSummary(items); b.disabled = true; if (await save(p, { ...read(), status: s.bad.length ? 'failed' : p.status === 'failed' ? 'rectified' : s.done ? 'inprogress' : 'pending' }, s.bad.length ? `บันทึกแล้ว มี ${s.bad.length} ข้อที่ไม่ผ่าน` : 'บันทึกแล้ว')) close(); else b.disabled = false })
    $('pd-pass')?.addEventListener('click', async e => {
      const b = e.currentTarget, s = pdiSummary(items), data = read()
      if (s.bad.length) return showToast(`❗ ยังมีข้อที่ไม่ผ่าน: ${s.bad.map(i => i.label).join(', ')}`, 'error')
      if (s.left.length) return showToast(`❗ ยังไม่ได้ตรวจอีก ${s.left.length} ข้อ`, 'error')
      if (!data.techName) return showToast('❗ ใส่ชื่อช่างตรวจ', 'error')
      b.disabled = true
      if (!await save(p, { ...data, status: 'passed', endDate: todayBangkok(), passedBy: getState('user')?.displayName || '' }, '✅ ผ่านแล้ว พร้อมส่งมอบ')) { b.disabled = false; return }
      close()
      const vid = p.vehicleId || (p.vin && cars.find(v => v.vin === p.vin)?.id)
      if (vid) try { const st = afterPass(await readDoc('vehicles', vid)); if (st) await updateDocData('vehicles', vid, { status: st }) } catch { showToast('เปลี่ยนสถานะรถในสต็อกไม่สำเร็จ เปลี่ยนเองที่หน้าสต็อก', 'warning') }
    })
  }

  function openNew() {
    const busy = new Set(rows.filter(p => p.status !== 'passed').map(p => p.vehicleId)), passed = new Set(rows.filter(p => p.status === 'passed').map(p => p.vehicleId))
    const list = cars.filter(v => !SOLD.includes(v.status) && !busy.has(v.id) && carOf(v)).sort((a, b) => passed.has(a.id) - passed.has(b.id))
    if (!list.length) { showToast('ไม่มีรถในสต็อกที่รอเปิดใบตรวจ', 'info'); return }
    openModal({
      title: '+ เปิดใบตรวจ', size: 'sm', confirmText: 'เริ่มตรวจ',
      body: `<div class="input-group"><label class="input-label" for="np-car">รถในสต็อก *</label><select class="input" id="np-car"><option value="">เลือกรถ (${list.length})</option>${list.map(v => `<option value="${escHtml(v.id)}">${escHtml([carOf(v, true), v.color, v.vin && '…' + String(v.vin).slice(-6), passed.has(v.id) && 'เคยผ่านแล้ว'].filter(Boolean).join(' · '))}</option>`).join('')}</select></div><div class="input-group"><label class="input-label" for="np-tech">ช่างตรวจ</label><input class="input" id="np-tech"></div>`,
      async onConfirm() {
        const v = cars.find(x => x.id === document.getElementById('np-car').value)
        if (!v) { showToast('❗ เลือกรถก่อน', 'error'); return false }
        const data = { vehicleId: v.id, brand: v.brand || '', model: v.model || '', color: v.color || '', vin: v.vin || '', techName: document.getElementById('np-tech').value.trim(), status: 'pending', items: {}, defects: [], notes: '', startDate: todayBangkok(), companyId: v.companyId || myEffectiveCompanyId() }
        try { const id = await createDoc('pdi', data); await load(); setTimeout(() => openCheck(rows.find(x => x.id === id) || { ...data, id }), 50) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      },
    })
  }

  function render() {
    const n = s => rows.filter(p => p.status === s).length, open = rows.filter(p => p.status !== 'passed'), month = rows.filter(p => p.status === 'passed' && String(p.endDate || p.startDate).startsWith(today.slice(0, 7))).length
    const list = view === 'open' ? open : view === 'all' ? rows : rows.filter(p => p.status === view)
    const tabs = [['open', 'ยังไม่ผ่าน', open.length], ...Object.entries(PDI_STATUS).map(([k, [l]]) => [k, l, n(k)]).filter(x => x[2]), ['all', 'ทั้งหมด', rows.length]]
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">✅ ตรวจรถก่อนส่งมอบ (PDI)</div><div class="page-subtitle">ตรวจครบทุกข้อแล้วกดผ่าน รถในสต็อกเปลี่ยนสถานะให้เอง</div></div><div class="page-actions"><button class="btn btn-secondary" id="pd-stock">📦 สต็อก</button><button class="btn btn-primary" id="pd-new">+ เปิดใบตรวจ</button></div></div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">${kpi('⏳ รอตรวจ', n('pending') + n('inprogress') + ' คัน', 'primary')}${kpi('❌ ไม่ผ่าน', n('failed') + ' คัน', n('failed') ? 'danger' : 'success')}${kpi('🔁 รอตรวจซ้ำ', n('rectified') + ' คัน', n('rectified') ? 'warning' : 'success')}${kpi('✅ ผ่านเดือนนี้', month + ' คัน', 'success')}</div>
        ${rows.length ? `<div class="chip-scroll" style="display:flex;gap:6px;overflow-x:auto;margin-bottom:12px">${tabs.map(([k, l, c]) => `<button class="btn btn-sm ${view === k ? 'btn-primary' : 'btn-secondary'} pd-v" data-v="${k}" style="flex:none">${l} ${c}</button>`).join('')}</div>` : ''}
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));gap:11px">${list.slice(0, 200).map(p => { const s = PDI_STATUS[p.status] || [p.status || 'ไม่ระบุ', '', 'secondary'], c = pdiSummary(readItems(p)); return `<button type="button" class="card pd-row" data-id="${escHtml(p.id)}" style="padding:13px 15px;text-align:left;font:inherit;color:inherit;cursor:pointer;--tone:var(--${s[2]})">
          <div style="display:flex;justify-content:space-between;gap:10px"><b style="min-width:0;overflow-wrap:anywhere">${escHtml([carOf(p), p.color].filter(Boolean).join(' '))}</b><span class="badge badge-${s[2]}" style="flex:none">${s[1]} ${escHtml(s[0])}</span></div>
          <div style="font-size:0.78rem;color:var(--text-muted);margin-top:3px;overflow-wrap:anywhere">${escHtml([p.vin && `…${String(p.vin).slice(-8)}`, formatDate(p.endDate || p.startDate), p.techName].filter(Boolean).join(' · '))}</div>
          ${p.status === 'passed' ? '' : `<div style="height:5px;border-radius:3px;background:var(--surface-2);margin-top:9px;overflow:hidden"><div style="height:100%;width:${c.done / c.total * 100}%;background:var(--${c.bad.length ? 'danger' : 'success'})"></div></div><div style="font-size:0.76rem;color:var(--text-muted);margin-top:4px">ตรวจแล้ว ${c.done}/${c.total}${c.bad.length ? ` · <b style="color:var(--danger)">ไม่ผ่าน ${c.bad.length} ข้อ</b>` : ''}</div>`}
          ${p.defects?.length ? `<div style="font-size:0.78rem;color:var(--danger);margin-top:4px">⚠️ ตำหนิ ${p.defects.length} จุด</div>` : ''}</button>` }).join('') || `<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">✅</div><div class="empty-title">${rows.length ? 'ไม่มีรถในกลุ่มนี้' : 'ยังไม่มีใบตรวจ'}</div></div>`}</div>
      </div>`
    container.querySelector('#pd-stock').addEventListener('click', () => navigate('/dms/stock')); container.querySelector('#pd-new').addEventListener('click', openNew)
    container.querySelectorAll('.pd-v').forEach(b => b.addEventListener('click', () => { view = b.dataset.v; render() }))
    container.querySelectorAll('.pd-row').forEach(b => b.addEventListener('click', () => openCheck(rows.find(x => x.id === b.dataset.id))))
  }
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await load()
  const off = on('activeCompanyFilter', load)
  return () => off()
}
