import { onlyChanged } from '../../utils/freshEdit.js'
import { seesCost, costRows } from '../../utils/costView.js'
import { keepOpt } from '../../utils/keepOpt.js'
import { watchDocs, createDoc, updateDocData, softDelete, seedDemoData, listDocs, listAllDocs } from '../../core/db.js'
import { ORDER_IMPORT_COLS, planOrderImport } from '../../utils/orderImport.js'
import { bookingsForOrder, ORDER_LIVE } from '../../utils/orderNeeds.js'
import { orderedQty, receivedQty, remainQty, checkReceive, afterReceive } from '../../utils/orderReceive.js'
import { receiveToStock } from '../../utils/stockIn.js'
import { callLink } from '../../utils/callLink.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
// เดิมเลขที่คำสั่งซื้อ (orderNo) สร้างจาก counter ในหน่วยความจำ (orderCounter++) — ถ้ามี 2 คนสร้างคำสั่งซื้อ
// พร้อมกัน (เช่น เปิด 2 แท็บ/2 เครื่อง) จะได้เลขซ้ำกันได้ (race condition) เปลี่ยนมาใช้ timestamp+random
// (ตรงกับรูปแบบที่ ColorMatrix.js ในโฟลเดอร์เดียวกันใช้อยู่แล้วสำหรับ orderNo) กัน id ชนกันจริง
function genOrderNo() {
  return 'ORD-' + new Date().getFullYear() + '-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase()
}
import { showToast, on } from '../../core/store.js'
import { formatDate, formatCurrency, todayBangkok, toDateStr } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { exportToExcel, openImportModal } from '../../utils/importExport.js'
import { navigate } from '../../core/router.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { carOf } from '../../utils/carLabel.js'

const STATUS = {
  draft:      { label: '✏️ ร่าง',          badge: 'primary' },
  ordered:    { label: '📤 สั่งแล้ว',      badge: 'primary' },
  confirmed:  { label: '✅ ยืนยันแล้ว',    badge: 'accent'  },
  production: { label: '🏭 กำลังผลิต',     badge: 'warning' },
  shipped:    { label: '🚢 กำลังขนส่ง',    badge: 'accent'  },
  arrived:    { label: '📦 ถึงแล้ว',       badge: 'success' },
  cancelled:  { label: '❌ ยกเลิก',        badge: 'danger'  },
}

