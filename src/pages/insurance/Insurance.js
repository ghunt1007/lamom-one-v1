import { listInsurance, updateInsurance } from '../../utils/insuranceLoad.js'
import { deletedToast } from '../../utils/undoDelete.js'
import { insuranceWrite, unifyRow } from '../../utils/insuranceAll.js'
import { attachCustomerPicker } from '../../utils/customerPickUi.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { keepOpt } from '../../utils/keepOpt.js'
import { carOf } from '../../utils/carLabel.js'
import { listDocs, createDoc, softDelete, seedDemoData } from '../../core/db.js'
import { showToast } from '../../core/store.js'
import { formatDate, formatCurrency, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { exportToExcel } from '../../utils/importExport.js'
import { getInsurers, getInsuranceTypes } from '../../data/masterData.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'

const INS_STATUS = {
  active:   { label: '✅ คุ้มครองอยู่',  badge: 'success' },
  expiring: { label: '⚠️ ใกล้หมดอายุ', badge: 'warning' },
  expired:  { label: '❌ หมดอายุแล้ว',  badge: 'danger'  },
  renewed:  { label: '🔁 มีเล่มใหม่แล้ว', badge: 'primary' },
  cancelled:{ label: '🚫 ยกเลิก',        badge: 'primary' },
}

// สถานะคิดจากวันสิ้นสุดเสมอ (เดิมที่บันทึกไว้ว่า "ใกล้หมด" จะค้างแบบนั้นตลอดแม้หมดอายุไปแล้ว) · วันสุดท้ายยังคุ้มครองอยู่
export function policyStatus(p, today = todayBangkok()) {
  if (p.status === 'cancelled') return 'cancelled'
  const end = String(p.endDate || '').slice(0, 10)
  if (!end) return p.status || 'active'
  if (end < today) return 'expired'
  return (Date.parse(end) - Date.parse(today)) / 864e5 <= 30 ? 'expiring' : 'active'
}

export default async function InsurancePage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  // เรียกสดทุกครั้งที่ render หน้านี้ (เหมือนหน้าอื่นๆ) — ไม่ใช่ module scope ตอน import
  // เพื่อให้ได้ค่าที่โหลดจาก Firestore ผ่าน loadMasterData() ใน main.js แล้วจริง ไม่ใช่ DEFAULTS ตอน import
  const INSURERS = getInsurers()
  const INS_TYPES = getInsuranceTypes()

  let policies = []
  let filtered = []
  let statusFilter = 'all'
  let search = ''

  async function loadData() {
    try { policies = (await listInsurance({ withOld: true })).sort((a, b) => a.endDate.localeCompare(b.endDate)) } catch {}
    // Auto-calculate status by date
    policies.forEach(p => { p.status = p.superseded ? 'renewed' : policyStatus(p) })
    updateStats(); applyFilter()
  }

  function updateStats() {
    const counts = { active: 0, expiring: 0, expired: 0, renewed: 0, cancelled: 0 }
    policies.forEach(p => { if (counts[p.status] !== undefined) counts[p.status]++ })
    Object.entries(counts).forEach(([k, v]) => {
      const el = document.getElementById(`is-${k}`); if (el) el.textContent = v
    })
    const totalPrem = policies.filter(p => p.status === 'active' || p.status === 'expiring').reduce((s, p) => s + (p.premium||0), 0)
    const totalComm = policies.filter(p => p.status === 'active' || p.status === 'expiring').reduce((s, p) => s + (p.commission||0), 0)
    const premEl = document.getElementById('ins-total-prem'); if (premEl) premEl.textContent = `เบี้ยรวม: ${formatCurrency(totalPrem)}`
    const commEl = document.getElementById('ins-total-comm'); if (commEl) commEl.textContent = `ค่าคอมรวม: ${formatCurrency(totalComm)}`
    const totEl = document.getElementById('ins-total'); if (totEl) totEl.textContent = `${policies.length} กรมธรรม์`
  }

  function applyFilter() {
    filtered = policies.filter(p => {
      const ss = statusFilter === 'all' || p.status === statusFilter
      const qs = !search || `${p.policyNo || ''} ${p.custName} ${p.brand} ${p.model} ${p.plate} ${p.insurer}`.toLowerCase().includes(search)
      return ss && qs
    })
    renderTable()
  }

  function renderTable() {
    const wrap = document.getElementById('ins-content')
    if (!wrap) return

    if (!filtered.length) {
      wrap.innerHTML = `<div class="empty-state" style="padding:48px"><div class="empty-icon">🛡</div><div class="empty-title">ไม่พบกรมธรรม์</div></div>`
      return
    }

    wrap.innerHTML = `<div class="table-wrap">
      <table data-cards>
        <thead><tr>
          <th>เลขกรมธรรม์</th><th>ลูกค้า</th><th>รถ/ทะเบียน</th><th>บริษัทประกัน</th>
          <th>ประเภท</th><th>เบี้ยประกัน</th><th>ค่าคอม</th><th>สิ้นสุด</th><th>สถานะ</th><th></th>
        </tr></thead>
        <tbody>${filtered.map(p => tableRow(p)).join('')}</tbody>
      </table>
    </div>`

    document.querySelectorAll('.ins-row').forEach(row => {
      row.addEventListener('click', e => {
        if (e.target.closest('.renew-btn,.edit-ins')) return
        openDetail(policies.find(x => x.id === row.dataset.id))
      })
    })
    document.querySelectorAll('.renew-btn').forEach(btn => btn.addEventListener('click', async e => {
      e.stopPropagation()
      const p = policies.find(x => x.id === btn.dataset.id)
      if (!p) return
      openRenewForm(p)
    }))
    document.querySelectorAll('.edit-ins').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation(); openForm(policies.find(x => x.id === btn.dataset.id))
    }))
  }

  function tableRow(p) {
    const st = INS_STATUS[p.status] || INS_STATUS.active
    const daysLeft = Math.ceil((new Date(p.endDate) - new Date()) / 86400000)
    return `
      <tr class="ins-row" data-id="${p.id}" style="cursor:pointer">
        <td><span style="font-weight:600;color:var(--primary);font-size:0.85rem">${escHtml(p.policyNo || 'รอเลขกรมธรรม์')}</span></td>
        <td style="font-weight:600">${escHtml(p.custName)}</td>
        <td>
          <div style="font-size:0.85rem">${escHtml(carOf(p))}</div>
          <div style="font-size:0.72rem;color:var(--text-muted)">${escHtml(p.plate||'')}</div>
        </td>
        <td style="font-size:0.82rem;color:var(--text-2)">${escHtml(p.insurer)}</td>
        <td><span class="badge badge-primary">${escHtml(p.typeTh || p.type)}</span></td>
        <td style="font-weight:600;color:var(--accent)">${formatCurrency(p.premium)}</td>
        <td style="color:var(--success)">${formatCurrency(p.commission)}</td>
        <td style="font-size:0.8rem;${p.status==='expiring'?'color:var(--warning);font-weight:600':p.status==='expired'?'color:var(--danger);font-weight:600':'color:var(--text-2)'}">
          ${formatDate(p.endDate)}
          ${daysLeft <= 30 && daysLeft > 0 ? `<div style="font-size:0.7rem">⚠️ เหลือ ${daysLeft} วัน</div>` : ''}
          ${daysLeft <= 0 ? `<div style="font-size:0.7rem">หมดแล้ว ${Math.abs(daysLeft)} วัน</div>` : ''}
        </td>
        <td><span class="badge badge-${st.badge}">${st.label}</span></td>
        <td>
          <div style="display:flex;gap:3px">
            ${!['active', 'renewed'].includes(p.status) ? `<button class="btn btn-success btn-sm renew-btn" data-id="${p.id}">🔄 ต่อ</button>` : ''}
            <button class="btn btn-ghost btn-sm edit-ins" data-id="${p.id}">✏️</button>
          </div>
        </td>
      </tr>`
  }

  function openDetail(p) {
    if (!p) return
    const st = INS_STATUS[p.status] || INS_STATUS.active
    const daysLeft = Math.ceil((new Date(p.endDate) - new Date()) / 86400000)
    openModal({
      title: '🛡 ' + escHtml(p.policyNo || p.custName || ''), size: 'md',
      body: `
        <div style="display:flex;flex-direction:column;gap:10px">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span class="badge badge-${st.badge}" style="font-size:0.9rem">${st.label}</span>
            <span style="font-size:1.2rem;font-weight:700;color:var(--accent)">${formatCurrency(p.premium)}</span>
          </div>
          ${dRow('👤','ลูกค้า',escHtml(p.custName))}
          ${dRow('🚗','รถ',escHtml(p.brand)+' '+escHtml(p.model))}
          ${dRow('🔢','ทะเบียน',escHtml(p.plate||'-'))}
          ${dRow('🏢','บริษัทประกัน',escHtml(p.insurer))}
          ${dRow('📋','ประเภท',escHtml(p.typeTh || p.type || ''))}
          ${dRow('📅','เริ่มต้น',formatDate(p.startDate))}
          ${dRow('📅','สิ้นสุด',`${formatDate(p.endDate)} ${daysLeft > 0 ? `(เหลือ ${daysLeft} วัน)` : '(หมดแล้ว)'}`)}
          ${dRow('💰','เบี้ยประกัน',formatCurrency(p.premium))}
          ${dRow('🏆','ค่าคอม',formatCurrency(p.commission))}
          ${dRow('🎯','เซลส์',escHtml(p.salesName||'-'))}
        </div>
      `,
      footer: `<button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">ปิด</button>
               ${!['active', 'renewed'].includes(p.status) ? `<button class="btn btn-success" id="ins-renew">🔄 ต่ออายุ</button>` : ''}
               <button class="btn btn-danger" id="ins-del">🗑 ลบ</button><button class="btn btn-primary" id="ins-edit">✏️ แก้ไข</button>`
    })
    document.getElementById('ins-renew')?.addEventListener('click', () => { document.querySelector('.modal-overlay')?.remove(); openRenewForm(p) })
    document.getElementById('ins-del')?.addEventListener('click', async () => {
      if (!await confirmDialog({ title: '🗑 ลบกรมธรรม์', message: `ลบกรมธรรม์ของ "${escHtml(p.custName)}"${p.plate ? ` ทะเบียน ${escHtml(p.plate)}` : ''}?`, confirmText: 'ลบ', danger: true })) return
      try { await softDelete(p._col, p.id) } catch { showToast('ลบไม่สำเร็จ', 'error'); return }
      document.querySelector('.modal-overlay')?.remove()
      policies = policies.filter(x => x !== p); updateStats(); applyFilter(); deletedToast(p._col, p.id, () => { policies.push(p); updateStats(); applyFilter() })
    })
    document.getElementById('ins-edit')?.addEventListener('click', () => { document.querySelector('.modal-overlay')?.remove(); openForm(p) })
  }

  function openRenewForm(p) {
    // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
    // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
    // เป็นจุดตั้งต้นเสมอ แล้วบวก/ลบด้วย UTC methods (ไม่ผูกกับ timezone ของเครื่อง/เบราว์เซอร์ผู้ใช้)
    const newStart = new Date(p.endDate > todayBangkok() ? p.endDate : todayBangkok())
    const newEnd = new Date(newStart); newEnd.setUTCFullYear(newEnd.getUTCFullYear() + 1)
    const { el, close } = openModal({
      title: '🔄 ต่ออายุกรมธรรม์ — ' + escHtml(p.custName), size: 'md',
      body: `
        <div style="display:flex;flex-direction:column;gap:12px">
          <div style="background:var(--surface-2);padding:10px 14px;border-radius:var(--radius-md);font-size:0.85rem">
            <div>🚗 ${escHtml(carOf(p))} — ${escHtml(p.plate)}</div>
            <div>🏢 ${escHtml(p.insurer)} — ${escHtml(p.typeTh || p.type)}</div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">วันเริ่มต้น</label><input class="input" type="date" id="rn-start" value="${newStart.toISOString().slice(0,10)}"></div>
            <div class="input-group"><label class="input-label">วันสิ้นสุด</label><input class="input" type="date" id="rn-end" value="${newEnd.toISOString().slice(0,10)}"></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">เบี้ยประกัน (บาท)</label><input class="input" type="number" id="rn-prem" value="${__escA(p.premium)}"></div>
            <div class="input-group"><label class="input-label">ค่าคอม (บาท)</label><input class="input" type="number" id="rn-comm" value="${Number(p.commission) || ''}" placeholder="ใส่ตามที่บริษัทประกันจ่ายจริง"></div>
          </div>
          <div class="input-group"><label class="input-label">เลขกรมธรรม์ใหม่</label><input class="input" id="rn-no" placeholder="เว้นว่างได้ ใส่ทีหลังเมื่อได้เล่ม"></div>
          <div class="input-group"><label class="input-label">บริษัทประกัน</label>
            <select class="input" id="rn-insurer">
              ${keepOpt(p.insurer, INSURERS, p)}${INSURERS.map(i => `<option value="${__escA(i)}" ${i===p.insurer?'selected':''}>${i}</option>`).join('')}
            </select>
          </div>
        </div>
      `,
      footer: `<button class="btn btn-secondary" id="rnc">ยกเลิก</button><button class="btn btn-success" id="rns">✅ ต่ออายุ</button>`
    })
    el.querySelector('#rnc').addEventListener('click', close)
    el.querySelector('#rns').addEventListener('click', async () => {
      const btn = el.querySelector('#rns'); btn.disabled = true
      const newStartDate = el.querySelector('#rn-start').value
      const newEndDate = el.querySelector('#rn-end').value
      const prem = Number(el.querySelector('#rn-prem').value) || 0
      const comm = Number(el.querySelector('#rn-comm').value) || 0
      const insurer = el.querySelector('#rn-insurer').value
      // Create new policy
      const newPolicyNo = el.querySelector('#rn-no').value.trim()
      const std = {
        customerId: p.customerId || '', customerName: p.customerName, phone: p.phone || '', vehiclePlate: p.vehiclePlate, vehicleModel: p.vehicleModel, brand: p.brand || '', model: p.model || '',
        type: p.type, coverAmount: p.coverAmount || 0, salesperson: p.salesperson, policyNo: newPolicyNo, startDate: newStartDate, expiryDate: newEndDate, premium: prem, commission: comm, insurer, status: 'active',
      }
      try {
        const data = insuranceWrite({ _col: 'insurance_policies' }, std)[2]
        const id = await createDoc('insurance_policies', data)
        await updateInsurance(p, { renewedTo: id })
        const row = unifyRow({ ...data, id }, 'insurance_policies')
        policies.unshift({ ...row, status: policyStatus(row) })
        p.superseded = true; p.status = 'renewed'
        showToast(`✅ ต่ออายุกรมธรรม์แล้ว${newPolicyNo ? ` — ${newPolicyNo}` : ''}`, 'success')
        close(); updateStats(); applyFilter()
      } catch { showToast('เกิดข้อผิดพลาด','error') }
    })
  }

  function openForm(existing = null) {
    const isEdit = !!existing
    // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
    // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
    // เป็นจุดตั้งต้นเสมอ แล้วบวก/ลบด้วย UTC methods (ไม่ผูกกับ timezone ของเครื่อง/เบราว์เซอร์ผู้ใช้)
    const today = todayBangkok()
    const [ny_y, ny_m, ny_d] = today.split('-').map(Number)
    const nextYear = new Date(Date.UTC(ny_y, ny_m - 1, ny_d)); nextYear.setUTCFullYear(nextYear.getUTCFullYear() + 1)
    const { el, close } = openModal({
      title: isEdit ? '✏️ แก้ไขกรมธรรม์' : '➕ เพิ่มกรมธรรม์', size: 'lg',
      body: `
        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="grid-2">
            <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="if-cust" value="${escHtml(existing?.custName||'')}"><span class="input-error" id="if-cust-e"></span><div id="if-cust-sug" class="cp-box"></div></div>
            <div class="input-group"><label class="input-label">ทะเบียนรถ</label><input class="input" id="if-plate" value="${escHtml(existing?.plate||'')}"></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">เบอร์โทร (ใช้โทรและส่งข้อความเตือนต่ออายุ)</label><input class="input" id="if-phone" inputmode="tel" value="${escHtml(existing?.phone||'')}"></div>
            <div class="input-group"><label class="input-label">ทุนประกัน (บาท)</label><input class="input" type="number" id="if-cover" value="${__escA(existing?.coverAmount||'')}"></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">ยี่ห้อ</label><input class="input" id="if-brand" value="${escHtml(existing?.brand||'')}"></div>
            <div class="input-group"><label class="input-label">รุ่น</label><input class="input" id="if-model" value="${escHtml(existing?.model||'')}"></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">บริษัทประกัน</label>
              <select class="input" id="if-insurer">
                ${keepOpt(existing?.insurer, INSURERS, existing)}${INSURERS.map(i => `<option value="${__escA(i)}" ${existing?.insurer===i?'selected':''}>${i}</option>`).join('')}
              </select>
            </div>
            <div class="input-group"><label class="input-label">ประเภท</label>
              <select class="input" id="if-type">
                ${keepOpt(existing?.typeTh, INS_TYPES, existing)}${INS_TYPES.map(t => `<option value="${__escA(t)}" ${existing?.typeTh===t?'selected':''}>${t}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">วันเริ่มต้น</label><input class="input" type="date" id="if-start" value="${__escA(existing?.startDate||today)}"></div>
            <div class="input-group"><label class="input-label">วันสิ้นสุด</label><input class="input" type="date" id="if-end" value="${existing?.endDate||nextYear.toISOString().slice(0,10)}"></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">เบี้ยประกัน (บาท)</label><input class="input" type="number" id="if-prem" value="${__escA(existing?.premium||'')}"></div>
            <div class="input-group"><label class="input-label">ค่าคอม (บาท)</label><input class="input" type="number" id="if-comm" value="${__escA(existing?.commission||'')}"></div>
          </div>
          <div class="input-group"><label class="input-label">เลขกรมธรรม์</label><input class="input" id="if-no" value="${escHtml(existing?.policyNo||'')}" placeholder="เว้นว่างได้ ใส่ทีหลังเมื่อได้เล่ม"></div>
          <div class="input-group"><label class="input-label">เซลส์ผู้รับผิดชอบ</label><input class="input" id="if-sales" value="${escHtml(existing?.salesName||'')}"></div>
        </div>
      `,
      footer: `<button class="btn btn-secondary" id="ifc">ยกเลิก</button><button class="btn btn-primary" id="ifs">💾 บันทึก</button>`
    })
    const picker = attachCustomerPicker({ nameEl: el.querySelector('#if-cust'), phoneEl: el.querySelector('#if-phone'), box: el.querySelector('#if-cust-sug'),
      load: () => listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 5000).then(r => r.filter(c => !c.deleted)),
      onPick: c => { const m = el.querySelector('#if-model'); if (m && !m.value && !el.querySelector('#if-brand').value) m.value = c.interestedModel || '' } })
    el.querySelector('#ifc').addEventListener('click', close)
    el.querySelector('#ifs').addEventListener('click', async () => {
      const cust = el.querySelector('#if-cust').value.trim()
      if (!cust) { el.querySelector('#if-cust-e').textContent = 'กรุณาระบุ'; return }
      const btn = el.querySelector('#ifs'); btn.disabled = true; btn.innerHTML = '<span class="spinner spinner-sm"></span>'
      const startDate = el.querySelector('#if-start').value
      const endDate = el.querySelector('#if-end').value
      const premium = Number(el.querySelector('#if-prem').value)||0
      const status = existing?.status === 'cancelled' ? 'cancelled' : policyStatus({ endDate })
      const brand = el.querySelector('#if-brand').value.trim(), model = el.querySelector('#if-model').value.trim()
      const std = {
        policyNo: el.querySelector('#if-no').value.trim(), customerId: picker.id || existing?.customerId || '',
        customerName: cust, phone: el.querySelector('#if-phone').value.trim(), vehiclePlate: el.querySelector('#if-plate').value.trim(),
        brand, model, vehicleModel: [brand, model].filter(Boolean).join(' '),
        insurer: el.querySelector('#if-insurer').value, type: unifyRow({ type: el.querySelector('#if-type').value }).type,
        startDate, expiryDate: endDate, premium, coverAmount: Number(el.querySelector('#if-cover').value) || 0, commission: Number(el.querySelector('#if-comm').value) || 0,
        salesperson: el.querySelector('#if-sales').value.trim(), status,
      }
      try {
        const target = existing || { _col: 'insurance_policies' }, data = insuranceWrite(target, std)[2]
        if (isEdit) { await updateInsurance(existing, std); Object.assign(existing, unifyRow({ ...existing, ...std }, existing._col), { status }) }
        else { const id = await createDoc('insurance_policies', data); policies.unshift({ ...unifyRow({ ...data, id }, 'insurance_policies'), status }) }
        showToast(isEdit ? 'แก้ไขแล้ว' : '✅ เพิ่มกรมธรรม์แล้ว', 'success')
        close(); updateStats(); applyFilter()
      } catch { showToast('บันทึกไม่สำเร็จ','error') }
    })
  }

  container.innerHTML = `
    <div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact">
      <div class="page-header">
        <div>
          <div class="page-title">🛡 ภาพรวมประกันภัย</div>
          <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
            <span class="page-subtitle" id="ins-total">กำลังโหลด...</span>
            <span style="font-size:0.8rem;color:var(--accent)" id="ins-total-prem"></span>
            <span style="font-size:0.8rem;color:var(--success)" id="ins-total-comm"></span>
          </div>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary btn-sm" id="ins-export">📥 ส่งออก</button>
          <button class="btn btn-primary" id="add-ins-btn">+ เพิ่มกรมธรรม์</button>
        </div>
      </div>
      </section>

      <!-- Status Pills -->
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">
        <button class="btn btn-sm if-btn btn-primary" data-sf="all">ทั้งหมด</button>
        ${Object.entries(INS_STATUS).map(([k,v]) => `
          <button class="btn btn-sm if-btn btn-secondary" data-sf="${k}" style="white-space:nowrap">
            ${v.label} <span id="is-${k}" style="margin-left:4px;font-weight:700">0</span>
          </button>
        `).join('')}
      </div>

      <!-- Search -->
      <div class="card mb-4" style="padding:10px 16px">
        <div style="position:relative">
          <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--text-muted)">🔍</span>
          <input class="input" id="ins-search" placeholder="กรมธรรม์ ลูกค้า รถ ทะเบียน" style="padding-left:32px">
        </div>
      </div>

      <div id="ins-content">
        ${[...Array(4)].map(() => `<div class="skeleton" style="height:44px;border-radius:6px;margin-bottom:8px"></div>`).join('')}
      </div>
    </div>
  `

  document.getElementById('add-ins-btn').addEventListener('click', () => openForm())
  document.getElementById('ins-search').addEventListener('input', e => { search = e.target.value.toLowerCase(); applyFilter() })
  document.getElementById('ins-export').addEventListener('click', () => {
    exportToExcel(policies.map(p => ({ เลขกรมธรรม์:p.policyNo, ลูกค้า:p.custName, ทะเบียน:p.plate, รถ:carOf(p), บริษัทประกัน:p.insurer, ประเภท:p.type, เบี้ย:p.premium, ค่าคอม:p.commission, เริ่ม:p.startDate, สิ้นสุด:p.endDate, สถานะ:INS_STATUS[p.status]?.label||p.status })), `insurance-${todayBangkok()}.xlsx`, 'Insurance')
  })
  document.querySelectorAll('.if-btn').forEach(btn => btn.addEventListener('click', () => {
    statusFilter = btn.dataset.sf
    document.querySelectorAll('.if-btn').forEach(b => b.className = `btn btn-sm if-btn ${b.dataset.sf === statusFilter ? 'btn-primary' : 'btn-secondary'}`)
    applyFilter()
  }))

  if (container.__routerGen === myGen) await loadData()
}

function dRow(icon, label, value) {
  return `<div style="font-size:0.83rem;display:flex;gap:6px"><span>${icon}</span><span style="color:var(--text-muted);min-width:80px;flex-shrink:0">${label}</span><span style="color:var(--text-2)">${value}</span></div>`
}
