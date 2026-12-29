import { plateKey } from '../../utils/nextService.js'
import { onlyChanged } from '../../utils/freshEdit.js'
import { keepOpt } from '../../utils/keepOpt.js'
import { watchDocs, createDoc, updateDocData, softDelete, seedDemoData, listDocs, incrementField } from '../../core/db.js'
import { showToast, getState, on } from '../../core/store.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { getVisibilityScope, scopeIncludesRecord, normName } from '../../core/hierarchy.js'
import { formatDate, formatCurrency, timeAgo, todayBangkok, dmy, toDate } from '../../utils/format.js'
import { statusStamp, jobTurnaround, slowJobs, daysText } from '../../utils/jobTurnaround.js'
import { openLoanOfJob } from '../../utils/loanerFlow.js'
import { stepsFor, dueStep, nextStep, stepLabel, fillFrom } from '../../utils/servicePlan.js'
import { rightsOf, rightLive, rightLeft, useRight, usedInJob, usedOf } from '../../utils/serviceRights.js'
import { myName } from '../../utils/myName.js'
import { nextServiceReminder } from '../../utils/nextService.js'
import { normJobStatus } from '../../utils/jobStatus.js'
import { DEFAULT_BAYS, bayNames } from '../../utils/bayBoard.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { exportToExcel } from '../../utils/importExport.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { carOf } from '../../utils/carLabel.js'
import { callLink } from '../../utils/callLink.js'
import { nextDocNo } from '../../utils/nextDocNo.js'
import { jobParts, matchPart, jobTotal, partsSum, stockMoves, overdrawn } from '../../utils/partsFlow.js'
import { mountJobParts } from '../../utils/jobPartsEditor.js'
import { printJobCard } from '../../utils/jobCardDoc.js'
import { jobReadyText } from '../../../workers/jobReadyLine.js'
import { loadContactPrefs } from '../../utils/marketingOptOut.js'
import { sendToCustomer, lineUidFor } from '../../utils/customerSend.js'

const navigate = p => import('../../core/router.js').then(m => m.navigate(p)) // โหลดตอนกด ไฟล์ทดสอบเรียกหน้านี้โดยไม่มีหน้าจอ

const JOB_STATUS = {
  waiting:    { label: '⏳ รอรับรถ',      badge: 'primary' },
  checkin:    { label: '🔑 รับรถแล้ว',    badge: 'accent'  },
  diagnosing: { label: '🔍 วินิจฉัย',     badge: 'primary' },
  inprogress: { label: '🔧 กำลังซ่อม',   badge: 'warning' },
  waiting_parts: { label: '📦 รออะไหล่',  badge: 'danger'  },
  qc:         { label: '✅ QC ตรวจสอบ',  badge: 'success' },
  done:       { label: '🏁 เสร็จแล้ว',   badge: 'success' },
  delivered:  { label: '🚗 ส่งคืนแล้ว',  badge: 'primary' },
}

// (v1.0.2333) ข้อมูลที่ย้ายมา/นำเข้าบางส่วนเก็บสถานะเป็นคำอื่น (in_progress, pending, กำลังซ่อม …) → เดิมป้ายโชว์คำอังกฤษดิบ
// และนับ/กรองไม่เจอ · แปลงตอนอ่านอย่างเดียว (ไม่เขียนกลับ) — กดเลื่อนขั้นเมื่อไรจะบันทึกเป็นคีย์มาตรฐานเอง
export { normJobStatus }

const JOB_TYPE = {
  warranty: '🛡 ซ่อมรับประกัน',
  service: '🔧 เข้าศูนย์บริการ',
  repair: '🔩 ซ่อมทั่วไป',
  accident: '💥 งานชน/ประกัน',
  recall: '📋 Recall',
}

let BAYS = DEFAULT_BAYS


// (v1.0.459) หน้าลูกค้า (Customers.js) เขียน sessionStorage key นี้เป็น JSON {customerId, custName, phone}
// แล้ว navigate('/service/jobs') มา — หน้านี้จะอ่านค่า, ลบ key ทิ้งทันที, แล้วเปิดฟอร์ม "เปิด Job Card ใหม่"
// อัตโนมัติพร้อมข้อมูลลูกค้า (แพทเทิร์นเดียวกับ lamom_quote_prefill ใน QuotationBuilder.js)
import { waitList, waitRows, waitText } from '../../utils/partsWait.js'
import { needsNote, repairText, similarFixes } from '../../utils/repairNotes.js'
const PREFILL_KEY = 'lamom_jobcard_prefill'