export default async function VehicleOrdersPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let orders = []
  let filtered = []
  let statusFilter = 'all'
  let search = ''

  // Real-time: อัปเดตสดเมื่อมีคนแก้ไขคำสั่งซื้อรถจากเครื่องอื่น — renderTable()/updateStats() แก้แค่
  // #orders-content/#orders-filtered/#ostat-*/#order-value/#order-total เท่านั้น ไม่แตะช่องค้นหาเลย
  let unsubOrders = () => {}
  function startWatchOrders() {
    unsubOrders()
    unsubOrders = watchDocs('vehicle_orders', companyScopeFilters(), 'createdAt', 'desc', 200, rows => {
      if (container.__routerGen !== myGen) { unsubOrders(); return }
      // (v1.0.529) เดิมถ้า collection ว่างจริง (ยังไม่เคยมีใครใช้หน้านี้เลย) จะเติม DEMO_ORDERS (ตัวอย่างปลอม)
      // เข้ามาแสดงแทน — ตรวจสอบฐานข้อมูลจริงแล้วยืนยันว่า 'vehicle_orders' ว่างเปล่า 100% เหมือนกับ 'vehicles'
      // (สต็อกรถ v1.0.528) เอา fallback ปลอมออก ให้โชว์ "ว่างเปล่าจริง" แทนตรงไปตรงมา
      orders = rows
      updateStats(); applyFilter()
    })
  }
  startWatchOrders()
  const offCompanyFilter = on('activeCompanyFilter', startWatchOrders)

  function updateStats() {
    Object.keys(STATUS).forEach(k => {
      const el = document.getElementById(`ostat-${k}`)
      if (el) el.textContent = orders.filter(o => o.status === k).length
    })
    const totalCost = orders.filter(o => ORDER_LIVE.includes(o.status)).reduce((s, o) => s + (o.unitCost || 0) * remainQty(o), 0)
    const el = document.getElementById('order-value')
    if (el) el.textContent = totalCost && seesCost() ? `มูลค่ารถที่สั่งแล้วยังไม่ถึง ${formatCurrency(totalCost)}` : ''
    const totEl = document.getElementById('order-total')
    if (totEl) totEl.textContent = `${orders.length} รายการ`
  }

  function applyFilter() {
    filtered = orders.filter(o => {
      const ss = statusFilter === 'all' || o.status === statusFilter
      const qs = !search || `${o.orderNo} ${o.brand} ${o.model} ${o.supplier}`.toLowerCase().includes(search)
      return ss && qs
    })
    renderTable()
  }

  function renderTable() {
    const wrap = document.getElementById('orders-content')
    if (!wrap) return
    const cEl = document.getElementById('orders-filtered')
    if (cEl) cEl.textContent = orders.length ? `แสดง ${filtered.length} รายการ` : ''
    // ยังไม่มีคำสั่งซื้อเลย: ซ่อนแถวตัวเลข 0 ทั้ง 7 ช่องและแถวกรอง เหลือแค่จุดเริ่มต้น
    ;['ord-pills', 'ord-filter'].forEach(id => { const el = document.getElementById(id); if (el) el.style.display = !orders.length ? 'none' : id === 'ord-pills' ? 'flex' : '' })

    if (!filtered.length) {
      wrap.innerHTML = !orders.length
        ? `<div class="empty-state" style="padding:48px"><div class="empty-icon">🛒</div><div class="empty-title">ยังไม่มีคำสั่งซื้อรถเลย</div><div class="empty-desc">บันทึกรถที่สั่งจากโรงงาน แล้วติดตามตั้งแต่สั่ง → ผลิต → ขนส่ง → ถึงโชว์รูม</div><button class="btn btn-primary" id="add-order-empty" style="margin-top:12px">+ สั่งรถคันแรก</button></div>`
        : `<div class="empty-state" style="padding:48px"><div class="empty-icon">🛒</div><div class="empty-title">ไม่พบคำสั่งซื้อ</div></div>`
      wrap.querySelector('#add-order-empty')?.addEventListener('click', () => openForm())
      return
    }

    wrap.innerHTML = `<div class="tbl-cards-wrap"><div class="table-wrap">
      <table class="tbl-cards">
        <thead><tr>
          <th>เลขที่คำสั่ง</th><th>ยี่ห้อ/รุ่น</th><th>สี</th><th>จำนวน</th>
          <th class="cost-only">ต้นทุน/คัน</th><th class="cost-only">มูลค่ารวม</th><th>สถานะ</th><th>วันรับคาด</th><th>ผู้ขาย</th><th></th>
        </tr></thead>
        <tbody>${filtered.map(o => tableRow(o)).join('')}</tbody>
      </table>
    </div></div>`
    bindTableEvents()
  }

  function tableRow(o) {
    const st = STATUS[o.status] || { label: escHtml(o.status), badge: 'primary' }
    const total = (o.unitCost || 0) * orderedQty(o)
    const isLate = o.expectedDate && o.status !== 'arrived' && o.status !== 'cancelled' && String(o.expectedDate).slice(0, 10) < todayBangkok()
    return `
      <tr class="order-row" data-id="${o.id}" style="cursor:pointer">
        <td><span style="font-weight:600;color:var(--primary)">${escHtml(o.orderNo)}</span></td>
        <td>
          <div style="font-weight:600">${escHtml(carOf(o))}</div>
          <div style="font-size:0.75rem;color:var(--text-muted)">${escHtml(o.variant || '')}</div>
        </td>
        <td>${o.color ? escHtml(o.color) : '<span class="tbl-empty">-</span>'}</td>
        <td style="text-align:center;font-weight:700">${orderedQty(o)} คัน${o.receivedQty && o.status !== 'arrived' ? `<div style="font-size:0.75rem;font-weight:400;color:var(--text-muted)">รับแล้ว ${receivedQty(o)}</div>` : ''}</td>
        <td class="cost-only" style="color:var(--text-2)" data-l="ต้นทุน/คัน">${formatCurrency(o.unitCost)}</td>
        <td class="cost-only" style="font-weight:600;color:var(--accent)" data-l="รวม">${formatCurrency(total)}</td>
        <td><span class="badge badge-${st.badge}">${st.label}</span></td>
        <td style="font-size:0.8rem;${isLate ? 'color:var(--danger);font-weight:600' : 'color:var(--text-2)'}" data-l="รับคาด">
          ${formatDate(o.expectedDate)}${isLate ? ' ⚠️' : ''}
        </td>
        <td style="font-size:0.8rem;color:var(--text-muted)">${o.supplier ? escHtml(o.supplier) : '<span class="tbl-empty">-</span>'}</td>
        <td>
          <div style="display:flex;gap:3px">
            <button class="btn btn-ghost btn-sm edit-o" data-id="${o.id}" title="แก้ไข">✏️</button>
            <button class="btn btn-ghost btn-sm del-o" data-id="${o.id}" title="ยกเลิก" style="color:var(--danger)">🗑</button>
          </div>
        </td>
      </tr>`
  }

  function bindTableEvents() {
    document.querySelectorAll('.order-row').forEach(row => {
      row.addEventListener('click', e => {
        if (e.target.closest('.edit-o,.del-o')) return
        openDetail(orders.find(o => o.id === row.dataset.id))
      })
    })
    document.querySelectorAll('.edit-o').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation(); openForm(orders.find(o => o.id === btn.dataset.id))
    }))
    document.querySelectorAll('.del-o').forEach(btn => btn.addEventListener('click', async e => {
      e.stopPropagation()
      const o = orders.find(x => x.id === btn.dataset.id)
      if (!await confirmDialog({ title:'ยกเลิกคำสั่ง', message:`ยกเลิก ${o?.orderNo}?`, confirmText:'ยกเลิก', danger:true })) return
      try {
        await updateDocData('vehicle_orders', btn.dataset.id, { status: 'cancelled' })
        const found = orders.find(x => x.id === btn.dataset.id)
        if (found) found.status = 'cancelled'
        showToast('ยกเลิกแล้ว', 'success'); updateStats(); applyFilter()
      } catch { showToast('เกิดข้อผิดพลาด','error') }
    }))
  }

  function openDetail(o) {
    if (!o) return
    const st = STATUS[o.status] || { label: escHtml(o.status), badge: 'primary' }
    const total = (o.unitCost || 0) * orderedQty(o)
    const nextSt = getNextStatus(o.status), canGet = ORDER_LIVE.includes(o.status)
    openModal({
      title: '🛒 ' + escHtml(o.orderNo), size: 'md',
      body: `
        <div style="display:flex;flex-direction:column;gap:14px">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span class="badge badge-${st.badge}" style="font-size:0.9rem">${st.label}</span>
            <span style="font-size:1.2rem;font-weight:700;color:var(--accent)">${formatCurrency(total)}</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${dRow('🚗','ยี่ห้อ/รุ่น', escHtml(o.brand)+' '+escHtml(o.model)+' '+escHtml(o.variant||''))}
            ${dRow('🎨','สี', escHtml(o.color||'-'))}
            ${dRow('🔢','จำนวน',`${orderedQty(o)} คัน${o.receivedQty && o.status !== 'arrived' ? ` · รับแล้ว ${receivedQty(o)} · ค้างรับ ${remainQty(o)}` : ''}`)}
            ${!seesCost() ? '' : dRow('💰','ต้นทุน/คัน',formatCurrency(o.unitCost))}
            ${dRow('🏭','ผู้ขาย', escHtml(o.supplier||'-'))}
            ${dRow('📅','วันรับคาด',formatDate(o.expectedDate))}
            ${dRow('🗓','วันที่สั่ง',formatDate(o.createdAt))}
          </div>
          ${o.notes ? `<div style="background:var(--surface-2);padding:10px 12px;border-radius:var(--radius-md);font-size:0.85rem">📝 ${escHtml(o.notes)}</div>` : ''}
          ${ORDER_LIVE.includes(o.status) ? '<div id="o-waiters" style="font-size:0.83rem;color:var(--text-muted)">👥 กำลังดูลูกค้าที่รอรถจากใบสั่งนี้…</div>' : ''}
          <div style="display:flex;gap:8px;flex-wrap:wrap">${canGet ? '<button class="btn btn-primary btn-sm" id="o-receive">📦 รับรถเข้าสต็อก</button>' : ''}${nextSt ? `<button class="btn btn-${canGet ? 'secondary' : 'primary'} btn-sm" id="o-advance">→ ${STATUS[nextSt]?.label ?? '-'}</button>` : ''}</div>
        </div>
      `,
      footer: `<button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">ปิด</button>
               <button class="btn btn-primary" id="o-edit-btn">✏️ แก้ไข</button>`
    })
    document.getElementById('o-edit-btn')?.addEventListener('click', () => { document.querySelector('.modal-overlay')?.remove(); openForm(o) })
    let waiters = []
    if (ORDER_LIVE.includes(o.status)) showWaiters(o).then(w => { waiters = w }).catch(() => document.getElementById('o-waiters')?.remove())
    document.getElementById('o-receive')?.addEventListener('click', () => { document.querySelector('.modal-overlay')?.remove(); openReceive(o) })
    document.getElementById('o-advance')?.addEventListener('click', async () => {
      if (!nextSt) return
      try {
        await updateDocData('vehicle_orders', o.id, { status: nextSt })
        o.status = nextSt
        showToast(`เปลี่ยนสถานะเป็น ${STATUS[nextSt]?.label ?? '-'}`, 'success')
        document.querySelector('.modal-overlay')?.remove()
        updateStats(); applyFilter()
      } catch { showToast('เกิดข้อผิดพลาด','error') }
    })
  }

  // (v1.0.1247) ลูกค้าที่จองรอและจะได้รถจากใบสั่งนี้ (จองก่อนได้ก่อน หลังหักรถว่าง/กำลังขนส่ง) — รถถึงแล้วโทรหาใคร
  async function showWaiters(o) {
    const [bks, vs] = await Promise.all([
      listDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 2000),
      listDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 1000),
    ])
    const list = bookingsForOrder({ bookings: bks, vehicles: vs, orders, today: todayBangkok() }, o.id)
    const el = document.getElementById('o-waiters')
    if (!el) return list
    if (!list.length) { el.textContent = '👥 ยังไม่มีลูกค้าที่จองรอรถจากใบสั่งนี้ (รถจากใบนี้ขายลูกค้าใหม่ได้)'; return list }
    el.style.color = ''
    el.innerHTML = `<div style="font-weight:600;margin-bottom:4px">👥 ลูกค้าที่จองรอรถจากใบสั่งนี้ ${list.length} คน (จองก่อนได้ก่อน)</div>` + list.slice(0, 10).map(b => `
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:3px 0;border-top:1px solid var(--border)">
        <span style="flex:1 1 140px;min-width:0">${escHtml(String(b.custName || '').trim() || 'ลูกค้า')}${b.salesName ? ` <span style="color:var(--text-muted)">· ${escHtml(b.salesName)}</span>` : ''}${b.bookingDate ? ` <span style="color:var(--text-muted)">· จอง ${formatDate(b.bookingDate)}</span>` : ''}</span>
        ${callLink(b.phone || b.custPhone, b.custName)}
        <button type="button" class="btn btn-xs btn-secondary o-open-bk" data-id="${__escA(b.id)}">เปิดใบจอง</button>
      </div>`).join('') + (list.length > 10 ? `<div style="color:var(--text-muted)">…และอีก ${list.length - 10} คน</div>` : '')
    el.querySelectorAll('.o-open-bk').forEach(btn => btn.addEventListener('click', () => { document.querySelector('.modal-overlay')?.remove(); navigate('/crm/bookings?id=' + encodeURIComponent(btn.dataset.id)) }))
    return list
  }

  function getNextStatus(s) {
    // "ถึงแล้ว" ไม่อยู่ในนี้ เพราะต้องผ่านปุ่มรับรถเข้าสต็อก ไม่งั้นรถไม่เข้าสต็อกจริง
    const flow = ['draft','ordered','confirmed','production','shipped']
    const i = flow.indexOf(s)
    return i >= 0 && i < flow.length - 1 ? flow[i + 1] : null
  }

  // (v1.0.3315) รับทีละกี่คันก็ได้ ใส่เลขตัวถังได้เลย · สร้างรถก่อนแล้วค่อยปรับใบสั่งตามจำนวนที่เข้าจริง
  async function openReceive(o) {
    const left = remainQty(o)
    const { el, close } = openModal({
      title: '📦 รับรถเข้าสต็อก', size: 'md',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div style="font-weight:700">${escHtml([carOf(o), o.variant, o.color && 'สี' + o.color].filter(Boolean).join(' '))}<div style="font-weight:400;font-size:0.85rem;color:var(--text-muted)">${escHtml(o.orderNo || '')} · ค้างรับ ${left} จาก ${orderedQty(o)} คัน</div></div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label" for="or-n">มาถึงกี่คัน</label><input class="input" type="number" id="or-n" min="1" max="${left}" value="${left}"></div>
          <div class="input-group"><label class="input-label" for="or-d">วันที่มาถึง</label><input class="input" type="date" id="or-d" value="${todayBangkok()}" max="${todayBangkok()}"></div>
        </div>
        <div class="input-group"><label class="input-label" for="or-y">ปีรถ (ค.ศ.)</label><input class="input" type="number" id="or-y" value="${todayBangkok().slice(0, 4)}"></div>
        <div class="input-group"><label class="input-label" for="or-v">เลขตัวถัง (บรรทัดละคัน เว้นไว้ก่อนได้)</label><textarea class="input" id="or-v" rows="${Math.min(6, Math.max(2, left))}" autocapitalize="characters" spellcheck="false"></textarea></div>
        <div style="font-size:0.8rem;color:var(--text-muted)">รถที่รับเข้ายังไม่มีราคาขาย ใส่ต่อได้ที่หน้าสต็อก</div>
        <div id="or-e" style="color:var(--danger);font-size:0.85rem"></div>
      </div>`,
      footer: '<button class="btn btn-secondary" id="or-c">ยกเลิก</button><button class="btn btn-primary" id="or-s">📦 รับเข้าสต็อก</button>',
    })
    el.querySelector('#or-c').addEventListener('click', close)
    el.querySelector('#or-s').addEventListener('click', async () => {
      const btn = el.querySelector('#or-s'), err = el.querySelector('#or-e'), live = orders.find(x => x.id === o.id) || o
      btn.disabled = true
      let stock
      try { stock = await listDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 3000) } catch { err.textContent = 'โหลดสต็อกไม่ได้ ลองใหม่อีกครั้ง'; btn.disabled = false; return }
      const n = Math.floor(Number(el.querySelector('#or-n').value) || 0), { vins, error } = checkReceive(live, n, el.querySelector('#or-v').value, stock)
      if (error || !ORDER_LIVE.includes(live.status)) { err.textContent = error || 'ใบนี้ถูกปิดไปแล้ว'; btn.disabled = false; return }
      let ok = 0
      try {
        for (let i = 0; i < n; i++) {
          await receiveToStock({ createDoc, updateDocData }, {
            brand: live.brand, model: live.model, variant: live.variant, color: live.color, vin: vins[i] || '', year: Number(el.querySelector('#or-y').value) || '',
            cost: live.unitCost || 0, arrivedDate: el.querySelector('#or-d').value || todayBangkok(), orderId: live.id, orderDate: toDateStr(live.createdAt), notes: `รับจากใบสั่ง ${live.orderNo || ''}`, companyId: live.companyId,
          }, { stock, today: todayBangkok(), companyId: myEffectiveCompanyId() })
          ok++
        }
      } catch { /* แจ้งด้านล่างตามจำนวนที่เข้าจริง */ }
      if (!ok) { err.textContent = 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง'; btn.disabled = false; return }
      const patch = afterReceive(live, ok)
      try { await updateDocData('vehicle_orders', live.id, patch); Object.assign(live, patch) }
      catch { close(); showToast(`รถเข้าสต็อกแล้ว ${ok} คัน แต่ใบสั่งยังไม่อัปเดต กรุณาแก้จำนวนในใบสั่ง`, 'warning'); return }
      close(); updateStats(); applyFilter()
      showToast(ok < n ? `รับเข้าได้ ${ok} จาก ${n} คัน กดรับส่วนที่เหลืออีกครั้ง` : `📦 รับเข้าสต็อกแล้ว ${ok} คัน${patch.status ? '' : ` ค้างรับอีก ${patch.qty} คัน`}`, ok < n ? 'warning' : 'success')
    })
  }

  function openForm(existing = null) {
    const isEdit = !!existing, opened = { ...existing } // ค่าตอนเปิดฟอร์ม
    // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
    // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
    const today = todayBangkok()
    const newOrderNo = genOrderNo()
    const { el, close } = openModal({
      title: isEdit ? '✏️ แก้ไขคำสั่งซื้อ' : '➕ สั่งรถใหม่', size: 'lg',
      body: `
        <div style="display:flex;flex-direction:column;gap:12px">
          ${isEdit ? '' : `<div class="input-group"><label class="input-label">เลขที่คำสั่ง</label><input class="input" id="of-no" value="${__escA(newOrderNo)}" readonly style="color:var(--text-muted)"></div>`}
          <div class="grid-2">
            <div class="input-group"><label class="input-label">ยี่ห้อ *</label><input class="input" id="of-brand" value="${escHtml(existing?.brand||'')}"></div>
            <div class="input-group"><label class="input-label">รุ่น *</label><input class="input" id="of-model" value="${escHtml(existing?.model||'')}"><span class="input-error" id="of-model-e"></span></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">รุ่นย่อย</label><input class="input" id="of-variant" value="${escHtml(existing?.variant||'')}"></div>
            <div class="input-group"><label class="input-label">สี</label><input class="input" id="of-color" value="${escHtml(existing?.color||'')}"></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">${existing?.receivedQty && existing.status !== 'arrived' ? `ค้างรับ (คัน) · รับแล้ว ${existing.receivedQty}` : 'จำนวน (คัน)'}</label><input class="input" type="number" id="of-qty" value="${__escA(existing?.qty||1)}" min="1"></div>
            <div class="input-group cost-only"><label class="input-label">ต้นทุน/คัน (บาท)</label><input class="input" type="number" id="of-cost" value="${__escA(existing?.unitCost||'')}"></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">ผู้ขาย</label><input class="input" id="of-sup" value="${escHtml(existing?.supplier||'')}"></div>
            <div class="input-group"><label class="input-label">วันรับคาด</label><input class="input" type="date" id="of-date" value="${escHtml(existing?.expectedDate||'')}"></div>
          </div>
          <div class="input-group"><label class="input-label">สถานะ</label>
            <select class="input" id="of-status">
              ${keepOpt(existing?.status, Object.keys(STATUS))}${Object.entries(STATUS).filter(([k]) => k !== 'arrived' || existing?.status === 'arrived').map(([k,v]) => `<option value="${__escA(k)}" ${existing?.status===k?'selected':''}>${v.label}</option>`).join('')}
            </select>
          </div>
          <div class="input-group"><label class="input-label">หมายเหตุ</label><input class="input" id="of-notes" value="${escHtml(existing?.notes||'')}"></div>
        </div>
      `,
      footer: `<button class="btn btn-secondary" id="ofc">ยกเลิก</button><button class="btn btn-primary" id="ofs">💾 บันทึก</button>`
    })
    el.querySelector('#ofc').addEventListener('click', close)
    el.querySelector('#ofs').addEventListener('click', async () => {
      const model = el.querySelector('#of-model').value.trim()
      if (!model) { el.querySelector('#of-model-e').textContent = 'กรุณาระบุ'; return }
      const btn = el.querySelector('#ofs'); btn.disabled = true; btn.innerHTML = '<span class="spinner spinner-sm"></span>'
      const data = {
        orderNo: isEdit ? existing.orderNo : (el.querySelector('#of-no')?.value || newOrderNo),
        brand: el.querySelector('#of-brand').value.trim(),
        model, variant: el.querySelector('#of-variant').value.trim(),
        color: el.querySelector('#of-color').value.trim(),
        qty: Number(el.querySelector('#of-qty').value) || 1,
        unitCost: Number(el.querySelector('#of-cost').value) || 0,
        supplier: el.querySelector('#of-sup').value.trim(),
        expectedDate: el.querySelector('#of-date').value,
        status: el.querySelector('#of-status').value,
        notes: el.querySelector('#of-notes').value.trim(),
        createdAt: existing?.createdAt || today,
      }
      if (existing?.receivedQty) data.orderedQty = existing.status === 'arrived' ? data.qty : data.qty + existing.receivedQty
      try {
        if (isEdit) { const patch = onlyChanged(data, opened); if (Object.keys(patch).length) await updateDocData('vehicle_orders', existing.id, patch); Object.assign(existing, patch) }
        else { const id = await createDoc('vehicle_orders', { ...data, companyId: myEffectiveCompanyId() }); orders.unshift({ ...data, id }) }
        showToast(isEdit ? 'แก้ไขแล้ว' : '✅ สั่งรถแล้ว', 'success')
        close(); updateStats(); applyFilter()
      } catch { showToast('บันทึกไม่สำเร็จ','error') }
    })
  }

  // ── Page HTML ─────────────────────
  container.innerHTML = `
    <div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact">
      <div class="page-header">
        <div>
          <div class="page-title">🛒 คำสั่งซื้อรถ</div>
          <div style="display:flex;gap:12px;align-items:center">
            <span class="page-subtitle" id="order-total">กำลังโหลด...</span>
            <span style="font-size:0.8rem;color:var(--accent)" id="order-value"></span>
          </div>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary btn-sm" id="order-import-btn">📂 นำเข้า Excel</button>
          <button class="btn btn-secondary btn-sm" id="order-export-btn">📥 ส่งออก</button>
          <button class="btn btn-primary" id="add-order-btn">+ สั่งรถใหม่</button>
        </div>
      </div>
      </section>

      <!-- Status Pills -->
      <div id="ord-pills" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">
        ${Object.entries(STATUS).map(([k,v]) => `
          <div class="card" style="padding:8px 14px;cursor:pointer;display:flex;align-items:center;gap:8px;flex-shrink:0">
            <span id="ostat-${k}" style="font-size:1.2rem;font-weight:700;color:var(--${v.badge})">0</span>
            <span style="font-size:0.78rem;color:var(--text-muted)">${v.label}</span>
          </div>
        `).join('')}
      </div>

      <!-- Filter -->
      <div id="ord-filter" class="card mb-4" style="padding:12px 16px">
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
          <div style="position:relative;flex:1;min-width:180px">
            <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--text-muted)">🔍</span>
            <input class="input" id="order-search" placeholder="ค้นหา เลขที่ ยี่ห้อ Supplier..." style="padding-left:32px">
          </div>
          <div class="chip-scroll" style="display:flex;gap:5px;flex-wrap:wrap;overflow-x:auto">
            <button class="btn btn-sm sf-ord btn-primary" data-sf="all">ทั้งหมด</button>
            ${Object.entries(STATUS).map(([k,v]) => `<button class="btn btn-sm sf-ord btn-secondary" data-sf="${k}">${v.label}</button>`).join('')}
          </div>
        </div>
      </div>
      <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:8px" id="orders-filtered"></div>
      <div id="orders-content">
        ${[...Array(4)].map(() => `<div class="skeleton" style="height:44px;border-radius:6px;margin-bottom:8px"></div>`).join('')}
      </div>
    </div>
  `

  document.getElementById('add-order-btn').addEventListener('click', () => openForm())
  document.getElementById('order-search').addEventListener('input', e => { search = e.target.value.toLowerCase(); applyFilter() })
  // (v1.0.1322) นำเข้าคำสั่งซื้อทั้งล็อตจาก Excel (หัวคอลัมน์เดียวกับปุ่มส่งออก) — เลขที่ซ้ำข้าม ไม่แก้ของเดิม
  document.getElementById('order-import-btn').addEventListener('click', () => {
    openImportModal({
      title: 'นำเข้าคำสั่งซื้อรถ',
      columns: ORDER_IMPORT_COLS,
      onImport: async rows => {
        let all = orders
        try { all = (await listAllDocs('vehicle_orders', companyScopeFilters(), 'createdAt', 'desc', 500)).filter(o => !o.deleted) } catch {}
        const plan = planOrderImport(rows, all, { today: todayBangkok(), newNo: () => genOrderNo() })
        let added = 0, failed = 0
        for (const doc of plan.creates) {
          try { await createDoc('vehicle_orders', { ...doc, companyId: myEffectiveCompanyId() }); added++ } catch { failed++ }
        }
        showToast(`นำเข้าคำสั่งซื้อ ${added} รายการ${plan.skipped.length ? ` · ข้าม ${plan.skipped.length}` : ''}${failed ? ` · พลาด ${failed}` : ''}`, failed ? 'warning' : 'success', 8000)
        if (plan.skipped.length) {
          openModal({
            title: `⚠️ ข้าม ${plan.skipped.length} แถว`, size: 'md',
            body: `<div class="table-wrap" style="max-height:320px;overflow:auto"><table><thead><tr><th>แถว</th><th>รถ</th><th>เหตุผล</th></tr></thead><tbody>
              ${plan.skipped.map(d => `<tr><td>${d.row}</td><td>${escHtml(d.name)}</td><td style="font-size:0.75rem">${escHtml(d.reason)}</td></tr>`).join('')}
              </tbody></table></div>`,
          })
        }
      },
    })
  })
  document.getElementById('order-export-btn').addEventListener('click', () => {
    // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
    // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
    exportToExcel(costRows(orders.map(o => ({ เลขที่:o.orderNo, ยี่ห้อ:o.brand, รุ่น:o.model, รุ่นย่อย:o.variant||"", สี:o.color, จำนวน:orderedQty(o), รับแล้ว:receivedQty(o), ต้นทุน:o.unitCost, มูลค่ารวม:(o.unitCost||0)*orderedQty(o), สถานะ:STATUS[o.status]?.label||o.status, วันรับคาด:formatDate(o.expectedDate), Supplier:o.supplier, หมายเหตุ:o.notes||"" }))), `orders-${todayBangkok()}.xlsx`, 'คำสั่งซื้อ')
  })
  document.querySelectorAll('.sf-ord').forEach(btn => btn.addEventListener('click', () => {
    statusFilter = btn.dataset.sf
    document.querySelectorAll('.sf-ord').forEach(b => b.className = `btn btn-sm sf-ord ${b.dataset.sf === statusFilter ? 'btn-primary' : 'btn-secondary'}`)
    applyFilter()
  }))

  return function cleanupVehicleOrders() { unsubOrders(); offCompanyFilter() }
}

function dRow(icon, label, value) {
  return `<div style="font-size:0.83rem;display:flex;gap:6px"><span>${icon}</span><span style="color:var(--text-muted);min-width:80px;flex-shrink:0">${label}</span><span style="color:var(--text-2)">${value}</span></div>`
}
