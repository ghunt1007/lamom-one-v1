/**
 * Pickup & Delivery — บริการรับ-ส่งรถลูกค้า
 * Route: /service/pickup
 */
import { needNum } from '../../utils/numInput.js'
import { formatDate, timeAgo, ymdBangkok, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { callLink } from '../../utils/callLink.js'

const PD_STATUS = {
  scheduled: { label: 'นัดแล้ว', color: 'secondary', icon: '📅' },
  enroute:   { label: 'คนขับกำลังไป', color: 'primary', icon: '🚗' },
  picked:    { label: 'รับรถแล้ว', color: 'warning', icon: '✅' },
  servicing: { label: 'อยู่ศูนย์บริการ', color: 'warning', icon: '🔧' },
  returning: { label: 'กำลังส่งคืน', color: 'primary', icon: '🔙' },
  completed: { label: 'ส่งคืนแล้ว', color: 'success', icon: '🏁' },
}

const PD_TYPE = {
  pickup:   { label: 'รับรถมาซ่อม', icon: '📥' },
  delivery: { label: 'ส่งรถคืน', icon: '📤' },
  both:     { label: 'รับ-ส่งครบวงจร', icon: '🔄' },
}

const NEXT = { scheduled: 'enroute', enroute: 'picked', picked: 'servicing', servicing: 'returning', returning: 'completed' }

export default async function CourtesyCarPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let jobs = []
  // (v1.0.538) เดิม DRIVERS hardcode ชื่อคนขับปลอม 2 คนเสมอ — งานรับ-ส่งรถจริงที่มอบหมายผ่านฟอร์มนี้จะผูก
  // กับคนขับปลอมเสมอ (ไม่มีแผนก "คนขับ" แยกในระบบ HR จึงดึงพนักงานที่ยังทำงานอยู่ทั้งหมดมาให้เลือกแทน)
  let DRIVERS = []
  let loading = true

  async function loadData() {
    loading = true
    try { jobs = await listDocs('courtesy_car_jobs', companyScopeFilters(), 'scheduledAt', 'desc', 500) } catch (e) { jobs = [] }
    try {
      const staff = await listDocs('staff', companyScopeFilters(), 'createdAt', 'desc', 500)
      DRIVERS = staff.filter(s => !s.deleted && s.status !== 'inactive').map(s => ((s.firstName || '') + ' ' + (s.lastName || '')).trim() || s.name || 'พนักงาน')
    } catch { DRIVERS = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const active = jobs.filter(j => j.status !== 'completed').length
    const todayJobs = jobs.filter(j => j.scheduledAt && ymdBangkok(j.scheduledAt) === todayBangkok()).length
    const totalKm = jobs.reduce((a, j) => a + j.distance * (j.type === 'both' ? 2 : 1), 0)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🚗 Pickup & Delivery</div>
            <div class="page-subtitle">บริการรับ-ส่งรถลูกค้า — ฟรีในรัศมี 10 กม.</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-pd-btn">+ นัดรับ-ส่ง</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('🔄 งานวันนี้', todayJobs, 'primary')}
          ${kpi('🚗 กำลังดำเนินการ', active, active > 0 ? 'warning' : 'success')}
          ${kpi('🛣 ระยะทางรวม', totalKm + ' km', 'secondary')}
          ${kpi('👷 คนขับที่เคยมอบหมาย', new Set(jobs.filter(j => j.driver).map(j => j.driver)).size + ' คน', 'secondary')}
        </div>

        <div style="display:flex;flex-direction:column;gap:10px">
          ${jobs.map(j => {
            const ps = PD_STATUS[j.status]
            const pt = PD_TYPE[j.type]
            const next = NEXT[j.status]
            const isFree = j.distance <= 10
            return `<div class="card" style="padding:13px 14px;--tone:var(--${ps?.color ?? 'secondary'})">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:6px">
                <div>
                  <div style="font-weight:700;font-size:0.86rem">${escHtml(j.plate)} — ${escHtml(j.customer)} <span style="font-size:0.7rem;color:var(--text-muted)">${callLink(j.phone, j.customer)}</span></div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">📍 ${escHtml(j.address)} (${j.distance} km ${isFree ? '— ฟรี' : '— คิดเพิ่ม'})</div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">🔧 ${escHtml(j.service)}</div>
                  ${j.driver ? `<div style="font-size:0.72rem;color:var(--text-muted)">👷 ${escHtml(j.driver)}</div>` : ''}
                </div>
                <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
                  <span class="badge badge-${ps?.color ?? 'secondary'}" style="font-size:0.62rem">${ps?.icon ?? ''} ${ps?.label ?? '-'}</span>
                  <span class="badge badge-secondary" style="font-size:0.6rem">${pt?.icon ?? ''} ${pt?.label ?? '-'}</span>
                  <span style="font-size:0.68rem;color:var(--text-muted)">${timeAgo(j.scheduledAt)}</span>
                </div>
              </div>
              <div style="display:flex;gap:6px">
                ${j.status === 'scheduled' && !j.driver ? `<button class="btn btn-xs btn-primary assign-btn" data-id="${j.id}">👷 มอบหมายคนขับ</button>` : ''}
                ${next && j.driver ? `<button class="btn btn-xs btn-${PD_STATUS[next]?.color ?? 'secondary'} next-btn" data-id="${j.id}">${PD_STATUS[next]?.icon ?? ''} → ${PD_STATUS[next]?.label ?? '-'}</button>` : ''}
              </div>
            </div>`
          }).join('')}
        </div>
      </div>
    `

    container.querySelectorAll('.assign-btn').forEach(b => b.addEventListener('click', () => {
      const j = jobs.find(x => x.id === b.dataset.id)
      if (!DRIVERS.length) { showToast('❗ ยังไม่มีข้อมูลพนักงานในระบบ', 'error'); return }
      if (j) openModal({
        title: '👷 มอบหมายคนขับ',
        size: 'sm',
        body: `<div class="input-group"><label class="input-label">คนขับ</label>
          <select class="input" id="pd-driver">${DRIVERS.map(d=>`<option>${d}</option>`).join('')}</select></div>`,
        async onConfirm() {
          const driver = document.getElementById('pd-driver')?.value || DRIVERS[0]
          try {
            await updateDocData('courtesy_car_jobs', j.id, { driver })
            showToast('👷 มอบหมายแล้ว', 'success')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        }
      })
    }))
    container.querySelectorAll('.next-btn').forEach(b => b.addEventListener('click', async () => {
      const j = jobs.find(x => x.id === b.dataset.id)
      if (!j) return
      const nextStatus = NEXT[j.status]
      try {
        await updateDocData('courtesy_car_jobs', j.id, { status: nextStatus })
        if (nextStatus === 'completed') showToast('🏁 ส่งรถคืนเรียบร้อย', 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    document.getElementById('add-pd-btn')?.addEventListener('click', () => {
      openModal({
        title: '+ นัดรับ-ส่งรถ',
        size: 'md',
        body: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="input-group"><label class="input-label">ลูกค้า *</label><input class="input" id="pd-name"></div>
          <div class="input-group"><label class="input-label">ทะเบียน</label><input class="input" id="pd-plate"></div>
          <div class="input-group" style="grid-column:1/-1"><label class="input-label">ที่อยู่รับ/ส่ง</label><input class="input" id="pd-address"></div>
          <div class="input-group"><label class="input-label">ระยะทาง (กม.) *</label><input class="input" type="number" id="pd-distance" min="0"></div>
          <div class="input-group"><label class="input-label">ประเภท</label>
            <select class="input" id="pd-type">${Object.entries(PD_TYPE).map(([k,v])=>`<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}</select>
          </div>
          <div class="input-group" style="grid-column:1/-1"><label class="input-label">งานบริการ</label><input class="input" id="pd-service"></div>
        </div>`,
        async onConfirm() {
          const name = document.getElementById('pd-name')?.value?.trim()
          if (!name) { showToast('❗ กรุณากรอกชื่อ', 'error'); return false }
          const distance = needNum('#pd-distance', 'ระยะทาง'); if (distance === null) return false
          try {
            await createDoc('courtesy_car_jobs', { customer:name, phone:'—', plate:document.getElementById('pd-plate')?.value||'—', address:document.getElementById('pd-address')?.value||'—', distance, type:document.getElementById('pd-type')?.value||'pickup', status:'scheduled', driver:null, scheduledAt:new Date().toISOString(), service:document.getElementById('pd-service')?.value||'—', companyId: myEffectiveCompanyId() })
            showToast('✅ นัดรับ-ส่งแล้ว', 'success')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        }
      })
    })
  }

  await loadData()
}

