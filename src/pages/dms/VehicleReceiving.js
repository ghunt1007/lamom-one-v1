import { seesCost, costRows } from '../../utils/costView.js'
import { carOf } from '../../utils/carLabel.js'
/**
 * Vehicle Receiving — รับรถเข้าสต็อก (จากคำสั่งซื้อ)
 * Route: /dms/receiving
 */
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { createDoc, updateDocData, seedDemoData, listLive } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'
import { editBtn, bindEdit, openRecord } from '../../utils/recordForm.js'
import { receiveToStock } from '../../utils/stockIn.js'

const RECV_STATUS = {
  transit:  { label: 'อยู่ระหว่างขนส่ง', color: 'primary' },
  arrived:  { label: 'ถึงโชว์รูมแล้ว', color: 'warning' },
  inspecting:{ label: 'กำลัง PDI', color: 'primary' },
  stocked:  { label: 'รับเข้าสต็อกแล้ว', color: 'success' },
  rejected: { label: 'ปฏิเสธรับ', color: 'danger' },
}

const RECV_FORM = {
  icon: '📦', addText: 'บันทึกรถรับเข้าใหม่', editText: 'แก้รถรับเข้า', col: 'vehicle_receiving', scoped: true, nameOf: r => carOf(r),
  fields: [
    { key: 'brand', label: 'ยี่ห้อ', required: true, suggest: [] },
    { key: 'model', label: 'รุ่น', required: true, suggest: [] },
    { key: 'variant', label: 'รุ่นย่อย' },
    { key: 'color', label: 'สี', suggest: [] },
    { key: 'year', label: 'ปีรถ (ค.ศ.)', type: 'number' },
    { key: 'vin', label: 'เลขตัวถัง' },
    { key: 'cost', label: 'ต้นทุน (บาท)', type: 'number', cls: 'cost-only' },
    { key: 'eta', label: 'วันที่คาดว่าจะถึง', type: 'date' },
    { key: 'supplier', label: 'ผู้ส่งรถ', suggest: [] },
    { key: 'branch', label: 'สาขา', suggest: [] },
  ],
  extra: { orderId: '', status: 'transit', arrivedDate: null, stockedDate: null, pdiStatus: 'pending', checklist: { exterior: false, interior: false, mechanical: false, documents: false, keys: false } },
  defaults: () => ({ eta: addDays(7) }),
  toSave: row => ({ ...row, cost: row.cost || 0 }),
}