export default async function JobCardsPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let prefillData = null
  try {
    const raw = sessionStorage.getItem(PREFILL_KEY)
    if (raw) { sessionStorage.removeItem(PREFILL_KEY); prefillData = JSON.parse(raw) }
  } catch { prefillData = null }

  let jobs = []
  let wait = null // (v1.0.3403) อะไหล่กับใบสั่งซื้อ อ่านเมื่อมีงานที่รอ
  let turnaround = null, slowIds = new Set()
  let filtered = []
  let statusFilter = 'all'
  let search = ''

  // (v1.0.437) ต่อจากหน้าลูกค้า/ใบจอง (v1.0.432/436) — ช่าง/พนักงานทั่วไปเห็นเฉพาะ Job Card ที่ตัวเองรับผิดชอบ
  // เป็นค่าเริ่มต้น ผูกกับ techName (ชื่อพิมพ์เอง เทียบแบบ normalize) ตรงกับ "แต่ละตำแหน่งเห็นเฉพาะงานตัวเอง"
  // (v1.0.467) เปลี่ยนจาก getMyTeamNames() (fallback ผ่อนปรน) มาใช้ getVisibilityScope() ตามนโยบายเข้มงวด
  // แพทเทิร์นเดียวกับ Customers.js/Bookings.js เป๊ะ — ไม่มี fallback เห็นกว้างขึ้นอีกต่อไป
  const myDisplayName = getState('user')?.displayName || ''
  const visScope = await getVisibilityScope()
  const ownScopeActive = !visScope.unrestricted && !visScope.companyOnly
  const myTeamNames = visScope.names || new Set([normName(myDisplayName)])

  // Real-time: อัปเดตสดเมื่อมีคนเปิด/แก้ไข/ปิด Job Card จากเครื่องอื่น (ไม่แตะช่องค้นหา จึงไม่รบกวนตอนกำลังพิมพ์)
  // (v1.0.474) เดิม query แบบไม่กรองบริษัทเลย (companyScopeFilters() ตัวเปล่า) — พนักงานที่ถูกจำกัดสิทธิ์ตาม
  // บริษัทเห็น Job Card ข้ามบริษัทได้หมด ต่างจาก Bookings.js/Customers.js/Staff.js ที่ทำไปแล้ว — แก้ให้ตรงกัน
  // ต้องยกเลิก subscription เดิมแล้วยิงใหม่ทุกครั้งที่ activeCompanyFilter (ตัวกรอง Topbar) เปลี่ยนด้วย เหมือน
  // แพทเทิร์นเดียวกับ Bookings.js/Customers.js ไม่งั้นตัวกรอง Topbar จะหยุดทำงานเงียบๆ
  let unsubJobs = () => {}
  function startWatchJobs() {
    unsubJobs()
    unsubJobs = watchDocs('job_cards', companyScopeFilters(), 'createdAt', 'desc', 500, rows => {
      if (container.__routerGen !== myGen) { unsubJobs(); return }
      jobs = rows.filter(j => !j.deleted).map(j => { const st = normJobStatus(j.status); return st === j.status ? j : { ...j, status: st } })
      updateStats(); applyFilter()
      if (!wait && jobs.some(j => j.status === 'waiting_parts')) loadWait().then(() => { if (container.__routerGen === myGen) applyFilter() })
    })
  }
  startWatchJobs()
  // (v1.0.3288) รายชื่อช่องซ่อมตรงกับหน้าช่องซ่อม
  listDocs('service_bays', [], 'id', 'asc', 200).then(r => { BAYS = bayNames(r) }).catch(() => {})
  const offCompanyFilter = on('activeCompanyFilter', startWatchJobs)

  async function loadWait() {
    const [stock, orders] = await Promise.all([listDocs('parts', companyScopeFilters(), 'name', 'asc', 1000).catch(() => []), listDocs('parts_orders', [], 'createdDate', 'desc', 500).catch(() => null)])
    wait = { stock: stock.filter(p => !p.deleted), orders }
  }
  const waitOf = j => wait?.orders && waitRows(jobs, wait.stock, wait.orders, todayBangkok()).find(r => r.job.id === j.id)
  const waitHtml = j => { const r = j.status === 'waiting_parts' && waitOf(j); return !r ? '' : r.items.map(i => `<div style="font-size:0.78rem;white-space:normal;overflow-wrap:anywhere;color:var(--${{ here: 'success', coming: 'text-muted', late: 'danger', none: 'warning' }[i.st]})">${escHtml(i.name)}${i.qty > 1 ? ` ${i.qty} ชิ้น` : ''} ${waitText(i, formatDate)}</div>`).join('') + (r.ready ? '<b style="font-size:0.78rem;color:var(--success)">ซ่อมต่อได้แล้ว</b>' : '') }

  function updateStats() {
    // ตัวเลขสรุปด้านบนต้องสอดคล้องกับตารางด้านล่าง — ถ้ากำลังกรองเฉพาะงานตัวเองอยู่ (ownScopeActive) ต้องนับ
    // จากขอบเขตเดียวกัน ไม่ใช่ยอดรวมทั้งบริษัทที่จะไม่ตรงกับตารางที่เห็นจริงจนดูเหมือนเลขผิด
    const scoped = ownScopeActive ? jobs.filter(j => scopeIncludesRecord(visScope, j.techName, j)) : jobs
    Object.keys(JOB_STATUS).forEach(k => {
      const el = document.getElementById(`jstat-${k}`)
      if (el) el.textContent = scoped.filter(j => j.status === k).length
    })
    const active = scoped.filter(j => !['done','delivered'].includes(j.status)).length
    const totEl = document.getElementById('job-total')
    if (totEl) totEl.textContent = `${scoped.length} งาน · กำลังทำ ${active}`
    // ยังไม่มีงานเลย: ไม่ต้องโชว์ปุ่มสถานะ 9 ปุ่มที่เป็น 0 ทั้งหมด (และช่องค้นหา) ให้เหลือแค่ข้อความเริ่มต้น
    const pills = document.getElementById('job-pills')
    if (pills) pills.style.display = scoped.length ? 'flex' : 'none'
    const sc = document.getElementById('job-search-card')
    if (sc) sc.style.display = scoped.length ? '' : 'none'
    const revEl = document.getElementById('job-revenue')
    const rev = scoped.filter(j => j.status === 'done' || j.status === 'delivered').reduce((s, j) => s + jobTotal(j), 0)
    if (revEl) revEl.textContent = `รายได้: ${formatCurrency(rev)}`
    // (v1.0.1433) งานค้างนานกว่าปกติของร้าน (ปกติ = 80% ของงานที่เสร็จใน 90 วัน · ต้องมี ≥ 5 งาน)
    turnaround = jobTurnaround(jobs, todayBangkok())
    slowIds = new Set(slowJobs(scoped, turnaround).map(x => x.j.id))
    const slowEl = document.getElementById('job-slow')
    if (slowEl) slowEl.innerHTML = turnaround ? `<div class="card" style="padding:10px 14px;margin-bottom:12px;font-size:0.82rem;display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center${slowIds.size ? ';border:1px solid var(--warning)' : ''}">
        <span>⏱️ ปกติงานเสร็จใน <b>${daysText(turnaround.median)}</b> <span style="color:var(--text-muted)">(80% เสร็จภายใน ${daysText(turnaround.p80)} · จาก ${turnaround.n} งานใน 90 วัน)</span></span>
        ${slowIds.size ? `<b style="color:var(--warning)">⚠️ ค้างนานกว่าปกติ ${slowIds.size} งาน</b>` : '<span style="color:var(--success)">✅ ไม่มีงานค้างนานกว่าปกติ</span>'}
      </div>` : ''
  }

  function applyFilter() {
    filtered = jobs.filter(j => {
      const ss = statusFilter === 'all' || j.status === statusFilter
      const qs = !search || `${j.jobNo} ${j.custName} ${j.brand} ${j.model} ${j.plate}`.toLowerCase().includes(search)
      const os = !ownScopeActive || scopeIncludesRecord(visScope, j.techName, j)
      return ss && qs && os
    })
    renderTable()
  }

  function renderTable() {
    const wrap = document.getElementById('jobs-content')
    if (!wrap) return

    if (!filtered.length) {
      wrap.innerHTML = !jobs.length
        ? `<div class="empty-state" style="padding:48px"><div class="empty-icon">🔧</div><div class="empty-title">ยังไม่มี Job Card เลย</div><div class="empty-desc">กด "➕ เปิด Job Card" เพื่อเริ่มบันทึก</div></div>`
        : `<div class="empty-state" style="padding:48px"><div class="empty-icon">🔧</div><div class="empty-title">ไม่พบ Job Card</div></div>`
      return
    }

    wrap.innerHTML = `<div class="tbl-cards-wrap"><div class="table-wrap">
      <table class="tbl-cards">
        <thead><tr>
          <th>เลขงาน</th><th>ลูกค้า</th><th>รถ/ทะเบียน</th><th>ประเภท</th>
          <th>รายการ</th><th>สถานะ</th><th>เบย์</th><th>ช่าง</th><th>เปิดเมื่อ</th><th></th>
        </tr></thead>
        <tbody>${filtered.map(j => tableRow(j)).join('')}</tbody>
      </table>
    </div></div>`

    document.querySelectorAll('.job-row').forEach(row => {
      row.addEventListener('click', e => {
        if (e.target.closest('.edit-j,.adv-j,.del-j')) return
        openDetail(jobs.find(j => j.id === row.dataset.id))
      })
    })
    document.querySelectorAll('.adv-j').forEach(btn => btn.addEventListener('click', async e => {
      e.stopPropagation()
      const j = jobs.find(x => x.id === btn.dataset.id)
      if (!j) return
      const next = getNextStatus(j.status)
      if (!next) return
      // (v1.0.3342) งานซ่อมเสร็จ ถามสาเหตุและวิธีแก้ครั้งเดียว ใช้ต่อในใบเคลมและเป็นคำใบ้ให้คันต่อไป เว้นว่างได้
      const note = next === 'qc' && needsNote(j) ? await askRepairNote(j) : {}
      if (!note) return
      try {
        const stamp = { ...statusStamp(j, next), ...note }
        await updateDocData('job_cards', j.id, { status: next, ...stamp })
        Object.assign(j, stamp); j.status = next
        showToast(`→ ${JOB_STATUS[next]?.label ?? '-'}`, 'success'); updateStats(); applyFilter()
        if (next === 'delivered') setNextServiceReminder(j)
      } catch { showToast('เกิดข้อผิดพลาด','error') }
    }))
    document.querySelectorAll('.del-j').forEach(btn => btn.addEventListener('click', async e => {
      e.stopPropagation()
      const j = jobs.find(x => x.id === btn.dataset.id)
      if (j) await deleteJob(j)
    }))
  }

  async function deleteJob(j) {
    // งานยังไม่เสร็จ = อะไหล่ยังไม่ถูกใช้จริง → คืนเข้าคลังตอนลบ · งานที่เสร็จแล้วของติดรถไปแล้ว ไม่คืน
    const back = ['done', 'delivered'].includes(j.status) ? [] : stockMoves(j.parts, [])
    const ok = await confirmDialog({ title: '🗑️ ลบ Job Card', message: `ยืนยันลบ "${escHtml(j.jobNo)}" — ${escHtml(j.custName)}?${back.length ? ' อะไหล่ที่เบิกไว้จะคืนเข้าคลัง' : ''} การลบนี้ไม่สามารถย้อนกลับได้`, confirmText: 'ลบถาวร', danger: true })
    if (!ok) return
    await softDelete('job_cards', j.id)
    jobs = jobs.filter(x => x.id !== j.id)
    const backOk = await moveStock(back)
    showToast(backOk ? '🗑️ ลบ Job Card แล้ว' + (back.length ? ' และคืนอะไหล่เข้าคลังแล้ว' : '') : 'ลบใบงานแล้ว แต่คืนอะไหล่เข้าคลังไม่ครบ — เช็กยอดที่หน้าคลังอะไหล่', backOk ? 'success' : 'error')
    document.querySelectorAll('.modal-overlay').forEach(m => m.remove())
    updateStats(); applyFilter()
  }

  function tableRow(j) {
    const st = JOB_STATUS[j.status] || { label: j.status || 'ไม่ระบุสถานะ', badge: 'secondary' }
    const next = getNextStatus(j.status)
    return `
      <tr class="job-row" data-id="${j.id}" style="cursor:pointer">
        <td><span style="font-weight:600;color:var(--primary)">${escHtml(j.jobNo)}</span></td>
        <td>
          <div style="font-weight:600">${escHtml(j.custName)}</div>
          <div style="font-size:0.75rem;color:var(--text-muted)">${escHtml(j.phone||'')}</div>
        </td>
        <td>
          <div style="font-size:0.85rem">${escHtml(carOf(j))}</div>
          <div style="font-size:0.72rem;color:var(--text-muted);font-family:monospace">${escHtml(j.plate||'')}</div>
        </td>
        <td style="font-size:0.78rem">${JOB_TYPE[j.type] || escHtml(j.type)}</td>
        <td style="font-size:0.8rem;max-width:180px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${escHtml(j.desc||'')}">${j.desc ? escHtml(j.desc) : '<span class="tbl-empty">-</span>'}</td>
        <td><span class="badge badge-${st.badge}">${st.label}</span>${waitHtml(j)}</td>
        <td style="font-size:0.8rem;color:var(--text-2)"${j.bay ? ' data-l="เบย์"' : ''}>${j.bay ? escHtml(j.bay) : '<span class="tbl-empty">-</span>'}</td>
        <td style="font-size:0.8rem;color:var(--text-muted)"${j.techName ? ' data-l="ช่าง"' : ''}>${j.techName ? escHtml(j.techName) : '<span class="tbl-empty">-</span>'}</td>
        <td style="font-size:0.75rem;color:var(--text-muted)" data-l="เปิด">${timeAgo(j.createdAt)}${slowIds.has(j.id) ? ' <span class="badge badge-warning" title="เปิดงานนานกว่างานส่วนใหญ่ของร้าน">⚠️ นานกว่าปกติ</span>' : ''}</td>
        <td style="white-space:nowrap">
          ${next ? `<button class="btn btn-primary btn-sm adv-j" data-id="${j.id}" title="เลื่อนสถานะ">→</button>` : '<span style="font-size:0.75rem;color:var(--success)">✅</span>'}
          <button class="btn btn-ghost btn-xs del-j" data-id="${j.id}" title="ลบ">🗑️</button>
        </td>
      </tr>`
  }

  let stepRows = null
  const loadSteps = async () => { stepRows ||= await listDocs('maintenance_schedules', [], 'intervalKm', 'asc', 1000).then(r => r.filter(s => !s.deleted)).catch(() => null); return stepRows || [] }

  // (v1.0.1271) ส่งคืนรถงานเข้าศูนย์บริการ → ตั้งเตือนเช็คระยะครั้งถัดไป (6 เดือน) ให้เอง · ไม่ซ้ำถ้าคันนี้มีเตือนที่ยังไม่ถึงกำหนดอยู่แล้ว
  async function setNextServiceReminder(j) {
    try {
      const today = todayBangkok()
      if (!nextServiceReminder(j, today)) return
      const existing = await listDocs('service_reminders', [['plate', '==', String(j.plate).trim()]], 'dueDate', 'desc', 20).catch(() => [])
      const steps = stepsFor(await loadSteps(), j, true)
      const doc = nextServiceReminder(j, today, existing, jobs, nextStep(steps, j.mileage))
      if (!doc) return
      const id = await createDoc('service_reminders', doc)
      if (id) { j.nextReminderId = id; await updateDocData('job_cards', j.id, { nextReminderId: id }).catch(() => {}) }
      showToast(`🔔 ตั้งเตือนเช็คระยะครั้งถัดไป ${dmy(doc.dueDate)} แล้ว (หน้าแจ้งเตือนเช็คระยะ)`, 'success')
    } catch (e) { console.warn('[JobCards] next service reminder', e) }
  }

  function getNextStatus(s) {
    if (s === 'waiting_parts') return 'inprogress' // (v1.0.3342) รออะไหล่เป็นขั้นแทรก ไม่ใช่ทุกงานต้องผ่าน · อะไหล่มาแล้วซ่อมต่อ
    const flow = ['waiting','checkin','diagnosing','inprogress','qc','done','delivered']
    const i = flow.indexOf(s); return i >= 0 && i < flow.length - 1 ? flow[i + 1] : null
  }

  function openDetail(j) {
    if (!j) return
    const st = JOB_STATUS[j.status] || { label: j.status || 'ไม่ระบุสถานะ', badge: 'secondary' }
    const next = getNextStatus(j.status)
    const parts = jobParts(j)
    openModal({
      title: '🔧 ' + escHtml(j.jobNo) + ' — ' + escHtml(j.custName), size: 'lg',
      body: `
        <div style="display:flex;gap:16px;flex-wrap:wrap">
          <div style="flex:2;min-width:250px;display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              <span class="badge badge-${st.badge}" style="font-size:0.9rem">${st.label}</span>
              <span style="font-size:0.8rem;color:var(--text-muted)">${JOB_TYPE[j.type] || escHtml(j.type)}</span>
              ${j.lineReadySent ? '<span class="badge badge-success" title="ระบบแจ้งลูกค้าทาง LINE ว่ารถพร้อมรับแล้ว">💬 แจ้ง LINE แล้ว</span>' : ''}
            </div>
            ${dRow('👤','ลูกค้า',j.custName)}
            ${j.phone ? `<div style="font-size:0.83rem;display:flex;gap:6px"><span>📱</span><span style="color:var(--text-muted);min-width:80px;flex-shrink:0">โทร</span><span>${callLink(j.phone, j.custName, { icon: '' })}</span></div>` : dRow('📱','โทร','-')}
            ${dRow('🚗','รถ',carOf(j))}
            ${dRow('🔢','ทะเบียน',j.plate||'-')}
            ${dRow('🛣','เลขไมล์',`${(j.mileage||0).toLocaleString()} km`)}
            ${dRow('🔑','VIN',j.vin||'-')}
            ${dRow('🔧','ช่าง',j.techName||'-')}
            ${dRow('🅿️','เบย์',j.bay||'-')}
            ${dRow('🗓','เปิดเมื่อ',formatDate(j.createdAt))}
            <div id="j-loaner"></div>
            <div id="j-rights"></div>
          </div>
          <div style="flex:1;min-width:200px;display:flex;flex-direction:column;gap:10px">
            <div style="font-weight:600">รายการซ่อม</div>
            <div style="background:var(--surface-2);padding:10px;border-radius:var(--radius-md);font-size:0.85rem">${escHtml(j.desc||'-')}</div>
            ${repairText(j) ? `<div style="background:var(--surface-2);padding:10px;border-radius:var(--radius-md);font-size:0.85rem;white-space:pre-line">${escHtml(repairText(j))}</div>` : ''}
            ${needsNote(j) && !['done', 'delivered'].includes(j.status) ? similarFixes(j, jobs).map(x => `<div style="font-size:0.82rem;padding:9px 10px;border:1px solid var(--border);border-radius:var(--radius-md)">💡 เคยซ่อม${escHtml(carOf(x))} อาการคล้ายกัน (${escHtml(x.jobNo || '')})<div style="white-space:pre-line;margin-top:4px;color:var(--text-muted)">${escHtml(repairText(x))}</div></div>`).join('') : ''}
            <div style="font-weight:600">อะไหล่ที่ใช้</div>
            ${parts.length ? parts.map(p => `<div style="font-size:0.83rem;padding:6px 8px;background:var(--surface-2);border-radius:4px;display:flex;gap:8px;justify-content:space-between"><span>🔩 ${escHtml(p.name)}${p.qty > 1 ? ` × ${p.qty}` : ''}</span>${p.price ? `<b>${formatCurrency(p.price * p.qty)}</b>` : ''}</div>`).join('') : '<div style="font-size:0.83rem;color:var(--text-muted)">ยังไม่มี — กด ✏️ แก้ไข เพื่อเลือกจากคลัง</div>'}
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px">
              <span style="font-weight:600">ค่าแรง</span>
              <span style="font-size:1.1rem;font-weight:700;color:var(--accent)">${formatCurrency(j.labor)}</span>
            </div>
            ${partsSum(j) > 0 ? `<div style="display:flex;justify-content:space-between;align-items:center"><span style="font-weight:600">รวมทั้งใบ</span><span style="font-size:1.1rem;font-weight:800;color:var(--success)">${formatCurrency(jobTotal(j))}</span></div>` : ''}
            ${next ? `<button class="btn btn-primary" id="j-advance">→ ${JOB_STATUS[next]?.label ?? '-'}</button>` : ''}
            ${['inprogress', 'waiting_parts'].includes(j.status) ? `<button class="btn btn-secondary" id="j-wait">⏳ ${j.status === 'inprogress' ? 'รออะไหล่' : 'แก้ชิ้นที่รอ'}</button>` : ''}${waitHtml(j)}
          </div>
        </div>
      `,
      footer: `<button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">ปิด</button>
               ${j.status === 'done' && !j.lineReadySent && j.phone ? '<button class="btn btn-success" id="j-ready">💬 แจ้งลูกค้ารถเสร็จ</button>' : ''}
               <button class="btn btn-secondary" id="j-print">🖨 พิมพ์ใบรับรถ</button>
               <button class="btn btn-secondary" id="j-claim">🛡 เคลมประกัน</button>
               <button class="btn btn-secondary" id="j-edit">✏️ แก้ไข</button>
               <button class="btn btn-danger" id="j-delete">🗑️ ลบ</button>`
    })
    // (v1.0.3276) เคลมกับค่ายจากใบงานนี้ ไม่ต้องกรอกรถและอะไหล่ซ้ำ
    document.getElementById('j-claim')?.addEventListener('click', () => {
      sessionStorage.setItem('lamom_warranty_prefill', JSON.stringify({ jobNo: j.jobNo, plate: j.plate || '', brand: j.brand || '', model: j.model || '', vin: j.vin || '', vehicleId: j.vehicleId || null, issue: [j.desc, repairText(j)].filter(Boolean).join('\n'), parts: parts.map(p => p.name + (p.qty > 1 ? ` × ${p.qty}` : '')).join(', '), partCost: partsSum(j) || '' }))
      document.querySelector('.modal-overlay')?.remove(); navigate('/service/warranty-claim')
    })
    // (v1.0.3276) รถสำรองของใบงานนี้: ยืมอยู่ = บอกคันและกำหนดคืน · ยังไม่ยืม = กดให้ยืมได้เลย
    let loan = null
    listDocs('loaner_loans', [['jobCard', '==', j.jobNo]], 'loanDate', 'desc', 20).then(l => {
      loan = openLoanOfJob(l, j.jobNo)
      const box = document.getElementById('j-loaner'); if (!box) return
      if (loan) box.innerHTML = dRow('🚙', 'รถสำรอง', `${[loan.carModel, loan.carPlate].filter(Boolean).join(' ')} กำหนดคืน ${formatDate(loan.returnDate)}`)
      else if (j.status !== 'delivered') {
        box.innerHTML = '<button class="btn btn-ghost btn-sm" id="j-lend">🚙 ให้ยืมรถสำรอง</button>'
        document.getElementById('j-lend').addEventListener('click', () => { document.querySelector('.modal-overlay')?.remove(); navigate('/service/loaner?job=' + encodeURIComponent(j.jobNo)) })
      }
    }).catch(() => {})
    drawRights(j)
    document.getElementById('j-wait')?.addEventListener('click', async () => {
      if (!wait) await loadWait()
      const line = (x = {}) => `<div class="jw-line" style="display:flex;gap:8px;margin-bottom:8px;overflow-x:visible"><input class="input jw-name" style="flex:1;min-width:0" list="jw-list" autocomplete="off" placeholder="ชื่ออะไหล่" aria-label="ชื่ออะไหล่" value="${escHtml(x.name || '')}"><input class="input jw-qty" type="number" min="1" inputmode="numeric" aria-label="จำนวน" style="width:76px;flex:none" value="${x.qty || 1}"></div>`
      const { el } = openModal({ title: '📦 รออะไหล่ชิ้นไหน', size: 'sm', confirmText: 'บันทึก', body: `<div id="jw-lines">${(j.waitParts?.length ? j.waitParts : [{}]).map(line).join('')}</div><button type="button" class="btn btn-sm btn-ghost" id="jw-add">+ เพิ่มอีกชิ้น</button>
        <datalist id="jw-list">${wait.stock.map(p => `<option value="${escHtml(p.name || '')}">เหลือ ${Number(p.qty) || 0}</option>`).join('')}</datalist><div style="font-size:0.78rem;color:var(--text-muted);margin-top:8px">ระบบบอกให้ว่าสั่งหรือยัง และเมื่อไหร่ซ่อมต่อได้</div>`,
        async onConfirm() {
          const parts = waitList([...el.querySelectorAll('.jw-line')].map(l => ({ name: l.querySelector('.jw-name').value, qty: l.querySelector('.jw-qty').value })), wait.stock)
          if (!parts.length) { showToast('ใส่ชื่ออะไหล่ที่รอ', 'warning'); return false }
          const patch = { status: 'waiting_parts', waitParts: parts, waitSince: j.status === 'waiting_parts' && j.waitSince || todayBangkok() }
          try { await updateDocData('job_cards', j.id, patch) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
          Object.assign(j, patch); updateStats(); applyFilter(); document.querySelectorAll('.modal-overlay').forEach(m => m.remove())
          const none = waitOf(j)?.items.filter(i => i.st === 'none').length
          showToast(none ? `⏳ รออะไหล่ ยังไม่ได้สั่ง ${none} รายการ ไปสั่งที่หน้าสั่งอะไหล่` : '⏳ รออะไหล่', none ? 'warning' : 'success', 6000)
        } })
      el.querySelector('#jw-add').addEventListener('click', () => el.querySelector('#jw-lines').insertAdjacentHTML('beforeend', line()))
    })
    document.getElementById('j-advance')?.addEventListener('click', async () => {
      if (!next) return
      // (v1.0.3342) งานซ่อมเสร็จ ถามสาเหตุและวิธีแก้ครั้งเดียว ใช้ต่อในใบเคลมและเป็นคำใบ้ให้คันต่อไป เว้นว่างได้
      const note = next === 'qc' && needsNote(j) ? await askRepairNote(j) : {}
      if (!note) return
      try {
        const stamp = { ...statusStamp(j, next), ...note }
        await updateDocData('job_cards', j.id, { status: next, ...stamp })
        Object.assign(j, stamp); j.status = next; showToast(`→ ${JOB_STATUS[next]?.label ?? '-'}`, 'success')
        document.querySelector('.modal-overlay')?.remove(); updateStats(); applyFilter()
        if (next === 'delivered') { setNextServiceReminder(j); if (loan) showToast(`🚙 อย่าลืมรับรถสำรอง ${loan.carPlate || ''} คืนจากลูกค้า`, 'warning') }
      } catch { showToast('เกิดข้อผิดพลาด','error') }
    })
    // (v1.0.1372) รถเสร็จแล้ว → แจ้งลูกค้าเองได้ทันที (ผูก LINE = ส่ง LINE ฟรี · ไม่ผูก = SMS) แม้ยังไม่เปิดสวิตช์แจ้งอัตโนมัติ
    // จด lineReadySent ไว้ → ระบบแจ้งอัตโนมัติจะไม่ส่งซ้ำ
    document.getElementById('j-ready')?.addEventListener('click', async e => {
      const btn = e.currentTarget
      btn.disabled = true
      let prefs = null
      try { prefs = await loadContactPrefs() } catch { prefs = null }
      const via = lineUidFor(j.phone, prefs) ? 'LINE' : 'SMS'
      const name = String(j.custName || '').trim().replace(/^คุณ/, '').split(/\s+/)[0]
      const text = jobReadyText({ name: /^ลูกค้า/.test(name) ? '' : name, model: [j.brand, j.model].filter(Boolean).join(' ').trim(), plate: j.plate })
      const ok = await confirmDialog({ title: '💬 แจ้งลูกค้ารถเสร็จ', message: `ส่งทาง ${via} ถึง ${j.custName || j.phone}:\n\n${text}`, confirmText: `ส่ง ${via}` })
      if (!ok) { btn.disabled = false; return }
      try {
        const used = await sendToCustomer(j.phone, text, prefs)
        await updateDocData('job_cards', j.id, { lineReadySent: true, readyNotifiedVia: used, readyNotifiedAt: new Date().toISOString() }).catch(() => {})
        j.lineReadySent = true
        btn.remove()
        showToast(`✅ แจ้งลูกค้าทาง ${used} แล้ว`, 'success')
      } catch (err) { btn.disabled = false; showToast('❌ ส่งไม่สำเร็จ: ' + (err?.message || err), 'error') }
    })
    document.getElementById('j-print')?.addEventListener('click', () => printJobCard(j, { typeLabel: JOB_TYPE[j.type] || '', statusLabel: st.label }))
    document.getElementById('j-edit')?.addEventListener('click', () => { document.querySelector('.modal-overlay')?.remove(); openForm(j) })
    document.getElementById('j-delete')?.addEventListener('click', () => deleteJob(j))
  }

  function askRepairNote(j) {
    return new Promise(resolve => {
      const { el } = openModal({
        title: '🔧 ซ่อมแล้ว พบอะไร แก้อย่างไร', size: 'sm', confirmText: 'ส่งตรวจคุณภาพ',
        body: `<div style="font-size:0.85rem;color:var(--text-muted);margin-bottom:10px">${escHtml(j.desc || '')}</div>
          <div class="input-group"><label class="input-label" for="rn-cause">สาเหตุที่พบ</label><input class="input" id="rn-cause" placeholder="เช่น ขั้วต่อหลวม"></div>
          <div class="input-group"><label class="input-label" for="rn-fix">วิธีแก้</label><input class="input" id="rn-fix" placeholder="เช่น เปลี่ยนขั้วต่อและทดสอบ"></div>
          <div style="font-size:0.75rem;color:var(--text-muted)">ใช้ในใบเคลมค่ายและขึ้นเป็นคำใบ้เมื่อมีรถอาการเดียวกัน เว้นว่างแล้วกดต่อได้</div>`,
        onConfirm() { const v = id => el.querySelector(id).value.trim(); resolve({ ...(v('#rn-cause') ? { cause: v('#rn-cause') } : {}), ...(v('#rn-fix') ? { fix: v('#rn-fix') } : {}) }) },
        onClose: () => resolve(null),
      })
    })
  }

  async function moveStock(moves) {
    const r = await Promise.allSettled(moves.map(m => incrementField('parts', m.partId, 'qty', m.delta)))
    return r.every(x => x.status === 'fulfilled')
  }

  // (v1.0.3360) รถคันนี้มีสิทธิ์ฟรีหรือแพ็กเกจที่ซื้อไว้เหลืออยู่ไหม กดใช้กับใบงานนี้ได้เลย
  const loadRights = async car => rightsOf(car, await listDocs('service_rights', [], 'createdAt', 'desc', 2000).catch(() => []))
  const rightLine = r => `🎫 ${escHtml(r.name)} เหลือ ${rightLeft(r)} จาก ${Number(r.total) || 0} ครั้ง${r.expires ? ` ใช้ได้ถึง ${formatDate(r.expires)}` : ''}`
  async function drawRights(j) {
    const today = todayBangkok(), rows = (await loadRights(j)).filter(r => usedInJob(r, j.id) || rightLive(r, today)), box = document.getElementById('j-rights')
    if (!box || !rows.length) return
    box.innerHTML = rows.map(r => `<div style="background:var(--surface-2);padding:10px;border-radius:var(--radius-md);font-size:0.85rem;margin-bottom:8px">${rightLine(r)}<br>${usedInJob(r, j.id) ? `<b style="color:var(--success)">ใช้กับใบงานนี้แล้ว</b> <button class="btn btn-ghost btn-xs j-unuse" data-id="${escHtml(r.id)}">เอาออก</button>` : `<button class="btn btn-secondary btn-sm j-use" data-id="${escHtml(r.id)}" style="margin-top:6px">ใช้ 1 ครั้งกับใบงานนี้</button>`}</div>`).join('')
    box.querySelectorAll('button').forEach(b => b.addEventListener('click', async () => {
      const r = rows.find(x => x.id === b.dataset.id), un = b.classList.contains('j-unuse'), u = un ? { patch: { used: usedOf(r).filter(x => x.jobId !== j.id) } } : useRight(r, { today, jobId: j.id, jobNo: j.jobNo || '', by: myName() })
      if (u.bad) return showToast(u.bad, 'warning')
      b.disabled = true
      try { await updateDocData('service_rights', r.id, u.patch); showToast(un ? 'คืนสิทธิ์แล้ว' : jobTotal(j) > 0 ? '✅ ใช้สิทธิ์แล้ว ถ้าส่วนไหนฟรี ปรับค่าแรงหรืออะไหล่ในใบงานด้วย' : '✅ ใช้สิทธิ์แล้ว', 'success'); drawRights(j) } catch { b.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
  }

  function openForm(existing = null, prefill = null) {
    const isEdit = !!existing, opened = { ...existing } // ค่าตอนเปิดฟอร์ม
    const today = todayBangkok()
    const { el, close } = openModal({
      title: isEdit ? '✏️ แก้ไข Job Card' : '➕ เปิด Job Card ใหม่', size: 'lg',
      body: `
        <div style="display:flex;flex-direction:column;gap:12px">
          ${prefill?.customerId ? `<div style="font-size:0.76rem;color:var(--primary);background:var(--primary-dim);padding:6px 10px;border-radius:8px">🔗 เชื่อมกับลูกค้า: ${escHtml(prefill.custName||'')}</div>` : ''}
          ${prefill?.vehicleId ? `<div style="font-size:0.76rem;color:var(--primary);background:var(--primary-dim);padding:6px 10px;border-radius:8px">🔗 เชื่อมกับรถในสต็อก: ${escHtml(`${prefill.brand||''} ${prefill.model||''}`.trim())} (VIN ${escHtml(prefill.vin||'')})</div>` : ''}
          <div class="grid-2">
            <div class="input-group"><label class="input-label">ทะเบียน</label><input class="input" id="jf-plate" placeholder="เคยเข้าศูนย์แล้ว ใส่ทะเบียนช่องเดียวพอ" value="${escHtml(existing?.plate||prefill?.plate||'')}"></div>
            <div class="input-group"><label class="input-label">VIN</label><input class="input" id="jf-vin" value="${escHtml(existing?.vin||prefill?.vin||'')}"></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="jf-cust" value="${escHtml(existing?.custName||prefill?.custName||'')}"><span class="input-error" id="jf-cust-e"></span></div>
            <div class="input-group"><label class="input-label">โทร</label><input class="input" id="jf-phone" value="${escHtml(existing?.phone||prefill?.phone||'')}"></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">ยี่ห้อ</label><input class="input" id="jf-brand" value="${escHtml(existing?.brand||prefill?.brand||'')}"></div>
            <div class="input-group"><label class="input-label">รุ่น</label><input class="input" id="jf-model" value="${escHtml(existing?.model||prefill?.model||'')}"></div>
          </div>
          <div class="input-group"><label class="input-label">เลขไมล์</label><input class="input" type="number" id="jf-mileage" inputmode="numeric" placeholder="กม." value="${__escA(existing?.mileage || prefill?.mileage || '')}"></div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">ประเภทงาน</label>
              <select class="input" id="jf-type">
                ${keepOpt(existing?.type, Object.keys(JOB_TYPE))}${Object.entries(JOB_TYPE).map(([k,v]) => `<option value="${__escA(k)}" ${(existing ? existing.type : JOB_TYPE[prefill?.type] ? prefill.type : 'service')===k?'selected':''}>${v}</option>`).join('')}
              </select>
            </div>
            <div class="input-group"><label class="input-label">เบย์</label>
              <select class="input" id="jf-bay">
                <option value="">ยังไม่เข้าช่อง</option>${keepOpt(existing?.bay, BAYS, existing)}${BAYS.map(b => `<option value="${__escA(b)}" ${existing?.bay===b?'selected':''}>${b}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">ช่างรับผิดชอบ</label><input class="input" id="jf-tech" value="${escHtml(existing?.techName||'')}"></div>
            <div class="input-group"><label class="input-label">ค่าแรง (บาท)</label><input class="input" type="number" id="jf-labor" value="${__escA(existing?.labor||prefill?.labor||0)}"></div>
          </div>
          <div class="input-group"><label class="input-label">รายละเอียดงาน *</label><textarea class="input" id="jf-desc" rows="3">${escHtml(existing?.desc||prefill?.desc||'')}</textarea><span class="input-error" id="jf-desc-e"></span></div>
          ${isEdit && (existing.type !== 'service' || repairText(existing)) ? `<div class="grid-2"><div class="input-group"><label class="input-label">สาเหตุที่พบ</label><input class="input" id="jf-cause" value="${escHtml(existing.cause || '')}"></div><div class="input-group"><label class="input-label">วิธีแก้</label><input class="input" id="jf-fix" value="${escHtml(existing.fix || '')}"></div></div>` : ''}
          <div id="jf-rights"></div>
          <div id="jf-plan"></div>
          <div class="input-group" id="jf-parts"></div>
          <div class="input-group"><label class="input-label">สถานะ</label>
            <select class="input" id="jf-status">
              ${keepOpt(existing?.status, Object.keys(JOB_STATUS))}${Object.entries(JOB_STATUS).map(([k,v]) => `<option value="${__escA(k)}" ${existing?.status===k?'selected':''}>${v.label}</option>`).join('')}
            </select>
          </div>
        </div>
      `,
      footer: `<button class="btn btn-secondary" id="jfc">ยกเลิก</button><button class="btn btn-primary" id="jfs">💾 บันทึก</button>`
    })
    el.querySelector('#jfc').addEventListener('click', close)
    // (v1.0.3265) อะไหล่ที่ใช้ → เลือกจากคลัง ตัด/คืนสต็อกตามส่วนต่างตอนบันทึก
    const laborEl = el.querySelector('#jf-labor')
    let stock = [], partsEd = mountJobParts(el.querySelector('#jf-parts'), { initial: existing?.parts || prefill?.parts || [], before: existing?.parts || [], labor: () => Number(laborEl.value) || 0 })
    laborEl.addEventListener('input', () => partsEd.refresh())
    const stockReady = listDocs('parts', companyScopeFilters(), 'name', 'asc', 1000).then(rows => {
      stock = rows.filter(p => !p.deleted)
      if (stock.length && el.isConnected) partsEd = mountJobParts(el.querySelector('#jf-parts'), { stock, initial: partsEd.value(), before: existing?.parts || [], labor: () => Number(laborEl.value) || 0 })
    }).catch(() => {})
    // (v1.0.3312) งานเช็กระยะ: เติมอะไหล่ ค่าแรง และรายการตรวจจากตารางของรุ่นนี้ ไม่ต้องพิมพ์เอง
    const planBox = el.querySelector('#jf-plan'), val = id => el.querySelector(id).value.trim()
    let picked = '', filled = ''
    const drawPlan = async () => {
      const steps = val('#jf-type') === 'service' && val('#jf-model') ? stepsFor(await loadSteps(), { brand: val('#jf-brand'), model: val('#jf-model') }) : []
      if (!el.isConnected) return
      const cur = steps.find(s => s.id === picked) || dueStep(steps, Number(val('#jf-mileage'))) || steps[0]
      const html = !steps.length ? '' : `<label class="input-label" for="jf-step">เช็กระยะเท่าไหร่ <span style="font-weight:400;color:var(--text-muted)">(ตาราง ${escHtml(carOf(cur))})</span></label><div style="display:flex;gap:8px;flex-wrap:wrap"><select class="input" id="jf-step" style="flex:1 1 180px;min-width:0">${steps.map(s => `<option value="${escHtml(s.id)}" ${s === cur ? 'selected' : ''}>${escHtml(stepLabel(s))}</option>`).join('')}</select><button type="button" class="btn btn-secondary" id="jf-fill" ${filled === cur.id ? 'disabled' : ''}>${filled === cur.id ? '✅ เติมแล้ว' : '✨ เติมรายการให้'}</button></div>`
      if (html === drawPlan.last) return // ไม่เปลี่ยน = ไม่วาดใหม่ (ไม่งั้นปุ่มหายระหว่างที่กำลังกด)
      drawPlan.last = html; planBox.innerHTML = html
      planBox.querySelector('#jf-step')?.addEventListener('change', e => { picked = e.target.value; drawPlan() })
      planBox.querySelector('#jf-fill')?.addEventListener('click', async () => {
        await stockReady
        const f = fillFrom(cur, name => matchPart({ name }, stock)), have = partsEd.value(), desc = el.querySelector('#jf-desc')
        partsEd = mountJobParts(el.querySelector('#jf-parts'), { stock, initial: [...have, ...f.parts.filter(p => !have.some(h => p.partId ? h.partId === p.partId : h.name === p.name))], before: existing?.parts || [], labor: () => Number(laborEl.value) || 0 })
        if (!(Number(laborEl.value) > 0) && f.labor) laborEl.value = f.labor
        if (!desc.value.includes(f.desc)) desc.value = [desc.value.trim(), f.desc].filter(Boolean).join('\n')
        partsEd.refresh(); filled = cur.id; drawPlan()
        showToast('เติมรายการแล้ว ตรวจอีกครั้งก่อนบันทึก', 'success')
      })
    }
    ;['#jf-type', '#jf-model', '#jf-brand', '#jf-mileage'].forEach(id => el.querySelector(id).addEventListener('change', drawPlan))
    drawPlan()
    let oldJob = null
    if (!isEdit) {
      // (v1.0.3399) รถที่เคยเข้าศูนย์แล้ว ใส่ทะเบียนช่องเดียว ที่เหลือเติมจากใบงานล่าสุด
      el.querySelector('#jf-plate').addEventListener('change', () => {
        const p = plateKey(val('#jf-plate')), last = p ? jobs.filter(j => plateKey(j.plate) === p).sort((a, b) => Number(toDate(b.createdAt)) - Number(toDate(a.createdAt)))[0] : null
        const empty = last && Object.entries({ '#jf-cust': last.custName, '#jf-phone': last.phone, '#jf-brand': last.brand, '#jf-model': last.model, '#jf-vin': last.vin }).filter(([id, v]) => v && !val(id))
        oldJob = last && (!val('#jf-cust') || val('#jf-cust') === last.custName) ? last : null
        if (!oldJob || !empty.length) return
        empty.forEach(([id, v]) => { el.querySelector(id).value = v })
        ;['#jf-phone', '#jf-model'].forEach(id => el.querySelector(id).dispatchEvent(new Event('change')))
        showToast(`เติมจากใบงาน ${last.jobNo} ให้แล้ว`, 'success')
      })
      const tell = async () => {
        const rows = val('#jf-plate') || val('#jf-phone') ? (await loadRights({ plate: val('#jf-plate'), phone: val('#jf-phone') })).filter(r => rightLive(r, today)) : []
        if (el.isConnected) el.querySelector('#jf-rights').innerHTML = rows.length ? `<div style="background:var(--surface-2);padding:10px;border-radius:var(--radius-md);font-size:0.85rem">${rows.map(rightLine).join('<br>')}<br><small style="color:var(--text-muted)">บันทึกแล้วเปิดใบงานนี้เพื่อกดใช้สิทธิ์</small></div>` : ''
      }
      ;['#jf-plate', '#jf-phone'].forEach(id => el.querySelector(id).addEventListener('change', tell))
      tell()
    }
    el.querySelector('#jfs').addEventListener('click', async () => {
      const cust = el.querySelector('#jf-cust').value.trim()
      const desc = el.querySelector('#jf-desc').value.trim()
      if (!cust) { el.querySelector('#jf-cust-e').textContent = 'กรุณาระบุ'; return }
      if (!desc) { el.querySelector('#jf-desc-e').textContent = 'กรุณาระบุ'; return }
      const km = Number(val('#jf-mileage')) || 0, was = Number(oldJob?.mileage) || 0
      if (km && was > km && !await confirmDialog({ title: 'เลขไมล์น้อยกว่าครั้งก่อน', message: `ครั้งก่อน ${was.toLocaleString('en-US')} กม. ครั้งนี้ ${km.toLocaleString('en-US')} กม. ถูกแล้วใช่ไหม`, confirmText: 'ถูกแล้ว', cancelText: 'กลับไปแก้' })) return
      const btn = el.querySelector('#jfs'); btn.disabled = true
      await Promise.race([stockReady, new Promise(r => setTimeout(r, 5000))])
      const newParts = partsEd.value(), moves = stockMoves(existing?.parts, newParts), over = overdrawn(moves, stock)
      if (over.length) { showToast(`❗ อะไหล่ในคลังไม่พอ: ${over.map(o => `${o.name} เหลือ ${o.have}`).join(' · ')}`, 'error'); btn.disabled = false; return }
      btn.innerHTML = '<span class="spinner spinner-sm"></span>'
      // (v1.0.1339) เดิมตัวนับเริ่มที่ 5 ทุกครั้งที่เปิดหน้า → ใบงานใหม่ได้เลขซ้ำกัน · ตอนนี้ใช้เลขมากสุดของปีนั้น +1
      const jobNo = isEdit ? existing.jobNo : nextDocNo('JOB', jobs.map(x => x.jobNo))
      const data = {
        // (v1.0.474) ติด companyId ตอนสร้างใหม่เท่านั้น (isEdit ไม่ต้องเติม — updateDocData merge ไม่ทับ
        // companyId เดิมอยู่แล้วถ้าไม่ส่งไป) แพทเทิร์นเดียวกับที่แก้ไว้แล้วใน Bookings.js/Customers.js (v1.0.472)
        ...(isEdit ? {} : { companyId: myEffectiveCompanyId() }),
        jobNo, custName: cust, phone: el.querySelector('#jf-phone').value.trim(),
        brand: el.querySelector('#jf-brand').value.trim(), model: el.querySelector('#jf-model').value.trim(),
        plate: el.querySelector('#jf-plate').value.trim(), vin: el.querySelector('#jf-vin').value.trim(),
        mileage: Number(el.querySelector('#jf-mileage').value)||0,
        type: el.querySelector('#jf-type').value, bay: el.querySelector('#jf-bay').value,
        techName: el.querySelector('#jf-tech').value.trim(), labor: Number(el.querySelector('#jf-labor').value)||0,
        desc, status: el.querySelector('#jf-status').value,
        ...(el.querySelector('#jf-cause') ? { cause: val('#jf-cause'), fix: val('#jf-fix') } : {}),
        parts: newParts, partsCost: newParts.reduce((s, p) => s + p.price * p.qty, 0), createdAt: existing?.createdAt || new Date().toISOString(),
        customerId: existing?.customerId || prefill?.customerId || [...el.querySelectorAll('[data-cp-done]')].at(-1)?.dataset.cpDone || (oldJob?.custName === cust && oldJob.customerId) || null,
        vehicleId: existing?.vehicleId || prefill?.vehicleId || oldJob?.vehicleId || null,
        ...(prefill?.estimateId ? { estimateId: prefill.estimateId } : {}),
      }
      // (v1.0.1433) เปลี่ยนเป็นเสร็จ/ส่งคืนจากฟอร์ม → บันทึกเวลาเสร็จด้วย (ใช้คำนวณ "ปกติเสร็จในกี่วัน")
      Object.assign(data, statusStamp(existing || {}, data.status))
      try {
        if (isEdit) { const patch = onlyChanged(data, opened); if (Object.keys(patch).length) await updateDocData('job_cards', existing.id, patch); Object.assign(existing, patch) }
        else { const id = await createDoc('job_cards', data); jobs.unshift({ ...data, id }); if (prefill?.estimateId) await updateDocData('repair_estimates', prefill.estimateId, { status: 'job', jobId: id, jobNo }).catch(() => {}) }
        const stockOk = await moveStock(moves)
        if (stockOk) showToast((isEdit ? 'แก้ไขแล้ว' : '✅ เปิด Job Card แล้ว') + (moves.length ? ' และปรับสต็อกอะไหล่แล้ว' : ''), 'success')
        else showToast('บันทึกใบงานแล้ว แต่ปรับสต็อกอะไหล่ไม่ครบ — เช็กยอดที่หน้าคลังอะไหล่', 'error', 7000)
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
          <div class="page-title">🗂️ งานซ่อม</div>
          <div style="display:flex;gap:12px;align-items:center">
            <span class="page-subtitle" id="job-total">กำลังโหลด...</span>
            <span style="font-size:0.8rem;color:var(--accent)" id="job-revenue"></span>
          </div>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary btn-sm" id="job-export">📥 ส่งออก</button>
          <button class="btn btn-primary" id="add-job-btn">+ เปิด Job Card</button>
        </div>
      </div>
      </section>

      ${ownScopeActive ? `
      <div id="job-scope-banner" style="padding:8px 14px;background:var(--primary)11;border:1px solid var(--primary)33;border-radius:var(--radius-sm);margin-bottom:12px;font-size:0.76rem;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <span>🔒 ${myTeamNames.size > 1 ? `กำลังแสดงเฉพาะ Job Card ของคุณและทีมที่ดูแล (${myTeamNames.size} คน)` : `กำลังแสดงเฉพาะ Job Card ที่คุณเป็นช่างรับผิดชอบ (ช่าง = "${escHtml(myDisplayName)}")`}</span>
      </div>
      ` : ''}

      <!-- Status Pills -->
      <div id="job-slow"></div>
      <div id="job-pills" class="chip-scroll" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px;overflow-x:auto;padding-bottom:4px">
        <button class="btn btn-sm jf-btn btn-primary" data-sf="all">ทั้งหมด</button>
        ${Object.entries(JOB_STATUS).map(([k,v]) => `
          <button class="btn btn-sm jf-btn btn-secondary" data-sf="${k}" style="white-space:nowrap">
            ${v.label} <span id="jstat-${k}" style="margin-left:4px;font-weight:700">0</span>
          </button>
        `).join('')}
      </div>

      <!-- Search -->
      <div class="card mb-4" id="job-search-card" style="padding:10px 16px">
        <div style="position:relative">
          <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--text-muted)">🔍</span>
          <input class="input" id="job-search" placeholder="ค้นหา เลขงาน ลูกค้า รถ ทะเบียน..." style="padding-left:32px">
        </div>
      </div>

      <div id="jobs-content">
        ${[...Array(4)].map(() => `<div class="skeleton" style="height:44px;border-radius:6px;margin-bottom:8px"></div>`).join('')}
      </div>
    </div>
  `

  document.getElementById('add-job-btn').addEventListener('click', () => openForm())
  if (prefillData) openForm(null, prefillData)
  document.getElementById('job-search').addEventListener('input', e => { search = e.target.value.toLowerCase(); applyFilter() })
  document.getElementById('job-export').addEventListener('click', () => {
    exportToExcel(jobs.map(j => ({ เลขงาน:j.jobNo, ลูกค้า:j.custName, โทร:j.phone, รถ:carOf(j), ทะเบียน:j.plate, ประเภท:JOB_TYPE[j.type]||j.type, สถานะ:JOB_STATUS[j.status]?.label||j.status, ช่าง:j.techName, เบย์:j.bay, ค่าแรง:j.labor, วันที่:formatDate(j.createdAt) })), `jobs-${todayBangkok()}.xlsx`, 'Job Cards')
  })
  document.querySelectorAll('.jf-btn').forEach(btn => btn.addEventListener('click', () => {
    statusFilter = btn.dataset.sf
    document.querySelectorAll('.jf-btn').forEach(b => b.className = `btn btn-sm jf-btn ${b.dataset.sf === statusFilter ? 'btn-primary' : 'btn-secondary'}`)
    applyFilter()
  }))

  return function cleanupJobCards() { unsubJobs(); offCompanyFilter() }
}

function dRow(icon, label, value) {
  return `<div style="font-size:0.83rem;display:flex;gap:6px"><span>${icon}</span><span style="color:var(--text-muted);min-width:80px;flex-shrink:0">${label}</span><span style="color:var(--text-2)">${escHtml(String(value ?? ''))}</span></div>`
}
