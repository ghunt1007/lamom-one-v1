/**
 * ประเมินผลงานพนักงาน
 * Route: /hr/performance
 * (v1.0.3284) หน้าเดียวแทน "KPI" "ผลงานพนักงาน" กับ "ประเมินผลงาน" · ขึ้นพนักงานทุกคนพร้อมตัวเลขจริงของแต่ละคนในงวดนั้น · ไม่ขึ้นเปอร์เซ็นต์ปรับเงินเดือนที่ระบบคิดเอง
 */
import { deletedToast } from '../../utils/undoDelete.js'
import { formatDate, todayBangkok, beYears } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { getSoldData, listLive, createDoc, updateDocData, softDelete } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { myName } from '../../utils/myName.js'
import { isManagerRole } from '../../utils/managerRole.js'
import { kpi } from '../../utils/kpiCard.js'
import { needNum } from '../../utils/numInput.js'
import { listVoices } from '../../utils/voiceLoad.js'
import { RATING, overallOf, quarterOf, reviewPeriods, reviewRows } from '../../utils/staffReview.js'

const SCORES = [['kpiScore', 'ผลงาน', 50], ['behaviorScore', 'พฤติกรรม', 30], ['attendanceScore', 'การเข้างาน', 20]]
const NOTES = [['strengths', '💪 จุดแข็ง'], ['improvements', '📈 สิ่งที่ควรพัฒนา'], ['nextGoals', '🚀 เป้าหมายงวดหน้า']]
const factsOf = r => [r.cars ? `🚗 ส่งมอบ ${r.cars} คัน` : '', r.leads ? `🧲 ลูกค้าใหม่ ${r.leads} ราย` : '', r.jobs ? `🔧 ปิดงานซ่อม ${r.jobs} งาน` : '', r.stars ? `⭐ ${r.stars.avg.toFixed(1)} จาก ${r.stars.n} เสียง` : '', r.att ? `⏰ ตรงเวลา ${r.att.present} จาก ${r.att.days} วัน${r.att.absent ? ` ขาด ${r.att.absent}` : ''}` : '', r.evals ? `📋 ประเมินรายวัน/เดือนเฉลี่ย ${r.evals.avg} (${r.evals.n} ครั้ง)` : ''].filter(Boolean)

