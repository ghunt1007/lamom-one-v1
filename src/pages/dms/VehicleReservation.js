/**
 * Vehicle Reservation — จองคิวรถ
 * Route: /dms/reservation
 */
import { deletedToast } from '../../utils/undoDelete.js'
import { toMoney } from '../../utils/money.js'
import { modelOptionsHtml } from '../../utils/modelOptions.js'
import { formatDate, formatCurrency, timeAgo, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { watchDocs, listLive, createDoc, updateDocData, softDelete, seedDemoData } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'
import { confirmDialog } from '../../utils/modal.js'
import { modelKey } from '../../utils/orderNeeds.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { callLink } from '../../utils/callLink.js'

const RESERVATION_STATUS = {
  active:   { label: 'จองแล้ว', color: 'primary', icon: '📋' },
  deposit:  { label: 'วางมัดจำ', color: 'warning', icon: '💰' },
  confirmed:{ label: 'ยืนยัน', color: 'success', icon: '✅' },
  expired:  { label: 'หมดอายุ', color: 'secondary', icon: '⏰' },
  cancelled:{ label: 'ยกเลิก', color: 'danger', icon: '❌' },
}


// (v1.0.3295) หมดอายุคิดจากวันนี้ (เดิมไม่มีอะไรตั้งสถานะหมดอายุเลย แท็บนี้ว่างตลอด)
const live = r => ['active', 'deposit', 'confirmed'].includes(r.status)
export const withExpiry = (r, today = addDays(0)) => live(r) && r.status !== 'confirmed' && r.expiry && r.expiry < today ? { ...r, status: 'expired' } : r

export default async function VehicleReservationPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let reservations = []
  let statusFilter = 'all'
  let loading = true
  // (v1.0.3319) รถว่างในสต็อก: ถ้ามีรุ่นที่ลูกค้ารออยู่แล้ว บอกให้โทรได้เลย
  let stock = []
  listLive('vehicles', companyScopeFilters(), 'createdAt', 'desc', 3000).then(l => { stock = l.filter(v => v.status === 'available'); if (!loading && container.__routerGen === myGen) renderPage() }).catch(() => {})
  const inStock = r => { const k = modelKey({ brand: '', model: r.model }); return live(r) && k ? stock.filter(v => modelKey(v) === k) : [] }

  // (v1.0.477) เปลี่ยนจาก listDocs เป็น watchDocs (real-time) — คนขายสองคนอาจแข่งกันจองรถรุ่นเดียวกันพร้อมกัน
  // เดิมไม่เห็นการจองของอีกฝ่ายจนกว่าจะรีเฟรชเอง
  let unsubReservations = () => {}
  function startWatch() {
    unsubReservations()
    unsubReservations = watchDocs('vehicle_reservations', [], 'created', 'desc', 200, docs => {
      if (container.__routerGen !== myGen) { unsubReservations(); return }
      reservations = docs.filter(r => !r.deleted).map(r => withExpiry(r))
      loading = false
      renderPage()
    })
  }
  async function loadData() {} // เหลือไว้เพราะโค้ดเดิมเรียกหลังบันทึกทุกจุด — listener ด้านบนอัปเดตให้อัตโนมัติแล้ว

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = reservations.filter(r => statusFilter === 'all' || r.status === statusFilter)
    const active = reservations.filter(r => ['active','deposit','confirmed'].includes(r.status)).length
    const deposit = reservations.filter(r => r.deposit > 0 && r.status !== 'cancelled').reduce((a, r) => a + r.deposit, 0)
    const expiringSoon = reservations.filter(r => live(r) && r.expiry && r.expiry <= addDays(3)).length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📋 จองคิวรถ</div>
            <div class="page-subtitle">ลูกค้าที่รอรุ่นหรือสีที่ยังไม่มีในสต็อก</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-res-btn">+ สร้างการจอง</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('📋 กำลังจองอยู่', active + ' รายการ', 'primary')}
          ${kpi('💰 มัดจำรวม', formatCurrency(deposit), 'warning')}
          ${kpi('⏰ ใกล้หมดอายุ', expiringSoon + ' รายการ', expiringSoon > 0 ? 'danger' : 'secondary')}
          ${kpi('📊 ทั้งหมด', reservations.length, 'secondary')}
        </div>

        <!-- Status filter -->
        <div style="display:flex;gap:4px;margin-bottom:12px;flex-wrap:wrap">
          <button class="btn btn-xs ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
          ${Object.entries(RESERVATION_STATUS).map(([k,v]) => `<button class="btn btn-xs ${statusFilter===k?'btn-'+v.color:'btn-secondary'} sf-btn" data-s="${k}">${v.icon} ${v.label}</button>`).join('')}
        </div>

        <!-- Reservations -->
        <div style="display:flex;flex-direction:column;gap:8px">
          ${list.length ? '' : `<div class="empty-state"><div class="empty-icon">📋</div><div class="empty-title">${reservations.length ? 'ไม่มีรายการในกลุ่มนี้' : 'ยังไม่มีใครรอคิว'}</div><div class="empty-desc">ลูกค้าอยากได้รุ่นที่ยังไม่มีรถ กด + สร้างการจอง ไว้ พอรถเข้าสต็อกจะมีป้ายบอก</div></div>`}
          ${list.map(r => {
            const cars = inStock(r), same = r.color ? cars.filter(v => String(v.color || '').includes(r.color)).length : 0
            const rs = RESERVATION_STATUS[r.status]
            const isExpiring = live(r) && r.expiry && r.expiry <= addDays(3)
            return `<div class="card" style="padding:12px 14px;--tone:var(--${rs?.color ?? 'secondary'})${isExpiring?';background:var(--warning)08':''}">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:6px">
                <div>
                  <div style="font-weight:700;font-size:0.88rem">${escHtml(r.customer)} <span style="font-size:0.7rem;color:var(--text-muted)">${callLink(r.phone)}</span></div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">🚗 ${escHtml(r.model)}${r.color ? ` · 🎨 ${escHtml(r.color)}` : ''}</div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">👤 ${escHtml(r.staff || 'ไม่ระบุ')}${r.created ? ` · จอง ${timeAgo(r.created)}` : ''}</div>
                  <div style="font-size:0.72rem;color:var(--${isExpiring?'danger':'text-muted'})">⏰ หมดอายุ ${formatDate(r.expiry)}${isExpiring?' ⚠️':''}</div>
                </div>
                <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
                  <span class="badge badge-${rs?.color ?? 'secondary'}" style="font-size:0.63rem">${rs?.icon ?? ''} ${rs?.label ?? '-'}</span>
                  ${r.deposit > 0 ? `<span style="font-size:0.78rem;font-weight:700;color:var(--warning)">💰 ${formatCurrency(r.deposit)}</span>` : ''}
                  ${r.stockId ? `<span style="font-size:0.65rem;color:var(--text-muted)">${escHtml(r.stockId)}</span>` : ''}
                </div>
              </div>
              ${cars.length ? `<a href="/dms/stock?q=${encodeURIComponent(r.model)}" style="display:inline-block;font-size:0.78rem;font-weight:700;color:var(--success);margin-bottom:8px">🚗 มีรถว่างแล้ว ${cars.length} คัน${same ? ` สีตรง ${same} คัน` : ''} โทรบอกลูกค้าได้เลย</a>` : ''}
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                ${r.status === 'active' ? `<button class="btn btn-xs btn-warning deposit-btn" data-id="${escHtml(r.id)}">💰 รับมัดจำ</button>` : ''}
                ${r.status === 'deposit' ? `<button class="btn btn-xs btn-success confirm-btn" data-id="${escHtml(r.id)}">✅ ยืนยัน</button>` : ''}
                ${['active','deposit'].includes(r.status) ? `<button class="btn btn-xs btn-danger cancel-btn" data-id="${escHtml(r.id)}">❌ ยกเลิก</button>` : ''}
                <button class="btn btn-xs btn-secondary edit-btn" data-id="${escHtml(r.id)}">✏️ แก้ไข</button>
                ${r.deposit > 0 && r.status !== 'cancelled' ? '' : `<button class="btn btn-xs btn-ghost del-btn" data-id="${escHtml(r.id)}">ลบ</button>`}
              </div>
            </div>`
          }).join('')}
        </div>
      </div>
    `

    container.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    container.querySelectorAll('.deposit-btn').forEach(b => b.addEventListener('click', () => {
      const r = reservations.find(x=>x.id===b.dataset.id); if (!r) return
      // เดิมกดปุ่มนี้แล้ว hardcode มัดจำ ฿10,000 ทุกครั้งไม่ว่าลูกค้าวางจริงเท่าไหร่ — แก้ให้ถามจำนวนจริง
      openModal({
        title: '💰 รับมัดจำ — ' + escHtml(r.customer),
        size: 'sm',
        body: `<div class="input-group"><label class="input-label">จำนวนเงินมัดจำ (บาท) *</label><input class="input" type="number" id="dep-amount" min="1"></div>`,
        confirmText: '💰 บันทึกมัดจำ',
        async onConfirm() {
          const amount = toMoney(document.getElementById('dep-amount')?.value)
          if (!amount) { showToast('❗ กรุณาระบุจำนวนเงินมัดจำ', 'error'); return false }
          try { await updateDocData('vehicle_reservations', r.id, { status: 'deposit', deposit: amount }); showToast('💰 บันทึกมัดจำแล้ว','warning'); await loadData() }
          catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        }
      })
    }))
    container.querySelectorAll('.confirm-btn').forEach(b => b.addEventListener('click', async () => {
      const r = reservations.find(x=>x.id===b.dataset.id); if (!r) return
      try { await updateDocData('vehicle_reservations', r.id, { status: 'confirmed' }); showToast('✅ ยืนยันการจองแล้ว','success'); await loadData() }
      catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.cancel-btn').forEach(b => b.addEventListener('click', async () => {
      const r = reservations.find(x=>x.id===b.dataset.id); if (!r) return
      try { await updateDocData('vehicle_reservations', r.id, { status: 'cancelled' }); showToast('❌ ยกเลิกการจองแล้ว','secondary'); await loadData() }
      catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.del-btn').forEach(b => b.addEventListener('click', async () => {
      const r = reservations.find(x => x.id === b.dataset.id)
      if (!r || !await confirmDialog({ title: 'ลบการจองคิว', message: `ลบการจองของ ${escHtml(r.customer)}?`, confirmText: 'ลบ', danger: true })) return
      try { await softDelete('vehicle_reservations', r.id); deletedToast('vehicle_reservations', r.id) } catch { showToast('ลบไม่สำเร็จ', 'error') }
    }))
    document.getElementById('add-res-btn')?.addEventListener('click', () => openAddForm())
    container.querySelectorAll('.edit-btn').forEach(b => b.addEventListener('click', () => {
      const r = reservations.find(x=>x.id===b.dataset.id); if (r) openAddForm(r)
    }))
  }

  function openAddForm(existing) {
    const isEdit = !!existing
    openModal({
      title: isEdit ? '✏️ แก้ไขการจองรถ' : '+ สร้างการจองรถ',
      size: 'md',
      body: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="rs-name" value="${escHtml(existing?.customer||'')}"></div>
        <div class="input-group"><label class="input-label">โทรศัพท์</label><input class="input" id="rs-phone" value="${escHtml(existing?.phone||'')}"></div>
        <div class="input-group"><label class="input-label">รุ่นรถ</label>
          <select class="input" id="rs-model">${modelOptionsHtml(existing?.model || '')}</select>
        </div>
        <div class="input-group"><label class="input-label">สี</label><input class="input" id="rs-color" placeholder="ขาว / น้ำเงิน / เทา" value="${escHtml(existing?.color||'')}"></div>
        <div class="input-group"><label class="input-label">มัดจำ (บาท)</label><input class="input" type="number" id="rs-deposit" value="${__escA(existing?.deposit||0)}"></div>
        <div class="input-group"><label class="input-label">วันหมดอายุจอง</label><input class="input" type="date" id="rs-expiry" value="${existing?.expiry||addDays(14)}"></div>
      </div>`,
      async onConfirm() {
        const name = document.getElementById('rs-name')?.value?.trim()
        if (!name) { showToast('❗ กรุณากรอกชื่อ','error'); return false }
        const dep = toMoney(document.getElementById('rs-deposit')?.value)
        const data = {
          customer:name, phone:document.getElementById('rs-phone')?.value||'',
          model:document.getElementById('rs-model')?.value||'',
          color:document.getElementById('rs-color')?.value||'', deposit:dep,
          expiry:document.getElementById('rs-expiry')?.value||addDays(14),
        }
        try {
          if (isEdit) {
            await updateDocData('vehicle_reservations', existing.id, data)
            showToast('✅ แก้ไขการจองแล้ว','success')
          } else {
            // (v1.0.537) เดิม hardcode ชื่อพนักงานปลอมเสมอ ('วิชัย ยอดขาย') ไม่ว่าใครล็อกอินอยู่จริง — ทุกการจอง
            // ที่เคยสร้างผ่านฟอร์มนี้จะถูกบันทึกเป็นของพนักงานคนเดียวกันทั้งหมด ใช้ผู้ใช้ที่ล็อกอินจริงแทน
            const me = getState('user')
            await createDoc('vehicle_reservations', {
              ...data, staff: me?.displayName || me?.email || 'ไม่ระบุ', status:dep>0?'deposit':'active', created:new Date().toISOString(), stockId:null
            })
            showToast('✅ สร้างการจองแล้ว','success')
          }
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  startWatch()
  return function cleanupVehicleReservation() { unsubReservations() }
}

