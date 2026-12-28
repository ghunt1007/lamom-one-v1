/**
 * ตารางงานช่าง — ใครทำคันไหนอยู่ ใครว่าง ใครหยุด และงานไหนยังไม่มีคนรับ
 * Route: /service/technicians
 */
import { formatDate, todayBangkok, addDaysBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listLive, updateDocData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { navigate } from '../../core/router.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { carOf } from '../../utils/carLabel.js'
import { SHIFTS } from '../../utils/workHours.js'
import { JOB_OPEN_STATUS } from '../../utils/apptFacts.js'
import { techBoard } from '../../utils/techBoard.js'

const COL = { job: 'job_cards', appt: 'service_appointments' }, FIELD = { job: 'techName', appt: 'tech' }

export default async function TechnicianSchedulePage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  let day = today, d = null, failed = false

  async function load() {
    const f = companyScopeFilters(), soft = p => p.catch(() => [])
    try {
      const [jobs, appts, staff, shifts, leaves, holidays] = await Promise.all([listLive('job_cards', f, 'createdAt', 'desc', 2000), listLive('service_appointments', [...f, ['date', '>=', today]], 'date', 'asc', 1000),
        soft(listLive('staff', f, 'firstName', 'asc', 500)), soft(listLive('shift_schedules', [...f, ['date', '>=', today]], 'date', 'asc', 3000)), soft(listLive('leave_requests', f, 'createdAt', 'desc', 500)), soft(listLive('holidays', [], 'date', 'asc', 500))])
      d = { jobs, appts, staff, shifts, leaves, holidays }; failed = false
    } catch { failed = true }
    if (container.__routerGen === myGen) render()
  }

  const age = j => { const n = Math.floor((Date.now() - new Date(j.createdAt?.toDate?.() || j.createdAt).getTime()) / 864e5); return n > 0 ? `เปิดมา ${n} วัน` : n === 0 ? 'เปิดวันนี้' : '' }
  const line = (kind, x) => `<button type="button" class="tb-row" data-kind="${kind}" data-id="${escHtml(x.id)}" style="display:flex;width:100%;justify-content:space-between;gap:10px;align-items:center;text-align:left;padding:9px 0;border:0;border-bottom:1px solid var(--border);background:none;color:inherit;font:inherit;cursor:pointer">
      <span style="min-width:0;overflow-wrap:anywhere;font-size:0.84rem"><b>${kind === 'appt' ? `🕘 ${escHtml(x.time || 'ไม่ระบุเวลา')} ` : ''}${escHtml([x.plate, carOf(x)].filter(v => v && v !== '-').join(' · ') || x.custName || x.jobNo || 'ไม่ระบุรถ')}</b>
        <br><span style="font-size:0.76rem;color:var(--text-muted)">${escHtml(kind === 'appt' ? [x.type, x.custName].filter(Boolean).join(' · ') : [x.desc || x.jobNo, age(x)].filter(Boolean).join(' · '))}</span></span>
      <span class="badge" style="flex:none;font-size:0.7rem">${kind === 'appt' ? '📅 นัด' : JOB_OPEN_STATUS[x.status] || escHtml(x.status || '')}</span></button>`
  const lines = p => [...p.appts.map(a => line('appt', a)), ...p.jobs.map(j => line('job', j))].join('')

  function render() {
    if (failed) { container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⚠️</div><div class="empty-title">โหลดข้อมูลไม่สำเร็จ ลองเปิดหน้านี้ใหม่</div></div></div>'; return }
    const b = techBoard({ ...d, day }), wait = b.none.jobs.length + b.none.appts.length
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">👷 ตารางงานช่าง</div><div class="page-subtitle">ใครทำคันไหน ใครว่าง ใครหยุด แตะงานเพื่อมอบหรือเปลี่ยนช่าง</div></div>
          <div class="page-actions"><button class="btn btn-secondary" id="tb-shift">🗓 จัดเวร</button><button class="btn btn-primary" id="tb-jobs">🗂 ใบสั่งซ่อม</button></div>
        </div></section>
        <div class="chip-scroll" style="display:flex;gap:6px;overflow-x:auto;margin-bottom:14px">${Array.from({ length: 7 }, (_, i) => addDaysBangkok(i)).map((x, i) => `<button class="btn btn-sm ${x === day ? 'btn-primary' : 'btn-secondary'} tb-day" data-d="${x}" style="flex:none">${i === 0 ? 'วันนี้' : i === 1 ? 'พรุ่งนี้' : formatDate(x).slice(0, 5)}</button>`).join('')}</div>
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('👷 มาทำงาน', b.working.length + ' คน', 'primary')}
          ${kpi('🙋 ว่างรับงานได้', b.free.length + ' คน', b.free.length ? 'success' : 'secondary')}
          ${kpi('🔧 งานที่ยังไม่เสร็จ', b.none.jobs.length + b.list.reduce((a, p) => a + p.jobs.length, 0) + ' งาน', 'warning')}
          ${kpi('❗ ยังไม่มีช่างรับ', wait + ' งาน', wait ? 'danger' : 'success')}
        </div>
        ${wait ? `<div class="card" style="padding:14px 16px;margin-bottom:14px;--tone:var(--danger)"><b>❗ ยังไม่มีช่างรับ ${wait} งาน</b>${lines(b.none)}</div>` : ''}
        ${b.covered.length ? `<div class="card" style="padding:12px 16px;margin-bottom:14px;font-size:0.85rem;--tone:var(--warning)">⚠️ ${day === today ? 'วันนี้' : formatDate(day)} หยุดแต่มีงานค้าง: ${b.covered.map(p => escHtml(p.name)).join(', ')} แตะงานเพื่อเปลี่ยนช่าง</div>` : ''}
        ${b.list.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:12px;align-items:start">${b.list.map(p => {
          const s = p.shift === 'leave' ? { icon: '🏖', label: 'ลา' } : SHIFTS[p.shift], n = p.jobs.length + p.appts.length
          return `<div class="card" style="padding:14px 16px"><div style="display:flex;justify-content:space-between;gap:10px"><div style="min-width:0"><b>${escHtml(p.name)}</b><div style="font-size:0.76rem;color:var(--text-muted)">${escHtml(p.position || (p.shift ? '' : 'ไม่อยู่ในทะเบียนพนักงาน'))}</div></div>
            <span style="font-size:0.78rem;white-space:nowrap;color:var(--${p.away ? 'text-muted' : 'text-2'})">${s ? `${s.icon} ${s.label}` : ''}</span></div>${n ? lines(p) : `<div style="font-size:0.82rem;color:var(--${p.away ? 'text-muted' : 'success'});margin-top:8px">${p.away ? 'ไม่มีงานค้าง' : 'ว่าง รับงานได้'}</div>`}</div>` }).join('')}</div>`
          : '<div class="empty-state"><div class="empty-icon">👷</div><div class="empty-title">ยังไม่มีรายชื่อช่าง</div><div class="empty-desc">เพิ่มพนักงานฝ่ายบริการที่หน้าพนักงาน ชื่อจะขึ้นที่นี่เอง</div></div>'}
      </div>`
    container.querySelector('#tb-shift').addEventListener('click', () => navigate('/hr/shift'))
    container.querySelector('#tb-jobs').addEventListener('click', () => navigate('/service/jobs'))
    container.querySelectorAll('.tb-day').forEach(x => x.addEventListener('click', () => { day = x.dataset.d; render() }))
    container.querySelectorAll('.tb-row').forEach(x => x.addEventListener('click', () => assign(x.dataset.kind, (x.dataset.kind === 'job' ? d.jobs : d.appts).find(r => r.id === x.dataset.id), b)))
  }

  function assign(kind, x, b) {
    const now = String(x[FIELD[kind]] || '').trim(), n = p => p.jobs.length + p.appts.length
    const pick = [...b.list].sort((p, q) => p.away - q.away || n(p) - n(q))
    openModal({
      title: `👷 ${now ? 'เปลี่ยนช่าง' : 'มอบช่าง'}`, size: 'sm', confirmText: '✅ บันทึก',
      body: `<div style="display:grid;gap:12px"><div><b>${escHtml([x.plate, carOf(x)].filter(v => v && v !== '-').join(' · ') || x.custName || '')}</b><div style="font-size:0.82rem;color:var(--text-muted)">${escHtml(kind === 'job' ? x.desc || x.jobNo || '' : `${formatDate(x.date)} ${x.time || ''} ${x.type || ''}`)}</div></div>
        <div class="input-group" style="margin:0"><label class="input-label" for="tb-who">ช่าง (คนงานน้อยอยู่บน)</label><select class="input" id="tb-who"><option value="">ยังไม่มอบ</option>${pick.map(p => `<option value="${escHtml(p.name)}" ${(p.jobs.includes(x) || p.appts.includes(x)) ? 'selected' : ''}>${escHtml(p.name)} · ${p.away ? 'หยุด' : n(p) ? `${n(p)} งาน` : 'ว่าง'}</option>`).join('')}</select></div></div>`,
      onConfirm: async () => {
        try { await updateDocData(COL[kind], x.id, { [FIELD[kind]]: document.getElementById('tb-who').value }); showToast('✅ บันทึกช่างแล้ว', 'success'); await load() } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      },
    })
  }

  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await load()
}
