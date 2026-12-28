import { UNKNOWN_STATUS } from '../../utils/unknownStatus.js'
import { colorLabel } from '../../utils/carLabel.js'
/**
 * Special Edition Allocation — จัดสรรรุ่นพิเศษ/Limited Edition
 * Route: /dms/special-edition
 */
import { formatDate, formatCurrency, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listLive, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { editBtn, bindEdit, openRecord } from '../../utils/recordForm.js'

const UST = {
  available: { label: 'ว่าง',     color: 'var(--success)' },
  reserved:  { label: 'จอง',      color: 'var(--primary)' },
  delivered: { label: 'ส่งมอบแล้ว', color: 'var(--text-muted)' },
  incoming:  { label: 'กำลังมา',  color: 'var(--warning)' },
}

const ED_FORM = {
  icon: '⭐', editText: 'แก้รุ่นพิเศษ', col: 'special_editions', nameOf: r => r.name,
  fields: [
    { key: 'name', label: 'ชื่อรุ่นพิเศษ', required: true, wide: true },
    { key: 'model', label: 'รุ่นรถ', required: true },
    { key: 'color', label: 'สีพิเศษ' },
    { key: 'totalAlloc', label: 'จำนวนที่ได้ (คัน)', type: 'number', required: true },
    { key: 'price', label: 'ราคาต่อคัน (บาท)', type: 'number', required: true },
    { key: 'launch', label: 'วันเปิดตัว', type: 'date' },
  ],
  check: (row, r) => (r.units || []).some(u => u.no > row.totalAlloc && (u.customer || u.vin)) ? 'ลดจำนวนไม่ได้ มีคันท้ายที่จองหรือใส่เลขตัวถังแล้ว' : '',
  toSave: (row, r) => { const n = Math.round(row.totalAlloc), u = r.units || []; return { ...row, totalAlloc: n, units: [...u.filter(x => x.no <= n), ...Array.from({ length: Math.max(0, n - u.length) }, (_, i) => ({ no: u.length + i + 1, vin: '', status: 'incoming', customer: '', date: '', eta: '' }))] } },
  keep: r => (r.units || []).some(u => ['reserved', 'delivered'].includes(u.status)) ? 'มีคันที่จองหรือส่งมอบแล้ว จึงลบไม่ได้' : '',
}
// รถแต่ละคัน: เดิมคันที่ "กำลังมา" ไม่มีทางเปลี่ยนเป็น "ว่าง" จึงจองไม่ได้เลย
const UNIT_FORM = {
  icon: '🚗', editText: 'ข้อมูลรถคันนี้', col: 'special_editions', step: true, nameOf: r => 'คันที่ ' + r.no,
  fields: [
    { key: 'status', label: 'สถานะ', type: 'select', required: true, options: Object.fromEntries(Object.entries(UST).map(([k, s]) => [k, s.label])) },
    { key: 'vin', label: 'เลขตัวถัง' },
    { key: 'customer', label: 'ลูกค้า' },
    { key: 'eta', label: 'วันที่คาดว่าจะถึง', type: 'date' },
  ],
  check: row => ['reserved', 'delivered'].includes(row.status) && !row.customer ? 'ใส่ชื่อลูกค้า' : '',
  toSave: (row, r) => ({ units: r._units.map(u => u.no === r.no ? { ...u, ...row, customer: ['reserved', 'delivered'].includes(row.status) ? row.customer : '', date: ['reserved', 'delivered'].includes(row.status) ? u.date || todayBangkok() : '' } : u) }),
}

export default async function SpecialEditionPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let editions = []
  let loading = true

  async function loadData() {
    loading = true
    try { editions = await listLive('special_editions', [], 'launch', 'desc', 50) } catch (e) { editions = [] }
    loading = false
    if (container.__routerGen === myGen) render()
  }

  function render() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const totalAvail = editions.reduce((s,e) => s + (e.units || []).filter(u=>u.status==='available').length, 0)
    const totalRes = editions.reduce((s,e) => s + (e.units || []).filter(u=>u.status==='reserved').length, 0)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">⭐ จัดสรรรุ่นพิเศษ</div>
            <div class="page-subtitle">รถจำนวนจำกัด คันไหนว่าง คันไหนใครจอง</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-btn">+ เพิ่มรุ่นพิเศษ</button>
          </div>
        </div>
        </section>

        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px">
          ${sc('📦 รุ่นพิเศษทั้งหมด', editions.length, 'var(--primary)')}
          ${sc('🟢 ว่าง', totalAvail, totalAvail > 0 ? 'var(--success)' : 'var(--text-muted)')}
          ${sc('🔵 จองแล้ว', totalRes, 'var(--primary)')}
          ${sc('💰 มูลค่ารวม', formatCurrency(editions.reduce((s,e)=>s+e.price*(e.units || []).filter(u=>!['incoming'].includes(u.status)).length,0)), 'var(--success)')}
        </div>

        <div style="display:flex;flex-direction:column;gap:14px">
          ${editions.map(e => editionCard(e)).join('')}
        </div>
      </div>
    `

    container.querySelectorAll('.reserve-unit-btn').forEach(b => b.addEventListener('click', () => reserveUnit(b.dataset.eid, parseInt(b.dataset.no))))
    bindEdit(container, ED_FORM, editions, loadData)
    container.querySelectorAll('.unit-btn').forEach(b => b.addEventListener('click', () => { const e = editions.find(x => x.id === b.dataset.eid), u = e?.units.find(x => x.no === +b.dataset.no); if (u) openRecord(UNIT_FORM, { ...u, id: e.id, _units: e.units }, { reload: loadData }) }))
    document.getElementById('add-btn')?.addEventListener('click', addEdition)
  }

  function editionCard(e) {
    const avail = (e.units || []).filter(u=>u.status==='available').length
    const reserved = (e.units || []).filter(u=>u.status==='reserved').length
    const done = (e.units || []).filter(u=>u.status==='delivered').length
    const pct = e.totalAlloc > 0 ? Math.min(100, Math.round((reserved + done) / e.totalAlloc * 100)) : 0

    return `
      <div class="card" style="padding:14px">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;margin-bottom:12px">
          <div>
            <div style="font-size:0.95rem;font-weight:700;display:flex;gap:8px;align-items:center;flex-wrap:wrap">⭐ ${escHtml(e.name)} ${editBtn(e.id)}</div>
            <div style="font-size:0.74rem;color:var(--text-muted)">${escHtml([e.model, colorLabel(e.color)].filter(Boolean).join(' · '))} · เปิดตัว ${formatDate(e.launch)} · ${formatCurrency(e.price)}/คัน</div>
          </div>
          <div style="text-align:right">
            <div style="font-size:0.8rem;font-weight:700">${reserved + done}/${e.totalAlloc} คัน จอง/ส่งแล้ว</div>
            <div style="height:6px;width:120px;background:var(--surface-2);border-radius:3px;overflow:hidden;margin-top:4px">
              <div style="height:100%;width:${pct}%;background:${pct>=100?'var(--success)':'var(--primary)'}"></div>
            </div>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px">
          ${(e.units || []).map(u => {
            const s = UST[u.status] || UNKNOWN_STATUS
            return `<div style="border:2px solid ${s.color};border-radius:var(--radius-sm);padding:9px 11px">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong style="font-size:0.8rem">คันที่ ${u.no}</strong>
                <span style="font-size:0.64rem;background:${s.color};color:#fff;padding:1px 7px;border-radius:10px">${s.label}</span>
              </div>
              ${u.vin ? `<div style="font-size:0.66rem;color:var(--text-muted);margin-top:2px">${escHtml(u.vin)}</div>` : ''}
              ${u.customer ? `<div style="font-size:0.72rem;margin-top:4px">👤 ${escHtml(u.customer)}<div style="font-size:0.64rem;color:var(--text-muted)">${formatDate(u.date)}</div></div>` : ''}
              ${u.eta && u.status === 'incoming' ? `<div style="font-size:0.7rem;color:var(--warning);margin-top:4px">คาดว่าถึง ${formatDate(u.eta)}</div>` : ''}
              ${u.status === 'available' ? `<button class="btn btn-xs btn-primary reserve-unit-btn" data-eid="${escHtml(e.id)}" data-no="${u.no}" style="width:100%;margin-top:8px">จอง</button>` : ''}
              <button class="btn btn-xs btn-secondary unit-btn" data-eid="${escHtml(e.id)}" data-no="${u.no}" style="width:100%;margin-top:6px">✏️ อัปเดตคันนี้</button>
            </div>`
          }).join('')}
        </div>
      </div>`
  }

  function reserveUnit(eid, no) {
    const e = editions.find(x => x.id === eid)
    const u = e.units.find(x => x.no === no)
    openModal({
      title: '🔵 จอง ' + escHtml(e.name) + ' คันที่ ' + no,
      size: 'sm',
      body: `<div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="se-cust"></div>`,
      confirmText: '✅ ยืนยันจอง',
      async onConfirm() {
        const cust = document.getElementById('se-cust').value.trim()
        if (!cust) { showToast('❗ ระบุชื่อลูกค้า', 'error'); return false }
        // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
        // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
        const units = e.units.map(x => x.no === no ? { ...x, status: 'reserved', customer: cust, date: todayBangkok() } : x)
        try {
          await updateDocData('special_editions', e.id, { units })
          showToast(`จอง ${e.name} คันที่ ${no} ให้ ${cust} แล้ว`, 'success')
          await loadData()
        } catch (err) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  function addEdition() {
    // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
    // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
    const today = todayBangkok()
    openModal({
      title: '➕ เพิ่มรุ่นพิเศษ / Limited Edition',
      size: 'md',
      body: `
        <div style="display:flex;flex-direction:column;gap:12px;font-size:0.82rem">
          <div><label style="font-size:0.74rem;color:var(--text-muted)">ชื่อ Edition *</label>
            <input id="se-name" class="input" placeholder="เช่น DEEPAL S07 รุ่นพิเศษ"></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div><label style="font-size:0.74rem;color:var(--text-muted)">รุ่นรถ *</label>
              <input id="se-model" class="input" placeholder="เช่น DEEPAL S07"></div>
            <div><label style="font-size:0.74rem;color:var(--text-muted)">สีพิเศษ</label>
              <input id="se-color" class="input" placeholder="Midnight Black / Dynasty Red..."></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div><label style="font-size:0.74rem;color:var(--text-muted)">จำนวน Allocation (คัน) *</label>
              <input id="se-alloc" type="number" min="1" class="input" placeholder="5"></div>
            <div><label style="font-size:0.74rem;color:var(--text-muted)">ราคาต่อคัน (บาท) *</label>
              <input id="se-price" type="number" class="input" placeholder="1899000"></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div><label style="font-size:0.74rem;color:var(--text-muted)">วัน Launch</label>
              <input id="se-launch" type="date" class="input" value="${__escA(today)}"></div>
            <div><label style="font-size:0.74rem;color:var(--text-muted)">ETA มาถึง (คาดการณ์)</label>
              <input id="se-eta" type="date" class="input" value="${__escA(today)}"></div>
          </div>
        </div>
      `,
      footer: `
        <span></span>
        <div style="display:flex;gap:8px">
          <button class="btn btn-secondary btn-sm" onclick="this.closest('.modal-overlay').remove()">ยกเลิก</button>
          <button class="btn btn-primary btn-sm" id="se-save">⭐ เพิ่ม Edition</button>
        </div>
      `
    })
    document.getElementById('se-save')?.addEventListener('click', async () => {
      const name  = document.getElementById('se-name')?.value.trim()
      const model = document.getElementById('se-model')?.value.trim()
      const alloc = parseInt(document.getElementById('se-alloc')?.value) || 0
      const price = parseInt(document.getElementById('se-price')?.value) || 0
      if (!name || !model || !alloc || !price) {
        showToast('⚠️ กรุณากรอกข้อมูลที่จำเป็นให้ครบ', 'warning'); return
      }
      const eta = document.getElementById('se-eta')?.value || today
      try {
        await createDoc('special_editions', {
          name, model,
          totalAlloc: alloc,
          arrived: 0,
          price,
          color: document.getElementById('se-color')?.value.trim() || '-',
          launch: document.getElementById('se-launch')?.value || today,
          units: Array.from({length: alloc}, (_, i) => ({
            no: i + 1, vin: '', status: 'incoming', customer: '', date: '', eta
          }))
        })
        document.querySelector('.modal-overlay')?.remove()
        showToast('⭐ เพิ่ม ' + name + ' (' + alloc + ' คัน) แล้ว', 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function sc(l, v, c) {
    return `<div class="card" style="padding:14px 16px"><div style="font-size:0.72rem;color:var(--text-muted)">${l}</div><div style="font-size:1.4rem;font-weight:900;color:${c};margin-top:2px">${v}</div></div>`
  }

  await loadData()
}
