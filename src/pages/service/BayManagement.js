/**
 * ช่องซ่อม — ช่องไหนว่าง คันไหนรอ
 * Route: /service/bay
 * (v1.0.3288) ใช้ใบงานซ่อมจริง จ่ายงานที่นี่ = ใบงานเปลี่ยนเป็นกำลังซ่อม และทุกเครื่องเห็นพร้อมกัน
 */
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { watchDocs, listLive, setDocData, updateDocData, softDelete } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { navigate } from '../../core/router.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { bayBoard } from '../../utils/bayBoard.js'
import { normJobStatus } from '../../utils/jobStatus.js'
import { statusStamp } from '../../utils/jobTurnaround.js'
import { timeAgo } from '../../utils/format.js'

const WORD = { waiting: 'รอรับรถ', checkin: 'รับรถแล้ว', diagnosing: 'วินิจฉัย', inprogress: 'กำลังซ่อม', waiting_parts: 'รออะไหล่', qc: 'ตรวจคุณภาพ' }
const TONE = { waiting_parts: 'danger', qc: 'success' }
const field = (label, input) => `<div class="input-group" style="margin:0"><label class="input-label">${label}</label>${input}</div>`
const carText = j => [j.plate, j.model].filter(Boolean).join(' · ') || 'ไม่ระบุรถ'

