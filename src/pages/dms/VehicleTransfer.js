import { editBtn, bindEdit } from '../../utils/recordForm.js'
import { carOf } from '../../utils/carLabel.js'
/**
 * Vehicle Transfer — โอนรถระหว่างสาขา
 * Route: /dms/transfer
 */
import { formatDate, timeAgo, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listDocs, listLive, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'
import { myName } from '../../utils/myName.js'


const TRANSFER_STATUS = {
  pending:   { label: 'รออนุมัติ', color: 'warning' },
  approved:  { label: 'อนุมัติแล้ว', color: 'primary' },
  in_transit:{ label: 'กำลังขนส่ง', color: 'warning' },
  arrived:   { label: 'ถึงปลายทาง', color: 'success' },
  completed: { label: 'เสร็จสิ้น', color: 'success' },
  cancelled: { label: 'ยกเลิก', color: 'danger' },
}


const MOVE_FORM = {
  col: 'vehicle_transfers', nameOf: t => `${t.vehicleModel} ไป ${t.toBranch}`, keep: t => t.status === 'in_transit' ? 'รถออกเดินทางแล้ว ถ้าไม่ส่งแล้วกดยกเลิกการโอน' : '',
  actions: (t, reload) => [{ label: '✖ ยกเลิกการโอน', run: async () => { try { await updateDocData('vehicle_transfers', t.id, { status: 'cancelled' }); showToast('ยกเลิกแล้ว', 'success'); await reload() } catch { showToast('บันทึกไม่สำเร็จ', 'error') } } }],
  fields: [{ key: 'fromBranch', label: 'ต้นทาง', required: true }, { key: 'toBranch', label: 'ปลายทาง', required: true }, { key: 'vehiclePlate', label: 'ทะเบียน' }, { key: 'eta', label: 'คาดว่าถึง', type: 'date' }, { key: 'trackingNo', label: 'เลขติดตามหรือทะเบียนรถขนส่ง' }, { key: 'reason', label: 'เหตุผล', wide: true }],
  check: r => r.fromBranch === r.toBranch ? 'ต้นทางและปลายทางต้องต่างกัน' : '',
}

export default async function VehicleTransferPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let transfers = []
  let statusFilter = 'all'
  let loading = true

  async function loadData() {
    loading = true
    try { transfers = await listLive('vehicle_transfers', [], 'requestDate', 'desc', 200) } catch (e) { transfers = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = transfers.filter(t => statusFilter === 'all' || t.status === statusFilter)
    const inTransit = transfers.filter(t => t.status === 'in_transit').length
    const pending = transfers.filter(t => t.status === 'pending').length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🚛 โอนรถระหว่างสาขา</div>
            <div class="page-subtitle">ขอโอน อนุมัติ และติดตามจนรถถึง</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-transfer-btn">+ ขอโอนรถ</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('🚛 โอนทั้งหมด', transfers.length, 'primary')}
          ${kpi('⏳ รออนุมัติ', pending, pending > 0 ? 'warning' : 'secondary')}
          ${kpi('🚚 กำลังขนส่ง', inTransit, inTransit > 0 ? 'primary' : 'secondary')}
          ${kpi('✅ เสร็จสิ้น', transfers.filter(t=>t.status==='completed').length, 'success')}
        </div>

        <div style="display:flex;gap:4px;margin-bottom:12px;flex-wrap:wrap">
          <button class="btn btn-xs ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
          ${Object.entries(TRANSFER_STATUS).map(([k,v]) => `<button class="btn btn-xs ${statusFilter===k?'btn-'+v.color:'btn-secondary'} sf-btn" data-s="${k}">${v.label}</button>`).join('')}
        </div>

        <div style="display:flex;flex-direction:column;gap:10px">
          ${list.map(t => {
            const st = TRANSFER_STATUS[t.status]
            return `<div class="card" style="padding:14px;--tone:var(--${st?.color ?? 'secondary'})">
              <div style="display:flex;justify-content:space-between;margin-bottom:10px">
                <div>
                  <div style="font-weight:700">${escHtml(t.vehicleModel)}</div>
                  <div style="font-size:0.75rem;color:var(--text-muted)">${[t.vehiclePlate, t.color, t.vin && 'เลขถัง ' + t.vin].filter(Boolean).map(escHtml).join(' · ')}</div>
                </div>
                <span class="badge badge-${st?.color ?? 'secondary'}">${st?.label ?? '-'}</span>
              </div>

              <!-- Transfer route -->
              <div style="display:flex;align-items:center;gap:12px;padding:10px;background:var(--surface-2);border-radius:var(--radius-sm);margin-bottom:10px">
                <div style="text-align:center">
                  <div style="font-size:0.7rem;color:var(--text-muted)">ต้นทาง</div>
                  <div class="dash-h" style="font-weight:700;font-size:0.85rem"><span class="fx-chip fx-chip-sm">🏢</span> ${escHtml(t.fromBranch)}</div>
                </div>
                <div style="flex:1;text-align:center;font-size:1.2rem">→</div>
                <div style="text-align:center">
                  <div style="font-size:0.7rem;color:var(--text-muted)">ปลายทาง</div>
                  <div class="dash-h" style="font-weight:700;font-size:0.85rem"><span class="fx-chip fx-chip-sm">🏢</span> ${escHtml(t.toBranch)}</div>
                </div>
              </div>

              <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:10px">
                <div><div style="font-size:0.68rem;color:var(--text-muted)">ขอโดย</div><div style="font-size:0.82rem">${escHtml(t.requestedBy)}</div></div>
                <div><div style="font-size:0.68rem;color:var(--text-muted)">วันที่ขอ</div><div style="font-size:0.82rem">${formatDate(t.requestDate)}</div></div>
                ${t.eta ? `<div><div style="font-size:0.68rem;color:var(--text-muted)">คาดว่าถึง</div><div style="font-size:0.82rem;font-weight:700">${formatDate(t.eta)}</div></div>` : '<div></div>'}
              </div>

              <div style="display:flex;gap:6px">
                <button class="btn btn-xs btn-secondary view-btn" data-id="${escHtml(t.id)}">ดูรายละเอียด</button>
                ${['pending', 'approved', 'in_transit'].includes(t.status) ? editBtn(t.id) : ''}
                ${t.status === 'pending' ? `<button class="btn btn-xs btn-success approve-btn" data-id="${escHtml(t.id)}">✓ อนุมัติ</button>` : ''}
                ${t.status === 'approved' ? `<button class="btn btn-xs btn-primary transit-btn" data-id="${escHtml(t.id)}">🚚 เริ่มขนส่ง</button>` : ''}
                ${t.status === 'in_transit' ? `<button class="btn btn-xs btn-success arrived-btn" data-id="${escHtml(t.id)}">📍 ถึงปลายทาง</button>` : ''}
              </div>
            </div>`
          }).join('')}
          ${!list.length ? '<div class="empty-state"><div class="empty-state-icon">🚛</div><div class="empty-title">ไม่พบรายการโอน</div></div>' : ''}
        </div>
      </div>
    `

    container.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    document.getElementById('add-transfer-btn')?.addEventListener('click', openAddForm)
    bindEdit(container, MOVE_FORM, transfers, loadData)
    container.querySelectorAll('.view-btn').forEach(b => b.addEventListener('click', () => {
      const t = transfers.find(x => x.id === b.dataset.id); if (t) openDetail(t)
    }))
    container.querySelectorAll('.approve-btn').forEach(b => b.addEventListener('click', async () => {
      const t = transfers.find(x => x.id === b.dataset.id)
      if (!t) return
      try { await updateDocData('vehicle_transfers', t.id, { status: 'approved', approvedBy: myName() }); showToast('✅ อนุมัติโอนรถแล้ว', 'success'); await loadData() }
      catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.transit-btn').forEach(b => b.addEventListener('click', async () => {
      const t = transfers.find(x => x.id === b.dataset.id)
      if (!t) return
      // (v1.0.1106) เดิมสุ่มเลขพัสดุ "TH…" ขึ้นมาเอง (ไม่ใช่เลขจริง) — ให้กรอกเลขจริงได้ (ไม่บังคับ) และเลือกวันถึงโดยประมาณ
      openModal({
        title: '🚚 เริ่มขนส่งรถ',
        size: 'sm',
        body: `<div style="display:grid;gap:10px">
          <div class="input-group"><label class="input-label">เลขติดตาม / ทะเบียนรถขนส่ง (ถ้ามี)</label><input class="input" id="tr-no" autocomplete="off"></div>
          <div class="input-group"><label class="input-label">คาดว่าถึงวันที่</label><input class="input" id="tr-eta" type="date" value="${addDays(2)}"></div>
        </div>`,
        async onConfirm() {
          const no = document.getElementById('tr-no')?.value?.trim() || null
          const eta = document.getElementById('tr-eta')?.value || addDays(2)
          try {
            await updateDocData('vehicle_transfers', t.id, { status: 'in_transit', transferDate: addDays(0), eta, trackingNo: no })
            showToast('🚚 เริ่มขนส่งแล้ว', 'success')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        }
      })
    }))
    container.querySelectorAll('.arrived-btn').forEach(b => b.addEventListener('click', async () => {
      const t = transfers.find(x => x.id === b.dataset.id)
      if (!t) return
      try {
        await updateDocData('vehicle_transfers', t.id, { status: 'completed' })
        // เดิม completing a transfer ไม่เคยอัปเดตตำแหน่งรถจริงใน 'vehicles' เลย — รถจะยังโชว์ location เดิม
        // (สาขาต้นทาง) ทั้งที่ระบบโอนบอกว่าเสร็จแล้ว ทำให้สต็อกจริงกับสถานะโอนไม่ตรงกัน
        if (t.vehicleId) {
          try { await updateDocData('vehicles', t.vehicleId, { location: t.toBranch }) } catch (e) { showToast('⚠️ อัปเดตตำแหน่งรถในสต็อกไม่สำเร็จ', 'warning') }
        }
        showToast('📍 บันทึกถึงปลายทางแล้ว!', 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
  }

  function openDetail(t) {
    const st = TRANSFER_STATUS[t.status]
    openModal({
      title: `🚛 ${escHtml(t.vehicleModel)}`,
      size: 'md',
      body: `
        <div style="margin-bottom:10px"><span class="badge badge-${st?.color ?? 'secondary'}">${st?.label ?? '-'}</span></div>
        ${row('รถ', t.vehicleModel + ' ' + t.color)}
        ${row('ทะเบียน', t.vehiclePlate)}
        ${row('ต้นทาง', t.fromBranch)}
        ${row('ปลายทาง', t.toBranch)}
        ${row('ขอโดย', t.requestedBy)}
        ${t.approvedBy ? row('อนุมัติโดย', t.approvedBy) : ''}
        ${row('เหตุผล', t.reason)}
        ${t.trackingNo ? row('เลขติดตาม', t.trackingNo) : ''}
        ${t.eta ? row('คาดว่าถึง', formatDate(t.eta)) : ''}
      `
    })
  }

  async function openAddForm() {
    // เดิมฟอร์มนี้ให้พิมพ์ทะเบียน/รุ่นเป็น free text เอง ไม่ได้เลือกรถจริงจากสต็อกเลย และ vin/color ถูก
    // เซ็ตเป็นสตริงว่างตายตัวเสมอ — แก้ให้ต้องเลือกรถจริงจาก 'vehicles' เท่านั้น ดึง vin/color จริงมาเก็บ
    let realVehicles = []
    try { realVehicles = (await listDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 300)).filter(v => !v.deleted) } catch (e) { realVehicles = [] }
    // (v1.0.3266) สถานที่จริงของร้าน: สาขาที่ตั้งไว้ + ที่จอดในสต็อก + ที่เคยโอน (เดิมเป็นชื่อสาขาสมมติ)
    const branches = (await listDocs('branches', [], 'name', 'asc', 200).catch(() => [])).filter(b => !b.deleted)
    const places = [...new Set([...branches.map(b => b.name), ...realVehicles.map(v => v.location || v.branch), ...transfers.flatMap(t => [t.fromBranch, t.toBranch])].map(x => String(x || '').trim()).filter(Boolean))]
    openModal({
      title: '+ ขอโอนรถ',
      size: 'md',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="input-group" style="grid-column:1/-1"><label class="input-label">เลือกรถจากสต็อกจริง *</label>
            <select class="input" id="tf-vehicle">
              <option value="">— เลือกรถ —</option>
              ${realVehicles.map(v => `<option value="${escHtml(v.id)}">${escHtml(carOf(v, true))} · ${escHtml(v.color||'')} · VIN ${escHtml((v.vin||'').slice(-6)||'-')} · อยู่ที่ ${escHtml(v.location||'-')}</option>`).join('')}
            </select>
          </div>
          <div class="input-group"><label class="input-label">ทะเบียน (ถ้ามี)</label><input class="input" id="tf-plate" placeholder="กก 1234"></div>
          <div class="input-group"><label class="input-label">ต้นทาง</label>
            <input class="input" id="tf-from" list="tf-places" placeholder="เช่น โชว์รูม" autocomplete="off">
            <datalist id="tf-places">${places.map(b => `<option value="${escHtml(b)}"></option>`).join('')}</datalist>
          </div>
          <div class="input-group"><label class="input-label">ปลายทาง</label>
            <input class="input" id="tf-to" list="tf-places" placeholder="ปลายทาง" autocomplete="off">
          </div>
          <div class="input-group" style="grid-column:1/-1"><label class="input-label">เหตุผล</label><input class="input" id="tf-reason" placeholder="เหตุผลที่ขอโอน"></div>
        </div>
      `,
      async onConfirm() {
        const vehicleId = document.getElementById('tf-vehicle')?.value
        const vehicle = realVehicles.find(v => v.id === vehicleId)
        if (!vehicle) { showToast('❗ กรุณาเลือกรถจากสต็อกจริง', 'error'); return false }
        const from = document.getElementById('tf-from')?.value?.trim()
        const to = document.getElementById('tf-to')?.value?.trim()
        if (!from || !to) { showToast('❗ ใส่ต้นทางและปลายทาง', 'error'); return false }
        if (from === to) { showToast('❗ ต้นทางและปลายทางต้องต่างกัน', 'error'); return false }
        try {
          await createDoc('vehicle_transfers', {
            vehicleId: vehicle.id,
            vehiclePlate: document.getElementById('tf-plate')?.value?.trim() || '',
            vehicleModel: carOf(vehicle, true),
            color: vehicle.color || '', vin: vehicle.vin || '',
            fromBranch: from, toBranch: to, requestedBy: myName(),
            approvedBy: null, status: 'pending', requestDate: addDays(0),
            transferDate: null, eta: null, reason: document.getElementById('tf-reason')?.value||'', trackingNo: null
          })
          showToast('✅ ส่งคำขอโอนรถแล้ว!', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  await loadData()
}

function row(l, v) { return `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:0.83rem"><span style="color:var(--text-muted)">${l}</span><span>${escHtml(String(v ?? ''))}</span></div>` }