export default async function PerformancePage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  if (!isManagerRole()) { // (v1.0.3322) กฎให้อ่านและบันทึกได้เฉพาะผู้จัดการขึ้นไป — เดิม HR เปิดแล้วเห็นว่ายังไม่ประเมินใครเลย กดบันทึกก็ไม่สำเร็จ
    container.innerHTML = '<div class="page-content"><div class="empty-state" style="padding:60px 20px"><div class="empty-icon">🔒</div><div class="empty-title">ผลประเมินดูและบันทึกได้เฉพาะผู้จัดการขึ้นไป</div></div></div>'
    return
  }
  const data = { staff: [], reviews: [], attendance: [], sold: [], customers: [], jobs: [], voice: [] }
  let period = quarterOf(today), dept = ''

  const loadReviews = async () => { data.reviews = await listLive('performance_scorecards', companyScopeFilters(), 'reviewDate', 'desc', 1000).catch(() => []) }
  const refresh = async () => { await loadReviews(); if (container.__routerGen === myGen) render() }

  function render() {
    const all = reviewRows({ ...data, period }), depts = [...new Set(all.map(r => r.dept).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th'))
    if (dept && !depts.includes(dept)) dept = ''
    const rows = all.filter(r => !dept || r.dept === dept), done = rows.filter(r => r.review), wait = rows.length - done.length
    const avg = done.length ? done.reduce((a, r) => a + (Number(r.review.overallScore) || 0), 0) / done.length : 0
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">🎯 ประเมินผลงาน</div>
            <div class="page-subtitle">${beYears(period)}${rows.length ? ` · ${wait ? `เหลืออีก ${wait} คน` : 'ประเมินครบทุกคนแล้ว'}` : ''}</div></div>
          <div class="page-actions">${done.length ? '<button class="btn btn-secondary" id="pf-export">📥 ส่งออก</button>' : ''}</div>
        </div></section>
        <div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap">
          <select class="input" id="pf-period" aria-label="งวด" style="width:auto;min-width:0;max-width:240px;flex:1 1 130px">${reviewPeriods(today).map(p => `<option value="${p}" ${p === period ? 'selected' : ''}>${beYears(p)}</option>`).join('')}</select>
          ${depts.length > 1 ? `<select class="input" id="pf-dept" aria-label="แผนก" style="width:auto;min-width:0;max-width:240px;flex:1 1 130px"><option value="">ทุกแผนก</option>${depts.map(d => `<option ${d === dept ? 'selected' : ''}>${escHtml(d)}</option>`).join('')}</select>` : ''}
        </div>
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr));margin-bottom:16px">
          ${kpi('ประเมินแล้ว', `${done.length}/${rows.length} คน`, wait ? 'warning' : 'success')}
          ${kpi('คะแนนเฉลี่ย', done.length ? avg.toFixed(1) : '—', 'primary')}
          ${kpi('คะแนนสูงสุด', done.length ? escHtml(done[0].name) : '—', 'success')}
          ${kpi('ต้องช่วยพัฒนา', done.filter(r => r.review.rating <= 2).length + ' คน', done.some(r => r.review.rating <= 2) ? 'danger' : 'secondary')}
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:10px">
          ${rows.map((r, i) => card(r, i)).join('') || '<div class="empty-state" style="grid-column:1/-1;padding:32px"><div class="empty-icon">🎯</div><div class="empty-title">ยังไม่มีรายชื่อพนักงาน</div><div class="empty-desc"><a href="/hr/staff">เพิ่มพนักงานก่อน</a> แล้วรายชื่อจะขึ้นที่นี่เอง</div></div>'}
        </div>
      </div>`
    container.querySelector('#pf-period').addEventListener('change', e => { period = e.target.value; render() })
    container.querySelector('#pf-dept')?.addEventListener('change', e => { dept = e.target.value; render() })
    container.querySelector('#pf-export')?.addEventListener('click', () => {
      exportToExcel(done.map(r => ({ ชื่อ: r.name, แผนก: r.dept, งวด: beYears(period), ...Object.fromEntries(SCORES.map(([k, l]) => [l, r.review[k]])), รวม: r.review.overallScore, ระดับ: RATING[r.review.rating]?.label || '', ส่งมอบรถ: r.cars, ลูกค้าใหม่: r.leads, ปิดงานซ่อม: r.jobs, ...Object.fromEntries(NOTES.map(([k, l]) => [l.replace(/^\S+ /, ''), r.review[k] || ''])) })), 'ประเมินผลงาน')
    })
    container.querySelectorAll('[data-eval]').forEach(b => b.addEventListener('click', () => ask(rows[+b.dataset.eval])))
    container.querySelectorAll('[data-show]').forEach(b => b.addEventListener('click', () => view(rows[+b.dataset.show])))
  }

  function card(r, i) {
    const v = r.review, rt = RATING[v?.rating] || { label: '-', color: 'secondary' }, facts = factsOf(r)
    return `<div class="card" style="padding:14px;--tone:var(--${v ? rt.color : 'warning'})">
      <div style="display:flex;gap:10px;align-items:flex-start">
        <div style="flex:1;min-width:0"><div style="font-weight:700;overflow-wrap:anywhere">${escHtml(r.name)}</div>
          <div style="font-size:0.76rem;color:var(--text-muted);margin-top:2px">${[r.role, r.dept].filter(Boolean).map(escHtml).join(' · ')}</div></div>
        ${v ? `<div style="text-align:right"><div style="font-size:1.3rem;font-weight:800;line-height:1">${Number(v.overallScore || 0).toFixed(1)}</div><span class="badge badge-${rt.color}" style="margin-top:4px">${rt.label}</span></div>` : '<span class="badge badge-warning" style="flex:none">ยังไม่ประเมิน</span>'}
      </div>
      ${facts.length ? `<div style="font-size:0.8rem;margin-top:8px">${facts.join(' · ')}</div>` : ''}
      ${v ? `<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px">${SCORES.map(([k, l]) => `<div><div style="display:flex;justify-content:space-between;gap:4px;font-size:0.72rem"><span style="color:var(--text-muted)">${l}</span><b>${Number(v[k]) || 0}</b></div><div style="background:var(--surface-2);border-radius:3px;height:5px;margin-top:3px"><div style="width:${Math.min(100, Number(v[k]) || 0)}%;background:var(--primary);height:5px;border-radius:3px"></div></div></div>`).join('')}</div>` : ''}
      <div style="display:flex;gap:6px;margin-top:12px">${v ? `<button class="btn btn-sm btn-secondary" data-show="${i}">ดูผล</button><button class="btn btn-sm btn-ghost" data-eval="${i}">✏️ แก้ไข</button>` : `<button class="btn btn-sm btn-primary" data-eval="${i}">📝 ประเมิน</button>`}</div>
    </div>`
  }

  function view(r) {
    const v = r.review, facts = factsOf(r)
    openModal({
      title: `🎯 ${escHtml(r.name)}`, size: 'md', confirmText: '✏️ แก้ไข', cancelText: 'ปิด',
      body: `<div style="font-size:0.84rem;color:var(--text-muted);margin-bottom:12px">${beYears(v.period)} · ประเมินโดย ${escHtml(v.reviewer || '-')} ${formatDate(v.reviewDate)}${facts.length ? `<br>${facts.join(' · ')}` : ''}</div>
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(110px,1fr))">${kpi('รวม', Number(v.overallScore || 0).toFixed(1), RATING[v.rating]?.color || 'secondary')}${SCORES.map(([k, l]) => kpi(l, Number(v[k]) || 0, 'primary')).join('')}</div>
        ${NOTES.map(([k, l]) => `<div style="margin-top:12px"><div style="font-size:0.8rem;font-weight:700">${l}</div><div style="font-size:0.86rem;white-space:pre-wrap;color:${v[k] ? 'inherit' : 'var(--text-muted)'}">${escHtml(v[k] || 'ยังไม่ได้เขียน')}</div></div>`).join('')}
        <button type="button" class="btn btn-sm btn-ghost" id="pf-del" style="color:var(--danger);margin-top:14px">🗑 ลบผลนี้</button>`,
      onConfirm() { setTimeout(() => ask(r), 60) },
    })
    document.getElementById('pf-del').addEventListener('click', async () => {
      if (!await confirmDialog({ title: '🗑 ลบผลประเมิน', message: `ลบผลประเมินของ ${escHtml(r.name)} ${beYears(v.period)}?`, confirmText: 'ลบ', danger: true })) return
      try { await softDelete('performance_scorecards', v.id) } catch { return showToast('ลบไม่สำเร็จ', 'error') }
      document.getElementById('pf-del')?.closest('.modal-overlay')?.remove()
      deletedToast('performance_scorecards', v.id, refresh); await refresh()
    })
  }

  function ask(r) {
    const v = r.review, facts = factsOf(r), start = k => v ? v[k] ?? '' : k === 'attendanceScore' && r.att ? r.att.pct : ''
    openModal({
      title: `📝 ประเมิน ${escHtml(r.name)}`, size: 'md', confirmText: '💾 บันทึก',
      body: `<div style="font-size:0.84rem;color:var(--text-muted);margin-bottom:12px">${beYears(period)}${facts.length ? `<br>จากระบบ: ${facts.join(' · ')}` : ''}</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(130px,100%),1fr));gap:12px">${SCORES.map(([k, l, w]) => `<div class="input-group" style="margin:0"><label class="input-label">${l} (น้ำหนัก ${w}%) *</label><input class="input" type="number" inputmode="numeric" min="0" max="100" id="pf-${k}" value="${escHtml(String(start(k)))}" placeholder="0-100"></div>`).join('')}</div>
        <div id="pf-sum" aria-live="polite" style="margin:12px 0;font-weight:700"></div>
        ${NOTES.map(([k, l]) => `<div class="input-group"><label class="input-label">${l}</label><textarea class="input" rows="2" id="pf-${k}">${escHtml(v?.[k] || '')}</textarea></div>`).join('')}`,
      async onConfirm() {
        const d = {}
        for (const [k, l] of SCORES) { d[k] = needNum(`#pf-${k}`, `คะแนน${l}`, { max: 100 }); if (d[k] === null) return false }
        for (const [k] of NOTES) d[k] = document.getElementById(`pf-${k}`).value.trim()
        const { overall, rating } = overallOf(d)
        const row = { ...d, overallScore: overall, rating, name: r.name, dept: r.dept, role: r.role, period, ...(r.staff ? { staffId: r.staff.id } : {}), reviewer: myName('ผู้จัดการ'), reviewDate: todayBangkok() }
        try { v ? await updateDocData('performance_scorecards', v.id, row) : await createDoc('performance_scorecards', { ...row, companyId: r.staff?.companyId || myEffectiveCompanyId() }) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        showToast(`✅ ${r.name} ได้ ${overall.toFixed(1)} คะแนน`, 'success'); await refresh()
      },
    })
    const inputs = SCORES.map(([k]) => document.getElementById(`pf-${k}`)), out = document.getElementById('pf-sum')
    const sum = () => { const o = inputs.every(i => i.value !== '') && overallOf(Object.fromEntries(SCORES.map(([k], i) => [k, inputs[i].value]))); out.textContent = o ? `รวม ${o.overall.toFixed(1)} คะแนน ระดับ${RATING[o.rating].label}` : 'ใส่ครบสามช่อง ระบบรวมคะแนนให้' }
    inputs.forEach(i => i.addEventListener('input', sum)); sum()
  }

  const f = companyScopeFilters()
  ;[data.staff, data.attendance, data.sold, data.customers, data.jobs, data.voice, data.evals] = await Promise.all([listLive('staff', f, 'createdAt', 'desc', 500).catch(() => []), listLive('attendance', [], 'date', 'desc', 5000).catch(() => []), getSoldData().catch(() => []), listLive('customers', f, 'createdAt', 'desc', 5000).catch(() => []), listLive('job_cards', f, 'createdAt', 'desc', 3000).catch(() => []), listVoices().catch(() => []), listLive('employee_evaluations', f, 'periodValue', 'desc', 1000).catch(() => []), loadReviews()])
  if (container.__routerGen === myGen) render()
}