export default async function VehicleReceivingPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let statusFilter = 'all'
  let vehicles = []
  let loading = true

  function filtered() {
    return vehicles.filter(v => statusFilter === 'all' || v.status === statusFilter)
      .sort((a, b) => (b.eta || b.id).localeCompare(a.eta || a.id))
  }

  const today = addDays(0)

  async function loadData() {
    loading = true
    try { vehicles = await listLive('vehicle_receiving', companyScopeFilters(), 'eta', 'asc', 200) } catch (e) { vehicles = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = filtered()
    const transit = vehicles.filter(v => v.status === 'transit').length
    const arrived = vehicles.filter(v => v.status === 'arrived').length
    const stocked = vehicles.filter(v => v.status === 'stocked').length
    const overdue = vehicles.filter(v => v.status === 'transit' && v.eta && v.eta < today).length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📦 รับรถเข้าสต็อก</div>
            <div class="page-subtitle">ติดตามรถระหว่างขนส่ง ตรวจรับ แล้วเข้าสต็อก</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="export-btn">📥 ส่งออก</button>
            <button class="btn btn-primary" id="add-btn">+ บันทึกรับรถ</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('🚚 กำลังขนส่ง', transit, 'primary')}
          ${kpi('🏠 ถึงโชว์รูม', arrived, 'warning')}
          ${kpi('✅ รับเข้าสต็อก', stocked, 'success')}
          ${kpi('❗ เกิน ETA', overdue, overdue > 0 ? 'danger' : 'secondary')}
        </div>

        <div style="display:flex;gap:4px;margin-bottom:12px">
          <button class="btn btn-sm ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
          ${Object.entries(RECV_STATUS).map(([k,v]) => `<button class="btn btn-sm ${statusFilter===k?'btn-'+v.color:'btn-secondary'} sf-btn" data-s="${k}">${v.label}</button>`).join('')}
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px, 100%),1fr));gap:12px">
          ${list.map(v => renderVehicleCard(v)).join('')}
          ${!list.length ? `<div class="empty-state" style="grid-column:1/-1"><div class="empty-state-icon">📦</div><div class="empty-title">ไม่พบรายการ</div></div>` : ''}
        </div>
      </div>
    `

    container.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    document.getElementById('add-btn')?.addEventListener('click', () => openRecord(RECV_FORM, null, { rows: vehicles, reload: loadData }))
    bindEdit(container, RECV_FORM, vehicles, loadData)
    document.getElementById('export-btn')?.addEventListener('click', () => {
      exportToExcel(costRows(vehicles.map(v => ({ ID: v.id, รุ่น: carOf(v), สี: v.color, VIN: v.vin, ต้นทุน: v.cost, สถานะ: RECV_STATUS[v.status]?.label, ETA: v.eta, รับเข้า: v.stockedDate||'-' }))), 'vehicle_receiving')
    })
    container.querySelectorAll('.open-rv-btn').forEach(b => b.addEventListener('click', () => {
      const v = vehicles.find(x => x.id === b.dataset.id); if (v) openVehicleDetail(v)
    }))
    container.querySelectorAll('.pdi-btn').forEach(b => b.addEventListener('click', () => {
      const v = vehicles.find(x => x.id === b.dataset.id); if (v) openPDIModal(v)
    }))
    container.querySelectorAll('.arrived-btn').forEach(b => b.addEventListener('click', async () => {
      const v = vehicles.find(x => x.id === b.dataset.id)
      if (!v) return
      try {
        await updateDocData('vehicle_receiving', v.id, { status: 'arrived', arrivedDate: today })
        showToast(`✅ ${carOf(v)} ถึงโชว์รูมแล้ว!`, 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
  }

  function renderVehicleCard(v) {
    const st = RECV_STATUS[v.status]
    const isOverdue = v.status === 'transit' && v.eta && v.eta < today
    const checkCount = Object.values(v.checklist || {}).filter(Boolean).length
    const checkTotal = Object.keys(v.checklist).length
    return `<div class="card" style="padding:14px;--tone:var(--${st?.color ?? 'secondary'})">
      <div style="display:flex;justify-content:space-between;margin-bottom:8px">
        <div>
          <div style="font-weight:700;font-size:0.9rem">${escHtml(carOf(v))}</div>
          <div style="font-size:0.75rem;color:var(--text-muted)">${escHtml([v.variant, v.color, v.year].filter(Boolean).join(' · '))}</div>
        </div>
        <span class="badge badge-${st?.color ?? 'secondary'}">${st?.label ?? '-'}</span>
      </div>
      <div style="font-family:monospace;font-size:0.75rem;color:var(--text-muted);margin-bottom:8px">${escHtml(v.vin)}</div>
      <div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:8px">
        <span class="cost-only">💰 ต้นทุน: <strong>${v.cost ? formatCurrency(v.cost) : 'ยังไม่ได้ใส่'}</strong></span>
        ${v.branch ? `<span>🏢 ${escHtml(v.branch)}</span>` : ''}
      </div>
      ${v.damage?.length && v.status !== 'stocked' ? `<div style="font-size:0.78rem;color:var(--danger);margin-bottom:6px;overflow-wrap:anywhere">⚠️ ${escHtml(v.damage.join(', '))}</div>` : ''}
      ${v.status === 'transit' ? `<div style="font-size:0.78rem;color:${isOverdue?'var(--danger)':'var(--text-muted)'}">🚚 คาดว่าถึง ${formatDate(v.eta)} ${isOverdue?'(เกินกำหนด!)':''}</div>` : ''}
      ${v.status !== 'transit' && v.status !== 'stocked' ? `
        <div style="margin-bottom:8px">
          <div style="font-size:0.73rem;color:var(--text-muted);margin-bottom:3px">PDI Checklist ${checkCount}/${checkTotal}</div>
          <div style="background:var(--surface-2);border-radius:3px;height:5px">
            <div style="width:${Math.round(checkCount/checkTotal*100)}%;background:${checkCount===checkTotal?'var(--success)':'var(--primary)'};height:5px;border-radius:3px"></div>
          </div>
        </div>
      ` : ''}
      <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
        <button class="btn btn-xs btn-secondary open-rv-btn" data-id="${v.id}">ดู</button>
        ${v.status === 'transit' ? `<button class="btn btn-xs btn-warning arrived-btn" data-id="${v.id}">📦 รับถึงแล้ว</button>` : ''}
        ${v.status === 'arrived' ? `<button class="btn btn-xs btn-primary pdi-btn" data-id="${v.id}">🔍 ทำ PDI</button>` : ''}
        ${v.status === 'inspecting' ? `<button class="btn btn-xs btn-primary pdi-btn" data-id="${v.id}">📋 ต่อ PDI</button>` : ''}
        ${v.status !== 'stocked' ? editBtn(v.id) : ''}
      </div>
    </div>`
  }

  function openPDIModal(v) {
    const checkItems = [['exterior','🚗 สภาพภายนอก'],['interior','🪑 ภายในห้องโดยสาร'],['mechanical','⚙️ ระบบเครื่องยนต์/EV'],['documents','📄 เอกสาร'],['keys','🔑 กุญแจ/อุปกรณ์']]
    openModal({
      title: '🔍 PDI — ' + escHtml(v.brand) + ' ' + escHtml(v.model),
      size: 'md',
      body: `
        <div style="padding:10px;background:var(--surface-2);border-radius:var(--radius-sm);font-size:0.82rem;margin-bottom:12px">
          <strong>${escHtml(carOf(v, true))}</strong> · ${escHtml(v.color)} · ${escHtml(v.vin)}
        </div>
        ${v.damage?.length ? `<div style="padding:10px;background:var(--danger-dim);border-radius:var(--radius-sm);font-size:0.82rem;margin-bottom:12px;overflow-wrap:anywhere">⚠️ รอย/ของขาดจากใบส่งรถ: ${escHtml(v.damage.join(', '))}</div>` : ''}
        <div style="font-size:0.8rem;font-weight:700;margin-bottom:8px">ตรวจสอบรายการ</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          ${checkItems.map(([key, label]) => `
            <label style="display:flex;align-items:center;gap:8px;padding:8px 10px;background:var(--surface-2);border-radius:var(--radius-sm);cursor:pointer">
              <input type="checkbox" class="pdi-check" data-k="${key}" ${v.checklist[key]?'checked':''} style="width:15px;height:15px">
              <span style="font-size:0.82rem">${label}</span>
            </label>
          `).join('')}
        </div>
      `,
      confirmLabel: '✅ บันทึก PDI',
      confirmClass: 'btn-primary',
      async onConfirm() {
        const checklist = { ...v.checklist }
        checkItems.forEach(([key]) => {
          checklist[key] = !!document.querySelector(`.modal .pdi-check[data-k="${key}"]`)?.checked
        })
        const allPassed = Object.values(checklist).every(Boolean)
        try {
          if (allPassed) {
            // (v1.0.3296) เข้าสต็อกให้สำเร็จก่อนค่อยปิดรายการ (เดิมปิดก่อน ถ้าสร้างรถไม่สำเร็จ รถหายไปเงียบๆ)
            const stock = await listLive('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 3000).catch(() => [])
            const r = await receiveToStock({ createDoc, updateDocData }, v, { stock, today, companyId: myEffectiveCompanyId() })
            await updateDocData('vehicle_receiving', v.id, { checklist, status: 'stocked', stockedDate: today, pdiStatus: 'passed', vehicleId: r.id })
            showToast(r.merged ? `✅ ผ่านการตรวจ ${carOf(v)} มีในสต็อกอยู่แล้ว เติมข้อมูลให้คันเดิม` : `✅ ผ่านการตรวจ รับ ${carOf(v)} เข้าสต็อกแล้ว`, 'success')
          } else {
            await updateDocData('vehicle_receiving', v.id, { checklist, status: 'inspecting', pdiStatus: 'in_progress' })
            showToast('📋 บันทึก PDI บางส่วน', 'warning')
          }
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  function openVehicleDetail(v) {
    const st = RECV_STATUS[v.status]
    openModal({
      title: '📦 ' + escHtml(v.brand) + ' ' + escHtml(v.model),
      size: 'md',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          <div>
            ${row('รุ่น', escHtml(v.brand)+' '+escHtml(v.model)+' '+escHtml(v.variant))}${row('สี', escHtml(v.color))}${row('ปีรถ', escHtml(v.year || '-'))}${row('VIN', `<span style="font-family:monospace;font-size:0.78rem">${escHtml(v.vin)}</span>`)}
          </div>
          <div>
            ${!seesCost() ? '' : row('ต้นทุน', `<strong style="color:var(--success)">${formatCurrency(v.cost)}</strong>`)}${row('ซัพพลายเออร์', escHtml(v.supplier))}${row('ETA', v.eta ? formatDate(v.eta) : '-')}${row('ถึงวันที่', v.arrivedDate ? formatDate(v.arrivedDate) : '-')}${row('รับเข้า', v.stockedDate ? formatDate(v.stockedDate) : '-')}
          </div>
        </div>
        <div style="margin-top:12px">${row('สถานะ', `<span class="badge badge-${st?.color ?? 'secondary'}">${st?.label ?? '-'}</span>`)}</div>
        <div style="margin-top:12px;font-size:0.78rem;font-weight:700;margin-bottom:8px">✅ เช็กลิสต์ PDI</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px">
          ${Object.entries(v.checklist).map(([k,val]) => `<div style="display:flex;align-items:center;gap:6px;padding:5px 8px;background:var(--surface-2);border-radius:var(--radius-sm);font-size:0.8rem">
            <span>${val ? '✅' : '⬜'}</span><span style="${!val?'color:var(--text-muted)':''}">PDI ${k}</span>
          </div>`).join('')}
        </div>
      `
    })
  }

  await loadData()
}

function row(l, v) { return `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--border);font-size:0.82rem"><span style="color:var(--text-muted)">${l}</span><span>${v}</span></div>` }
