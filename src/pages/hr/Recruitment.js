import { keepOpt } from '../../utils/keepOpt.js'
import { UNKNOWN_STATUS } from '../../utils/unknownStatus.js'
import { formatDate, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { listLive, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { callLink } from '../../utils/callLink.js'
import { editBtn, bindEdit } from '../../utils/recordForm.js'
import { uploadFile, STORAGE_ENABLED } from '../../utils/storage.js'
import { navigate } from '../../core/router.js'
import { myName } from '../../utils/myName.js'
import { DOING, stageDays, interviewText, hiredOf } from '../../utils/recruitFlow.js'

const JOB_STATUS = {
  open:    { label: 'รับสมัคร', color: 'success' },
  closed:  { label: 'ปิด', color: 'secondary' },
  hold:    { label: 'พักไว้ก่อน', color: 'warning' },
  filled:  { label: 'ได้คนแล้ว', color: 'primary' },
}

const APP_STATUS = {
  new:        { label: 'ใหม่', color: 'primary' },
  screening:  { label: 'คัดกรอง', color: 'accent' },
  interview1: { label: 'สัมภาษณ์รอบ 1', color: 'warning' },
  interview2: { label: 'สัมภาษณ์รอบ 2', color: 'warning' },
  offer:      { label: 'เสนอเงิน', color: 'success' },
  hired:      { label: 'รับเข้าทำงาน', color: 'success' },
  rejected:   { label: 'ไม่ผ่าน', color: 'danger' },
  withdrew:   { label: 'ถอนใบสมัคร', color: 'secondary' },
}

const DEPARTMENTS = ['ฝ่ายขาย', 'ฝ่ายบริการ', 'ฝ่ายการตลาด', 'ฝ่ายการเงิน', 'ฝ่าย HR', 'ฝ่าย IT', 'ฝ่ายบริหาร']

const APP_FORM = {
  icon: '👤', editText: 'แก้ใบสมัคร', col: 'recruitment_applicants', nameOf: r => r.name,
  fields: [
    { key: 'name', label: 'ชื่อ-นามสกุล', required: true },
    { key: 'phone', label: 'โทรศัพท์', type: 'tel' },
    { key: 'email', label: 'อีเมล', type: 'email' },
    { key: 'score', label: 'คะแนนประเมิน (เต็ม 100)', type: 'number' },
    { key: 'note', label: 'หมายเหตุ / ประวัติย่อ', type: 'textarea' },
  ],
  check: row => row.score > 100 ? 'คะแนนเต็ม 100' : '',
}

const payRange = j => { const [a, b] = [j.salaryMin, j.salaryMax].map(n => Number(n) || 0), t = n => n.toLocaleString('en-US'); return !a && !b ? 'ยังไม่ระบุเงินเดือน' : a && b ? (a === b ? t(a) : `${t(a)} – ${t(b)}`) + ' บาท/เดือน' : a ? `เริ่มต้น ${t(a)} บาท/เดือน` : `ไม่เกิน ${t(b)} บาท/เดือน` }

export default async function RecruitmentPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let tab = new URLSearchParams(location.search).get('tab') === 'applicants' ? 'applicants' : 'jobs'
  let jobFilter = 'all'
  let jobs = []
  let applicants = []
  let loading = true

  async function loadData() {
    loading = true
    try {
      jobs = await listLive('recruitment_jobs', companyScopeFilters(), 'openDate', 'desc', 200)
      applicants = await listLive('recruitment_applicants', companyScopeFilters(), 'appliedDate', 'desc', 500)
    } catch (e) { /* keep whatever loaded */ }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const openJobs = jobs.filter(j => j.status === 'open').length
    const totalApps = applicants.length
    const inProcess = applicants.filter(a => !['rejected','withdrew','hired'].includes(a.status)).length
    const hiredCount = applicants.filter(a => a.status === 'hired').length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">👔 รับสมัครพนักงาน</div>
            <div class="page-subtitle">จัดการตำแหน่งงานว่างและใบสมัคร</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="export-btn">📥 ส่งออก</button>
            <button class="btn btn-primary" id="add-job-btn">+ เปิดตำแหน่งงาน</button>
          </div>
        </div>
        </section>

        <!-- KPIs -->
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:20px">
          ${kpi('📋 ตำแหน่งเปิด', openJobs, 'success')}
          ${kpi('👥 ใบสมัครทั้งหมด', totalApps, 'primary')}
          ${kpi('⏳ อยู่ระหว่างพิจารณา', inProcess, 'warning')}
          ${kpi('✅ รับเข้าทำงาน', hiredCount, 'success')}
        </div>

        <!-- Tabs -->
        <div style="display:flex;gap:4px;margin-bottom:16px">
          ${[['jobs','📋 ตำแหน่งงาน'],['applicants','👥 ใบสมัครทั้งหมด'],['pipeline','🔄 ตามขั้นตอน']].map(([t,l]) => `<button class="btn btn-sm ${tab===t?'btn-primary':'btn-secondary'} tab-btn" data-t="${t}">${l}</button>`).join('')}
        </div>

        ${tab === 'jobs' ? renderJobs() : tab === 'applicants' ? renderApplicants() : renderPipeline()}
      </div>
    `

    document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => { tab = b.dataset.t; renderPage() }))
    document.getElementById('add-job-btn')?.addEventListener('click', () => openJobForm(null))
    document.getElementById('export-btn')?.addEventListener('click', () => { exportToExcel(applicants.map(a => ({ ID: a.id, ชื่อ: a.name, ตำแหน่ง: jobs.find(j=>j.id===a.jobId)?.title||'', วันที่สมัคร: a.appliedDate, สถานะ: APP_STATUS[a.status]?.label, คะแนน: a.score||'-' })), 'recruitment') })
    document.getElementById('job-status-filter')?.addEventListener('change', e => { jobFilter = e.target.value; renderPage() })
    document.querySelectorAll('.open-job-btn').forEach(b => b.addEventListener('click', () => { const j = jobs.find(x => x.id === b.dataset.id); if (j) openJobDetail(j) }))
    bindEdit(container, APP_FORM, applicants, loadData)
    document.querySelectorAll('.open-app-btn').forEach(b => b.addEventListener('click', () => { const a = applicants.find(x => x.id === b.dataset.id); if (a) openApplicantDetail(a) }))
    document.querySelectorAll('.app-status-btn').forEach(b => b.addEventListener('click', async () => {
      const a = applicants.find(x => x.id === b.dataset.id)
      if (!a) return
      await moveApplicant(a, b.dataset.status)
    }))
    document.querySelectorAll('.add-app-btn').forEach(b => b.addEventListener('click', () => { openApplicantForm(b.dataset.id) }))
  }

  async function moveApplicant(a, newStatus) {
    try {
      await updateDocData('recruitment_applicants', a.id, { status: newStatus, stageAt: todayBangkok() })
      a.status = newStatus
      // (v1.0.3349) จำนวนที่รับแล้วนับจากใบสมัครจริง ย้ายกลับก็ลดเอง · ครบตามที่เปิดรับถึงขึ้นว่าได้คนแล้ว
      const j = jobs.find(x => x.id === a.jobId)
      if (j) { const got = hiredOf(applicants, j.id), full = got >= (Number(j.openings) || 1), status = full && j.status === 'open' ? 'filled' : !full && j.status === 'filled' ? 'open' : j.status
        if (got !== (j.filled || 0) || status !== j.status) await updateDocData('recruitment_jobs', j.id, { filled: got, status }) }
      showToast(`✅ อัปเดตสถานะ ${a.name} แล้ว`, 'success')
      await loadData()
      if (/^interview/.test(newStatus)) openInterview(a)
    } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
  }

  // นัดสัมภาษณ์: ลงปฏิทินงานให้ด้วย ปฏิทินเปิดได้ทุกคน จึงไม่ใส่ชื่อผู้สมัคร
  function openInterview(a) {
    openModal({
      title: `📅 นัดสัมภาษณ์ ${escHtml(a.name)}`, size: 'sm', confirmText: 'บันทึกนัด',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="input-group"><label class="input-label" for="iv-date">วันที่ *</label><input type="date" class="input" id="iv-date" min="${todayBangkok()}" value="${__escA(a.interviewDate >= todayBangkok() ? a.interviewDate : '')}"></div>
          <div class="input-group"><label class="input-label" for="iv-time">เวลา *</label><input type="time" class="input" id="iv-time" value="${__escA(a.interviewTime || '10:00')}"></div>
        </div>
        <div class="input-group"><label class="input-label" for="iv-by">คนสัมภาษณ์</label><input class="input" id="iv-by" value="${escHtml(a.interviewer || myName(''))}"></div>
        <div style="font-size:0.75rem;color:var(--text-muted)">ลงปฏิทินงานให้ด้วย โดยไม่ใส่ชื่อผู้สมัคร</div>
      </div>`,
      async onConfirm() {
        const date = document.getElementById('iv-date').value, time = document.getElementById('iv-time').value, interviewer = document.getElementById('iv-by').value.trim()
        if (!date || date < todayBangkok() || !time) { showToast('❗ ใส่วันและเวลานัด', 'error'); return false }
        const ev = { title: `สัมภาษณ์งาน ${jobs.find(j => j.id === a.jobId)?.title || ''}`.trim(), description: '', date, time, type: 'meeting', assignee: interviewer }
        try {
          let interviewEventId = a.interviewEventId || ''
          if (interviewEventId && a.interviewDate >= todayBangkok()) await updateDocData('calendar_events', interviewEventId, ev)
          else interviewEventId = await createDoc('calendar_events', { ...ev, custName: '', phone: '', createdBy: myName() })
          await updateDocData('recruitment_applicants', a.id, { interviewDate: date, interviewTime: time, interviewer, interviewEventId: interviewEventId || '' })
          showToast('📅 นัดสัมภาษณ์แล้ว', 'success'); await loadData()
        } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      },
    })
  }

  async function attachCv(a, file) {
    try {
      const up = await uploadFile(file, 'applicants')
      if (!up?.ok || up.demo || !/^https:\/\//.test(up.url || '')) throw new Error('upload')
      await updateDocData('recruitment_applicants', a.id, { resumeUrl: up.url, resumeKey: up.key || '' })
      showToast('📎 แนบใบสมัครแล้ว', 'success'); await loadData()
    } catch { showToast('แนบไฟล์ไม่สำเร็จ', 'error') }
  }

  function renderJobs() {
    const filtered = jobs.filter(j => jobFilter === 'all' || j.status === jobFilter)
    return `
      <div style="display:flex;gap:8px;margin-bottom:12px">
        <select class="input" id="job-status-filter" style="width:160px">
          <option value="all">สถานะทั้งหมด</option>
          ${Object.entries(JOB_STATUS).map(([k,v]) => `<option value="${__escA(k)}" ${jobFilter===k?'selected':''}>${v.label}</option>`).join('')}
        </select>
      </div>
      <div style="display:flex;flex-direction:column;gap:10px">
        ${filtered.map(j => {
          const st = JOB_STATUS[j.status] || UNKNOWN_STATUS
          const jApps = applicants.filter(a => a.jobId === j.id)
          return `<div class="card" style="padding:16px">
            <div style="display:flex;justify-content:space-between;align-items:flex-start">
              <div style="flex:1">
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
                  <span style="font-weight:700;font-size:0.95rem">${escHtml(j.title)}</span>
                  <span class="badge badge-${st.color}">${st.label}</span>
                </div>
                <div style="font-size:0.8rem;color:var(--text-muted)">${[j.dept, j.location].filter(Boolean).map(escHtml).join(' · ')} · ${j.type === 'fulltime' ? 'เต็มเวลา' : 'พาร์ทไทม์'}</div>
                <div style="font-size:0.82rem;margin-top:6px">💰 ${payRange(j)}</div>
                <div style="font-size:0.78rem;color:var(--text-muted);margin-top:4px">ปิดรับ: ${formatDate(j.deadline)} · ผู้สมัคร: <strong>${jApps.length}</strong> คน · รับแล้ว ${hiredOf(applicants, j.id)}/${Number(j.openings) || 1}</div>
              </div>
              <div style="display:flex;gap:6px;flex-shrink:0">
                <button class="btn btn-sm btn-secondary open-job-btn" data-id="${j.id}">ดูรายละเอียด</button>
                ${j.status === 'open' ? `<button class="btn btn-sm btn-primary add-app-btn" data-id="${j.id}">+ รับสมัคร</button>` : ''}
              </div>
            </div>
            <!-- Mini progress bar: applicants by status -->
            <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">
              ${Object.entries(APP_STATUS).filter(([k]) => ['new','screening','interview1','offer','hired','rejected'].includes(k)).map(([k,v]) => {
                const count = jApps.filter(a => a.status === k).length
                if (!count) return ''
                return `<span class="badge badge-${v.color}" style="font-size:0.68rem">${v.label}: ${count}</span>`
              }).join('')}
            </div>
          </div>`
        }).join('')}
        ${!filtered.length ? `<div class="empty-state"><div class="empty-state-icon">📋</div><div class="empty-title">ไม่พบตำแหน่งงาน</div></div>` : ''}
      </div>
    `
  }

  function renderApplicants() {
    const today = todayBangkok(), rows = [...applicants].sort((a, b) => DOING.includes(b.status) - DOING.includes(a.status))
    return `
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:10px">
        ${rows.map(a => {
          const job = jobs.find(j => j.id === a.jobId), st = APP_STATUS[a.status] || UNKNOWN_STATUS, live = DOING.includes(a.status), wait = stageDays(a, today)
          return `<div class="card" style="padding:14px;display:flex;flex-direction:column;gap:8px">
            <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">
              <div style="min-width:0"><div style="font-weight:700;overflow-wrap:anywhere">${escHtml(a.name)}</div>
                <div style="font-size:0.78rem;color:var(--text-muted);overflow-wrap:anywhere">${escHtml(job?.title || 'ไม่ระบุตำแหน่ง')} · สมัคร ${formatDate(a.appliedDate)}${a.score != null ? ` · คะแนน ${a.score}` : ''}</div></div>
              <span class="badge badge-${st.color}" style="flex:none">${st.label}</span>
            </div>
            ${live && a.interviewDate >= today ? `<div style="font-size:0.8rem">📅 สัมภาษณ์ ${escHtml(interviewText(a))}</div>` : live && wait >= 7 ? `<div style="font-size:0.8rem;color:var(--warning)">รออยู่ขั้นนี้ ${wait} วันแล้ว</div>` : ''}
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:auto">
              ${a.phone ? callLink(a.phone, '', { icon: '📞 ' }) : ''}
              <button class="btn btn-xs btn-secondary open-app-btn" data-id="${a.id}">ดู</button>
              ${editBtn(a.id)}
              ${nextStatus(a.status) ? `<button class="btn btn-xs btn-primary app-status-btn" data-id="${a.id}" data-status="${nextStatus(a.status)}">${nextLabel(a.status)}</button>` : ''}
              ${live ? `<button class="btn btn-xs btn-ghost app-status-btn" data-id="${a.id}" data-status="rejected" style="color:var(--danger)">ไม่ผ่าน</button>` : ''}
            </div>
          </div>`
        }).join('')}
      </div>
      ${!applicants.length ? '<div class="empty-state"><div class="empty-icon">👥</div><div class="empty-title">ยังไม่มีใบสมัคร</div></div>' : ''}
    `
  }

  function renderPipeline() {
    const stages = ['new','screening','interview1','interview2','offer','hired']
    return `
      <div style="display:flex;gap:10px;overflow-x:auto;padding-bottom:8px">
        ${stages.map(s => {
          const st = APP_STATUS[s]
          const stageApps = applicants.filter(a => a.status === s)
          return `<div style="min-width:200px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-md);padding:12px">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
              <span class="badge badge-${st.color}">${st.label}</span>
              <span style="font-size:0.78rem;font-weight:700">${stageApps.length}</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px">
              ${stageApps.map(a => {
                const job = jobs.find(j => j.id === a.jobId)
                return `<div style="padding:8px;background:var(--surface-2);border-radius:var(--radius-sm);cursor:pointer" class="open-app-btn" data-id="${a.id}">
                  <div style="font-weight:600;font-size:0.82rem">${escHtml(a.name)}</div>
                  <div style="font-size:0.7rem;color:var(--text-muted)">${escHtml(job?.title?.slice(0,25)||'')}</div>
                  ${a.score ? `<div style="font-size:0.7rem;margin-top:4px;color:${a.score>=80?'var(--success)':a.score>=60?'var(--warning)':'var(--danger)'}">คะแนน: ${a.score}</div>` : ''}
                </div>`
              }).join('')}
              ${!stageApps.length ? `<div style="font-size:0.75rem;color:var(--text-muted);text-align:center;padding:12px">ว่าง</div>` : ''}
            </div>
          </div>`
        }).join('')}
        <div style="min-width:200px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-md);padding:12px;opacity:0.6">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
            <span class="badge badge-danger">ไม่ผ่าน</span>
            <span style="font-size:0.78rem;font-weight:700">${applicants.filter(a=>a.status==='rejected').length}</span>
          </div>
        </div>
      </div>
    `
  }

  function nextStatus(current) {
    const map = { new: 'screening', screening: 'interview1', interview1: 'interview2', interview2: 'offer', offer: 'hired' }
    return map[current] || null
  }

  function nextLabel(current) {
    const map = { new: '▶ คัดกรอง', screening: '▶ สัมภาษณ์ 1', interview1: '▶ สัมภาษณ์ 2', interview2: '▶ เสนอเงิน', offer: '✓ รับเข้า' }
    return map[current] || ''
  }

  function openJobDetail(j) {
    const jApps = applicants.filter(a => a.jobId === j.id)
    const st = JOB_STATUS[j.status] || UNKNOWN_STATUS
    openModal({
      title: '📋 ' + escHtml(j.title),
      size: 'lg',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px">
          <div>${row('แผนก', escHtml(j.dept))}${row('ที่ตั้ง', escHtml(j.location))}${row('รูปแบบ', j.type==='fulltime'?'เต็มเวลา':'พาร์ทไทม์')}${row('เงินเดือน', payRange(j))}</div>
          <div>${row('เปิดรับ', formatDate(j.openDate))}${row('ปิดรับ', formatDate(j.deadline))}${row('สถานะ', `<span class="badge badge-${st.color}">${st.label}</span>`)}${row('ผู้สมัคร', `${jApps.length} คน`)}</div>
        </div>
        <div style="font-size:0.83rem;line-height:1.6;margin-bottom:10px">${escHtml(j.description)}</div>
        <div style="font-size:0.8rem"><strong>คุณสมบัติ:</strong><ul style="margin:6px 0 0 16px;color:var(--text-muted)">${(j.requirements||[]).map(r=>`<li>${escHtml(r)}</li>`).join('')}</ul></div>
      `,
      footer: `<button class="btn btn-secondary edit-job-btn">✏️ แก้ไขตำแหน่ง</button><button class="btn btn-primary add-app-job-btn">+ เพิ่มใบสมัคร</button>`
    })
    setTimeout(() => { document.querySelector('.modal .edit-job-btn')?.addEventListener('click', () => { Array.from(document.querySelectorAll('.modal-close-btn')).pop()?.click(); openJobForm(j) }); document.querySelector('.modal .add-app-job-btn')?.addEventListener('click', () => { Array.from(document.querySelectorAll('.modal-close-btn')).pop()?.click(); openApplicantForm(j.id) }) }, 50)
  }

  function openApplicantDetail(a) {
    const job = jobs.find(j => j.id === a.jobId)
    const st = APP_STATUS[a.status] || UNKNOWN_STATUS
    openModal({
      title: '👤 ' + escHtml(a.name),
      size: 'md',
      body: `
        ${row('ตำแหน่ง', escHtml(job?.title||'-'))}
        ${row('โทรศัพท์', callLink(a.phone, '', { icon: '' }))}
        ${row('อีเมล', escHtml(a.email))}
        ${row('วันที่สมัคร', formatDate(a.appliedDate))}
        ${row('คะแนน', a.score != null ? `<strong style="color:${a.score>=80?'var(--success)':a.score>=60?'var(--warning)':'var(--danger)'}">${a.score}/100</strong>` : 'ยังไม่ประเมิน')}
        ${row('สถานะ', `<span class="badge badge-${st.color}">${st.label}</span>`)}
        ${DOING.includes(a.status) ? row('อยู่ขั้นนี้มา', `${stageDays(a, todayBangkok())} วัน`) : ''}
        ${a.interviewDate ? row('นัดสัมภาษณ์', escHtml(interviewText(a))) : ''}
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">
          ${DOING.includes(a.status) ? `<button class="btn btn-xs btn-secondary iv-btn">📅 ${a.interviewDate ? 'เปลี่ยนวันสัมภาษณ์' : 'นัดสัมภาษณ์'}</button>` : ''}
          ${/^https:\/\//.test(a.resumeUrl || '') ? `<a class="btn btn-xs btn-secondary" href="${__escA(a.resumeUrl)}" target="_blank" rel="noopener">📄 เปิดใบสมัคร</a>` : ''}
          ${STORAGE_ENABLED ? `<label class="btn btn-xs btn-secondary" style="cursor:pointer">📎 ${/^https/.test(a.resumeUrl || '') ? 'เปลี่ยนไฟล์' : 'แนบใบสมัคร'}<input type="file" class="cv-inp" accept="image/*,application/pdf" hidden></label>` : ''}
          ${a.status === 'hired' ? '<button class="btn btn-xs btn-success to-staff-btn">👤 เพิ่มเป็นพนักงาน</button>' : ''}
        </div>
        ${a.note ? `<div style="margin-top:10px;padding:10px;background:var(--surface-2);border-radius:var(--radius-sm);font-size:0.82rem;color:var(--text-muted)">📌 ${escHtml(a.note)}</div>` : ''}

        <div style="margin-top:14px">
          <div style="font-size:0.78rem;font-weight:700;margin-bottom:8px">ย้ายสถานะ</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${Object.entries(APP_STATUS).filter(([k])=>k!==a.status&&!['withdrew'].includes(k)).map(([k,v]) => `<button class="btn btn-xs btn-${v.color} move-btn" data-status="${k}">${v.label}</button>`).join('')}
          </div>
        </div>
      `,
      footer: ''
    })
    setTimeout(() => {
      document.querySelectorAll('.modal .move-btn').forEach(b => b.addEventListener('click', async () => {
        Array.from(document.querySelectorAll('.modal-close-btn')).pop()?.click()
        await moveApplicant(a, b.dataset.status)
      }))
      const shut = () => Array.from(document.querySelectorAll('.modal-close-btn')).pop()?.click()
      document.querySelector('.modal .iv-btn')?.addEventListener('click', () => { shut(); openInterview(a) })
      document.querySelector('.modal .cv-inp')?.addEventListener('change', e => { const f = e.target.files?.[0]; if (f) { shut(); attachCv(a, f) } })
      document.querySelector('.modal .to-staff-btn')?.addEventListener('click', () => {
        const [firstName, ...rest] = String(a.name || '').trim().split(/\s+/)
        sessionStorage.setItem('lamom_staff_prefill', JSON.stringify({ firstName, lastName: rest.join(' '), phone: a.phone || '', email: a.email || '', position: job?.title || '' }))
        shut(); navigate('/hr/staff')
      })
    }, 50)
  }

  function openApplicantForm(jobId) {
    openModal({
      title: '+ เพิ่มใบสมัคร',
      size: 'md',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        ${!jobId ? `<div class="input-group"><label class="input-label">ตำแหน่งที่สมัคร</label><select class="input" id="af-job">${jobs.filter(j=>j.status==='open').map(j=>`<option value="${__escA(j.id)}">${escHtml(j.title)}</option>`).join('')}</select></div>` : `<div style="font-size:0.85rem;padding:8px;background:var(--surface-2);border-radius:var(--radius-sm)">${escHtml(jobs.find(j=>j.id===jobId)?.title||'')}</div>`}
        <div class="input-group"><label class="input-label">ชื่อ-นามสกุล *</label><input class="input" id="af-name" placeholder="ชื่อ-นามสกุล"></div>
        <div class="input-group"><label class="input-label">โทรศัพท์</label><input class="input" id="af-phone" placeholder="08x-xxx-xxxx"></div>
        <div class="input-group"><label class="input-label">อีเมล</label><input class="input" id="af-email" placeholder="email@example.com"></div>
        <div class="input-group"><label class="input-label">หมายเหตุ / ประวัติย่อ</label><textarea class="input" id="af-note" rows="2" placeholder="สรุปประวัติ..."></textarea></div>
      </div>`,
      async onConfirm() {
        const name = document.getElementById('af-name')?.value?.trim()
        if (!name) { showToast('❗ กรุณากรอกชื่อ', 'error'); return false }
        const jid = jobId || document.getElementById('af-job')?.value
        try {
          await createDoc('recruitment_applicants', {
            jobId: jid, name, phone: document.getElementById('af-phone')?.value||'', email: document.getElementById('af-email')?.value||'',
            appliedDate: todayBangkok(), status: 'new', score: null,
            note: document.getElementById('af-note')?.value||'', resumeUrl: '', stageAt: todayBangkok(),
            companyId: myEffectiveCompanyId(),
          })
          showToast('✅ เพิ่มใบสมัครแล้ว', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      }
    })
  }

  function openJobForm(j) {
    openModal({
      title: j ? `✏️ แก้ไขตำแหน่ง` : '+ เปิดตำแหน่งงานใหม่',
      size: 'lg',
      body: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <div class="input-group" style="grid-column:1/-1"><label class="input-label">ชื่อตำแหน่ง *</label><input class="input" id="jf-title" value="${escHtml(j?.title||'')}"></div>
        <div class="input-group"><label class="input-label">แผนก</label><select class="input" id="jf-dept">${keepOpt(j?.dept, DEPARTMENTS, j)}${DEPARTMENTS.map(d=>`<option ${j?.dept===d?'selected':''}>${escHtml(d)}</option>`).join('')}</select></div>
        <div class="input-group"><label class="input-label">ที่ตั้ง</label><input class="input" id="jf-loc" value="${escHtml(j?.location||'')}"></div>
        <div class="input-group"><label class="input-label">เงินเดือนต่ำสุด</label><input type="number" class="input" id="jf-min" value="${__escA(j?.salaryMin||'')}"></div>
        <div class="input-group"><label class="input-label">เงินเดือนสูงสุด</label><input type="number" class="input" id="jf-max" value="${__escA(j?.salaryMax||'')}"></div>
        <div class="input-group"><label class="input-label" for="jf-open">รับกี่คน</label><input type="number" min="1" class="input" id="jf-open" value="${__escA(j?.openings || 1)}"></div>
        <div class="input-group"><label class="input-label">ปิดรับสมัคร</label><input type="date" class="input" id="jf-dead" value="${__escA(j?.deadline||'')}"></div>
        <div class="input-group"><label class="input-label">สถานะ</label><select class="input" id="jf-status">${keepOpt(j?.status, Object.keys(JOB_STATUS))}${Object.entries(JOB_STATUS).map(([k,v])=>`<option value="${__escA(k)}" ${j?.status===k?'selected':''}>${v.label}</option>`).join('')}</select></div>
        <div class="input-group" style="grid-column:1/-1"><label class="input-label">รายละเอียดงาน</label><textarea class="input" id="jf-desc" rows="3">${escHtml(j?.description||'')}</textarea></div>
      </div>`,
      async onConfirm() {
        const title = document.getElementById('jf-title')?.value?.trim()
        if (!title) { showToast('❗ กรุณากรอกชื่อตำแหน่ง', 'error'); return false }
        const data = { title, openings: Math.max(1, Math.round(+document.getElementById('jf-open').value || 1)), dept: document.getElementById('jf-dept').value, location: document.getElementById('jf-loc').value, salaryMin: +document.getElementById('jf-min').value, salaryMax: +document.getElementById('jf-max').value, deadline: document.getElementById('jf-dead').value, status: document.getElementById('jf-status').value, description: document.getElementById('jf-desc').value }
        try {
          if (j) {
            await updateDocData('recruitment_jobs', j.id, data)
          } else {
            await createDoc('recruitment_jobs', { ...data, type: 'fulltime', openDate: todayBangkok(), filled: 0, requirements: [], companyId: myEffectiveCompanyId() })
          }
          showToast('✅ บันทึกตำแหน่งงานแล้ว', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      }
    })
  }

  await loadData()
}

function row(label, value) {
  return `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--border);font-size:0.82rem"><span style="color:var(--text-muted)">${label}</span><span>${value}</span></div>`
}
