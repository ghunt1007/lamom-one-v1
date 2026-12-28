/**
 * รูปรถ — ถ่ายรถในสต็อกให้ครบมุม แล้วส่งไปโพสต์
 * Route: /dms/photos
 */
import { formatDate } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listLive, createDoc, updateDocData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { uploadFile, deleteFile } from '../../utils/storage.js'
import { shrinkImage } from '../../utils/shrinkImage.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { ANGLES, CHANNELS, photoRows } from '../../utils/carPhotos.js'

const GONE = ['sold', 'ขายแล้ว', 'ส่งมอบแล้ว']
const VIEWS = { todo: 'ยังไม่ครบ', ready: 'ครบแล้ว', old: 'ไม่อยู่ในสต็อกแล้ว' }

export default async function CarPhotosPage(container) {
  const myGen = container.__routerGen
  let rows = [], view = 'todo', q = '', shown = 40
  async function load() {
    try { const [v, d] = await Promise.all([listLive('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 3000), listLive('car_photos', [], 'lastShoot', 'desc', 3000).catch(() => [])]); rows = photoRows(v.filter(c => !GONE.includes(c.status)), d) } catch { showToast('โหลดรูปรถไม่สำเร็จ', 'error') }
    if (container.__routerGen === myGen) render()
  }
  async function save(r) {
    r.n = ANGLES.filter(a => r.urls[a]).length; r.next = ANGLES.find(a => !r.urls[a]) || ''; r.cover = r.urls[ANGLES.find(a => r.urls[a])] || ''
    const data = { vehicleId: r.vehicleId, model: r.name.split(' · ')[0], vin: r.vin, photos: r.n, photoUrls: r.urls, photoKeys: r.keys, posted: r.posted, lastShoot: r.lastShoot }
    if (r.id) await updateDocData('car_photos', r.id, data); else r.id = await createDoc('car_photos', data)
  }
  function open(r) {
    const { el, close } = openModal({ title: `📸 ${escHtml(r.name)}`, size: 'md', body: '<div id="cp-b"></div>', footer: '<button class="btn btn-secondary" id="cp-x">เสร็จแล้ว</button><button class="btn btn-primary" id="cp-n"></button>' })
    const draw = () => {
      el.querySelector('#cp-b').innerHTML = `<div style="font-size:0.84rem;color:var(--text-muted);margin-bottom:10px">${r.vin ? `เลขถัง ${escHtml(r.vin)} · ` : ''}ถ่ายแล้ว ${r.n} จาก ${ANGLES.length} มุม</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px">${ANGLES.map((a, i) => `<div style="position:relative"><button type="button" class="cp-s" data-i="${i}" aria-label="${escHtml(a)}" style="width:100%;aspect-ratio:4/3;padding:0;border-radius:10px;overflow:hidden;cursor:pointer;background:var(--surface-2);color:inherit;border:2px ${r.urls[a] ? 'solid var(--success)' : 'dashed var(--border)'}">${r.urls[a] ? `<img src="${escHtml(r.urls[a])}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover">` : '<span style="font-size:1.5rem">📷</span>'}</button>${r.urls[a] ? `<button type="button" class="cp-d" data-i="${i}" aria-label="ลบรูป ${escHtml(a)}" style="position:absolute;top:4px;right:4px;width:28px;height:28px;border-radius:50%;border:0;background:rgba(0,0,0,.65);color:#fff;cursor:pointer">✕</button>` : ''}<div style="font-size:0.76rem;text-align:center;margin-top:3px">${escHtml(a)}</div></div>`).join('')}</div>`
      const n = el.querySelector('#cp-n'); n.textContent = r.next ? `📷 ถ่าย${r.next}` : '📤 ส่งรูปไปโพสต์'
      el.querySelectorAll('.cp-s').forEach(b => b.addEventListener('click', () => take(ANGLES[b.dataset.i])))
      el.querySelectorAll('.cp-d').forEach(b => b.addEventListener('click', async () => {
        const a = ANGLES[b.dataset.i], key = r.keys[a], was = r.urls[a]
        if (!await confirmDialog({ title: 'ลบรูป', message: `ลบรูป${a}?`, confirmText: 'ลบ', danger: true })) return
        delete r.urls[a]; delete r.keys[a]
        try { await save(r); if (key) deleteFile(key).catch(() => {}) } catch { r.urls[a] = was; r.keys[a] = key; showToast('ลบไม่สำเร็จ', 'error') }
        draw()
      }))
    }
    function take(a) {
      const inp = document.createElement('input')
      inp.type = 'file'; inp.accept = 'image/*'
      inp.addEventListener('change', async () => {
        const f = inp.files?.[0]; if (!f) return
        const btn = el.querySelector('#cp-n'); btn.disabled = true; btn.textContent = 'กำลังเก็บรูป...'
        const was = [r.urls[a], r.keys[a]]
        try {
          const up = await uploadFile(await shrinkImage(f), 'vehicles/' + (r.vin || r.vehicleId || r.id).replace(/\W+/g, ''))
          r.urls[a] = up.url; r.keys[a] = up.key; r.lastShoot = new Date().toISOString()
          await save(r); if (was[1]) deleteFile(was[1]).catch(() => {})
          showToast(`✅ เก็บรูป${a}แล้ว`, 'success')
        } catch (e) { if (was[0]) [r.urls[a], r.keys[a]] = was; else { delete r.urls[a]; delete r.keys[a] } showToast(`เก็บรูปไม่สำเร็จ ${e?.message || ''}`, 'error') }
        btn.disabled = false; draw()
      })
      inp.click()
    }
    draw()
    el.querySelector('#cp-n').addEventListener('click', () => r.next ? take(r.next) : share(r))
    el.querySelector('#cp-x').addEventListener('click', () => { close(); render() })
  }
  /** ส่งรูปทั้งชุดเข้าแอปโพสต์ (มือถือ) · เครื่องที่ส่งไม่ได้ = บันทึกลงเครื่อง */
  async function share(r) {
    showToast('กำลังเตรียมรูป...', 'info')
    try {
      const files = await Promise.all(ANGLES.filter(a => r.urls[a]).map(async (a, i) => { const b = await (await fetch(r.urls[a])).blob(); return new File([b], `${String(i + 1).padStart(2, '0')}.${(b.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg')}`, { type: b.type || 'image/jpeg' }) }))
      if (navigator.canShare?.({ files })) return await navigator.share({ files })
      for (const f of files) { const l = document.createElement('a'); l.href = URL.createObjectURL(f); l.download = `${r.name.replace(/[^\p{L}\p{N}]+/gu, '-')}-${f.name}`; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 5000) }
      showToast(`บันทึกรูป ${files.length} รูปลงเครื่องแล้ว`, 'success')
    } catch (e) { if (e?.name !== 'AbortError') showToast('ส่งรูปไม่สำเร็จ ลองอีกครั้ง', 'error') }
  }
  const inView = r => view === 'old' ? !r.inStock : r.inStock && (view === 'ready') === (r.n === ANGLES.length)
  function render() {
    const stock = rows.filter(r => r.inStock), full = stock.filter(r => r.n === ANGLES.length), list = rows.filter(inView).filter(r => !q || `${r.name} ${r.vin}`.toLowerCase().includes(q.toLowerCase())), n = { todo: stock.length - full.length, ready: full.length, old: rows.length - stock.length }
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">📸 รูปรถ</div><div class="page-subtitle">ถ่ายรถในสต็อกให้ครบ ${ANGLES.length} มุม แล้วส่งไปโพสต์ได้เลย</div></div></div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:14px">${kpi('🚗 รถในสต็อก', stock.length, 'primary')}${kpi('✅ รูปครบ', full.length, 'success')}${kpi('📷 ยังไม่มีรูป', stock.filter(r => !r.n).length, stock.some(r => !r.n) ? 'warning' : 'success')}${kpi('📤 ครบแต่ยังไม่โพสต์', full.filter(r => !Object.keys(CHANNELS).some(k => r.posted[k])).length, 'primary')}</div>
        <div style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:12px"><input class="input" id="cp-q" type="search" placeholder="ค้นหารุ่น สี เลขถัง" value="${escHtml(q)}" style="flex:1 1 200px;min-width:0">${Object.entries(VIEWS).filter(([k]) => k !== 'old' || n.old).map(([k, l]) => `<button class="btn btn-sm ${view === k ? 'btn-primary' : 'btn-secondary'} cp-v" data-v="${k}">${l} ${n[k]}</button>`).join('')}</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:10px">${list.slice(0, shown).map(r => { const i = rows.indexOf(r); return `<div class="card" style="padding:12px 14px;--tone:var(--${r.n === ANGLES.length ? 'success' : r.n ? 'warning' : 'border'})"><div style="display:flex;gap:12px"><div style="width:92px;height:69px;flex:none;border-radius:10px;overflow:hidden;background:var(--surface-2);display:grid;place-items:center;font-size:1.6rem">${r.cover ? `<img src="${escHtml(r.cover)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover">` : '🚗'}</div><div style="min-width:0"><b style="overflow-wrap:anywhere">${escHtml(r.name)}</b><div style="font-size:0.8rem;color:var(--text-muted);overflow-wrap:anywhere">${r.vin ? 'เลขถัง ' + escHtml(r.vin.slice(-8)) : 'ยังไม่มีเลขถัง'}${r.lastShoot ? ` · ถ่าย ${formatDate(r.lastShoot)}` : ''}</div><div style="font-size:0.84rem;margin-top:3px">${r.n === ANGLES.length ? '✅ ครบทุกมุม' : r.n ? `ถ่ายแล้ว ${r.n}/${ANGLES.length}` : 'ยังไม่มีรูป'}</div></div></div>
          <div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:11px"><button class="btn btn-sm ${r.n === ANGLES.length ? 'btn-secondary' : 'btn-primary'} cp-o" data-i="${i}">${r.n === ANGLES.length ? '🖼 ดูรูป' : r.n ? '📷 ถ่ายต่อ' : '📷 เริ่มถ่าย'}</button>${r.n ? `<button class="btn btn-sm ${r.n === ANGLES.length ? 'btn-primary' : 'btn-secondary'} cp-h" data-i="${i}">📤 ส่งรูป</button>` : ''}</div>
          ${r.n === ANGLES.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:9px;font-size:0.8rem;color:var(--text-muted)">โพสต์แล้วที่ ${Object.entries(CHANNELS).map(([k, l]) => `<button class="btn btn-xs ${r.posted[k] ? 'btn-success' : 'btn-secondary'} cp-c" data-i="${i}" data-k="${k}">${r.posted[k] ? '✓ ' : ''}${l}</button>`).join('')}</div>` : ''}</div>` }).join('')}</div>
        ${!list.length ? `<div class="card empty-state" style="padding:30px"><div class="empty-title">${q ? 'ไม่เจอรถที่ค้นหา' : view === 'todo' && stock.length ? '🎉 ถ่ายครบทุกคันแล้ว' : 'ยังไม่มีรถในกลุ่มนี้'}</div></div>` : ''}${list.length > shown ? `<div style="text-align:center;margin-top:12px"><button class="btn btn-secondary" id="cp-m">ดูเพิ่มอีก ${list.length - shown} คัน</button></div>` : ''}
      </div>`
    const on = (s, fn) => container.querySelectorAll(s).forEach(b => b.addEventListener('click', () => fn(b.dataset, rows[b.dataset.i])))
    on('.cp-v', d => { view = d.v; shown = 40; render() }); on('#cp-m', () => { shown += 40; render() }); on('.cp-o', (d, r) => open(r)); on('.cp-h', (d, r) => share(r))
    on('.cp-c', async (d, r) => { r.posted = { ...r.posted, [d.k]: !r.posted[d.k] }; try { await save(r) } catch { r.posted[d.k] = !r.posted[d.k]; showToast('บันทึกไม่สำเร็จ', 'error') } render() })
    container.querySelector('#cp-q').addEventListener('input', e => { q = e.target.value; shown = 40; render(); const i = container.querySelector('#cp-q'); i.focus(); i.setSelectionRange(q.length, q.length) })
  }
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await load()
}