export default async function BayPage(container) {
  const myGen = container.__routerGen
  let defs = null, jobs = null, techs = []
  const watch = (col, f, by, dir, n, set) => { const off = watchDocs(col, f, by, dir, n, rows => { if (container.__routerGen !== myGen) return off?.(); set(rows); if (defs && jobs) render() }); return off }
  const offBays = watch('service_bays', [], 'id', 'asc', 200, r => { defs = r })
  const offJobs = watch('job_cards', companyScopeFilters(), 'createdAt', 'desc', 500, r => { jobs = r.map(j => ({ ...j, status: normJobStatus(j.status) })) })
  listLive('staff', companyScopeFilters(), 'firstName', 'asc', 500).then(r => { techs = r.filter(s => /บริการ|ช่าง|service/i.test(`${s.dept || ''} ${s.position || ''}`) && s.status !== 'inactive').map(s => [s.firstName, s.lastName].filter(Boolean).join(' ')) }).catch(() => {})

  function render() {
    const { bays, queue, free } = bayBoard(defs, jobs), busy = bays.length - free.length
    const jobLine = j => `<div style="font-weight:600;overflow-wrap:anywhere">${escHtml(carText(j))}</div><div style="font-size:0.8rem;color:var(--text-muted);overflow-wrap:anywhere">${[j.jobNo, j.desc, j.techName].filter(Boolean).map(escHtml).join(' · ')}</div>`
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">🏗 ช่องซ่อม</div><div class="page-subtitle">${queue.length ? `รอเข้าช่อง ${queue.length} คัน` : 'ไม่มีรถรอเข้าช่อง'}</div></div>
          <div class="page-actions"><button class="btn btn-secondary" id="by-add">+ เพิ่มช่อง</button><button class="btn btn-primary" id="by-job">+ เปิดใบงาน</button></div>
        </div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));margin-bottom:16px">
          ${kpi('ว่าง', `${free.length} ช่อง`, 'success')}${kpi('ใช้อยู่', `${busy} ช่อง`, 'primary')}${kpi('รอเข้าช่อง', `${queue.length} คัน`, 'warning')}
        </div>
        ${queue.length || !busy ? `<h2 style="font-size:0.95rem;font-weight:700;margin:0 0 10px">รอเข้าช่อง</h2>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:10px">
          ${queue.map(j => `<div class="card" style="padding:14px;display:flex;gap:10px;align-items:center"><div style="flex:1;min-width:0">${jobLine(j)}<div style="font-size:0.76rem;color:var(--text-muted)">${WORD[j.status]} · ${timeAgo(j.createdAt)}</div></div><button class="btn btn-sm btn-primary" data-in="${escHtml(j.id)}" style="flex:none">เข้าช่อง</button></div>`).join('') || '<div style="color:var(--text-muted);font-size:0.85rem">ใบงานที่รับรถแล้วจะขึ้นที่นี่เอง</div>'}
        </div><div style="height:20px"></div>` : ''}
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(230px,100%),1fr));gap:10px;">
          ${bays.map(b => `<div class="card" style="padding:14px;--tone:var(--${b.jobs.length || b.old ? 'primary' : 'success'})">
            <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px"><b style="flex:1;min-width:0;overflow-wrap:anywhere">${escHtml(b.id)}</b>${b.type ? `<span style="font-size:0.75rem;color:var(--text-muted)">${escHtml(b.type)}</span>` : ''}
              ${b.def && !b.jobs.length && !b.old ? `<button class="btn btn-xs btn-ghost" data-del="${escHtml(b.id)}" aria-label="ลบช่อง ${escHtml(b.id)}">🗑</button>` : ''}</div>
            ${b.jobs.map(j => `${jobLine(j)}<div style="display:flex;gap:6px;align-items:center;margin:8px 0 4px;flex-wrap:wrap"><span class="badge badge-${TONE[j.status] || 'primary'}">${WORD[j.status]}</span><button class="btn btn-sm btn-primary" data-done="${escHtml(j.id)}">✅ เสร็จ</button><button class="btn btn-sm btn-secondary" data-wait="${escHtml(j.id)}">${j.status === 'waiting_parts' ? '🔧 ซ่อมต่อ' : '📦 รออะไหล่'}</button></div>`).join('')
              || (b.old ? `<div style="font-weight:600">${escHtml(b.old.car || '')}</div><div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:8px">${[b.old.job, b.old.tech].filter(Boolean).map(escHtml).join(' · ')}</div><button class="btn btn-sm btn-primary" data-clear="${escHtml(b.id)}">✅ เสร็จ</button>`
                : `<div style="font-size:0.85rem;color:var(--success)">ว่าง พร้อมรับรถ</div>`)}
          </div>`).join('')}
        </div>
      </div>`
    const on = (k, fn) => container.querySelectorAll(`[data-${k}]`).forEach(b => b.addEventListener('click', () => fn(b.dataset[k], b)))
    const job = id => jobs.find(j => j.id === id)
    container.querySelector('#by-job').addEventListener('click', () => navigate('/service/jobs'))
    container.querySelector('#by-add').addEventListener('click', addBay)
    on('in', id => assign(job(id), free))
    on('done', id => save(job(id), { status: 'done', ...statusStamp(job(id), 'done') }, 'ซ่อมเสร็จ ช่องว่างแล้ว'))
    on('wait', id => save(job(id), { status: job(id).status === 'waiting_parts' ? 'inprogress' : 'waiting_parts' }, 'บันทึกแล้ว'))
    on('clear', async id => { try { await updateDocData('service_bays', id, { status: 'free', job: '', car: '', tech: '', etaMin: 0 }) } catch { showToast('บันทึกไม่สำเร็จ', 'error') } })
    on('del', async id => { if (await confirmDialog({ title: 'ลบช่องซ่อม', message: `ลบช่อง "${escHtml(id)}"?`, confirmText: 'ลบ', danger: true })) try { await softDelete('service_bays', id); showToast('ลบแล้ว', 'success') } catch { showToast('ลบไม่สำเร็จ', 'error') } })
  }
  async function save(j, patch, msg) {
    try { await updateDocData('job_cards', j.id, patch); showToast('✅ ' + msg, 'success') } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
  }
  function assign(j, free) {
    if (!free.length) return showToast('ไม่มีช่องว่าง กดเสร็จที่ช่องที่ซ่อมเสร็จแล้วก่อน', 'warning')
    openModal({
      title: '🏗 เข้าช่องซ่อม', size: 'sm', confirmText: '🔧 เริ่มซ่อม',
      body: `<div style="display:grid;gap:12px"><div><b>${escHtml(carText(j))}</b><div style="font-size:0.82rem;color:var(--text-muted)">${escHtml(j.desc || '')}</div></div>
        ${field('ช่อง', `<select class="input" id="by-bay">${free.map(b => `<option value="${escHtml(b.id)}" ${b.id === j.bay ? 'selected' : ''}>${escHtml([b.id, b.type].filter(Boolean).join(' · '))}</option>`).join('')}</select>`)}
        ${field('ช่าง *', `<input class="input" id="by-tech" list="by-techs" autocomplete="off" value="${escHtml(j.techName || '')}"><datalist id="by-techs">${techs.map(t => `<option value="${escHtml(t)}"></option>`).join('')}</datalist>`)}</div>`,
      async onConfirm() {
        const bay = document.getElementById('by-bay').value, techName = document.getElementById('by-tech').value.trim()
        if (!techName) { showToast('❗ ใส่ชื่อช่าง', 'error'); return false }
        return save(j, { bay, techName, status: ['waiting', 'checkin'].includes(j.status) ? 'inprogress' : j.status }, `เข้า ${bay} แล้ว`)
      },
    })
  }
  function addBay() {
    openModal({
      title: '+ เพิ่มช่องซ่อม', size: 'sm', confirmText: '✅ เพิ่ม',
      body: `<div style="display:grid;gap:12px">${field('ชื่อช่อง *', '<input class="input" id="by-id">')}${field('ใช้ทำอะไร', '<input class="input" id="by-type">')}${defs.length ? '' : '<div style="font-size:0.82rem;color:var(--text-muted)">พอเพิ่มช่องแรก รายชื่อช่องในใบงานจะใช้ช่องที่ตั้งเองแทนชุดเริ่มต้น</div>'}</div>`,
      async onConfirm() {
        const id = document.getElementById('by-id').value.trim().replace(/\//g, '-')
        if (!id) { showToast('❗ ใส่ชื่อช่อง', 'error'); return false }
        if (defs.some(b => b.id === id && !b.deleted)) { showToast('❗ มีช่องนี้แล้ว', 'error'); return false }
        try { await setDocData('service_bays', id, { id, type: document.getElementById('by-type').value.trim(), status: 'free', job: '', car: '', tech: '', etaMin: 0, deleted: false }); showToast('✅ เพิ่มช่องแล้ว', 'success') } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      },
    })
  }

  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  return () => { offBays?.(); offJobs?.() }
}
