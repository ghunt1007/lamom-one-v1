import { beYears } from '../../utils/format.js'
import { keepOpt } from '../../utils/keepOpt.js'
import { formatDate, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { getSoldData, listDocs, createDoc, updateDocData, softDelete, seedDemoData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { myName } from '../../utils/myName.js'
import { kpi } from '../../utils/kpiCard.js'
import { soldInReviewPeriod } from '../../utils/salesRows.js'
import { needNum } from '../../utils/numInput.js'

const PERF_RATING = {
  5: { label: 'ดีเยี่ยม', color: 'success', icon: '⭐⭐⭐⭐⭐' },
  4: { label: 'ดีมาก', color: 'primary', icon: '⭐⭐⭐⭐' },
  3: { label: 'ดี', color: 'warning', icon: '⭐⭐⭐' },
  2: { label: 'พอใช้', color: 'secondary', icon: '⭐⭐' },
  1: { label: 'ต้องปรับปรุง', color: 'danger', icon: '⭐' },
}

const DEPARTMENTS_LIST = ['ฝ่ายขาย', 'ศูนย์บริการ', 'การเงิน', 'การตลาด', 'คลังสินค้า', 'HR', 'ผู้บริหาร']

// เดิม hardcode ปี 2025 ตายตัวทั้ง dropdown — พอถึงปี 2026 หน้านี้ไม่มีงวดปีปัจจุบันให้เลือกเลยแม้แต่งวดเดียว
// (บัคเดียวกับที่แก้ไปแล้วใน PerformanceReview.js) แก้ให้คำนวณจากปีจริงเสมอ ครอบคลุมปีที่แล้ว+ปีนี้
function buildReviewPeriods() {
  const y = new Date().getFullYear()
  const periods = []
  for (const yr of [y - 1, y]) {
    for (let q = 1; q <= 4; q++) periods.push(`Q${q}/${yr}`)
    periods.push(`ประจำปี ${yr}`)
  }
  return periods
}
const REVIEW_PERIODS = buildReviewPeriods()
function currentQuarterPeriod() {
  const now = new Date()
  return `Q${Math.floor(now.getMonth() / 3) + 1}/${now.getFullYear()}`
}

export default async function PerformancePage(container) {
  const myGen = container.__routerGen
  seedDemoData()
  let period = currentQuarterPeriod()
  let deptFilter = 'all'
  let employees = []
  let loading = true

  async function loadData() {
    loading = true
    try {
      employees = (await listDocs('performance_scorecards', companyScopeFilters(), 'reviewDate', 'desc', 300)).filter(e => !e.deleted)
      // (v1.0.3258) เดิมเอาคะแนนที่หัวหน้ากรอกไว้ไปเขียนทับด้วยยอดค่าคอมทุกงวดรวมกัน (และเทียบกับเป้ารายได้สมมติ 8 ล้าน)
      // คะแนนประเมินจึงไม่ตรงกับที่บันทึก — ตอนนี้ใช้คะแนนที่บันทึกจริง และโชว์จำนวนรถที่ส่งมอบในงวดนั้นไว้ประกอบ
      const sold = employees.length ? await getSoldData().catch(() => []) : []
      employees.forEach(e => { e.soldInPeriod = soldInReviewPeriod(sold, e.name, e.period) })
    } catch (e) { employees = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function filtered() {
    return employees.filter(e => {
      if (deptFilter !== 'all' && e.dept !== deptFilter) return false
      if (e.period !== period) return false
      return true
    })
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = filtered()
    const avgScore = list.length ? (list.reduce((a, e) => a + e.overallScore, 0) / list.length).toFixed(1) : 0
    const topPerformer = list.sort((a, b) => b.overallScore - a.overallScore)[0]

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🎯 Performance Review</div>
            <div class="page-subtitle">ประเมินผลการปฏิบัติงาน — ${beYears(period)}</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="export-btn">📥 ส่งออก</button>
            <button class="btn btn-primary" id="add-review-btn">+ เพิ่มการประเมิน</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('👥 ประเมินแล้ว', list.length + ' คน', 'primary')}
          ${kpi('📊 คะแนนเฉลี่ย', avgScore + '/100', +avgScore >= 85 ? 'success' : +avgScore >= 70 ? 'warning' : 'danger')}
          ${kpi('⭐ ผลงานดีเด่น', escHtml(topPerformer?.name || '-'), 'success')}
          ${kpi('📅 งวด', period, 'secondary')}
        </div>

        <!-- Filters -->
        <div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap;align-items:center">
          <select class="input" id="period-sel" style="max-width:160px">
            ${REVIEW_PERIODS.map(p => `<option value="${p}" ${p===period?'selected':''}>${beYears(p)}</option>`).join('')}
          </select>
          <select class="input" id="dept-sel" style="max-width:160px">
            <option value="all">ทุกแผนก</option>
            ${DEPARTMENTS_LIST.map(d => `<option value="${__escA(d)}" ${deptFilter===d?'selected':''}>${d}</option>`).join('')}
          </select>
        </div>

        <!-- Employee Cards -->
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px, 100%),1fr));gap:14px;margin-bottom:16px">
          ${list.map(e => {
            const pr = PERF_RATING[e.rating]
            return `<div class="card" style="padding:14px;cursor:pointer;--tone:var(--${pr?.color ?? 'secondary'})" data-id="${e.id}" onclick="document.querySelector('[data-id=\'${e.id}\']')?.dispatchEvent(new CustomEvent('open-detail', {bubbles:true}))">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px">
                <div>
                  <div style="font-weight:700;font-size:0.9rem">${escHtml(e.name)}</div>
                  <div style="font-size:0.75rem;color:var(--text-muted)">${escHtml(e.dept)} · ${escHtml(e.role)}${e.soldInPeriod ? ` · 🚗 ส่งมอบในงวดนี้ ${e.soldInPeriod} คัน` : ''}</div>
                </div>
                <span class="badge badge-${pr?.color ?? 'secondary'}">${pr?.label ?? '-'}</span>
              </div>
              <!-- Score bars -->
              ${[['KPI', e.kpiScore, 'primary'],['พฤติกรรม', e.behaviorScore, 'success'],['การเข้างาน', e.attendanceScore, 'warning']].map(([l,s,c]) => `
                <div style="margin-bottom:5px">
                  <div style="display:flex;justify-content:space-between;font-size:0.73rem;margin-bottom:2px">
                    <span style="color:var(--text-muted)">${l}</span><span style="font-weight:700">${s}</span>
                  </div>
                  <div style="background:var(--surface-2);border-radius:3px;height:5px">
                    <div style="width:${s}%;background:var(--${c});height:5px;border-radius:3px"></div>
                  </div>
                </div>
              `).join('')}
              <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px">
                <div style="font-size:1.1rem;font-weight:800;color:var(--${pr?.color ?? 'secondary'})">${e.overallScore.toFixed(1)}<span style="font-size:0.7rem;font-weight:400;color:var(--text-muted)">/100</span></div>
                <div style="font-size:0.75rem">${pr?.icon ?? ''}</div>
              </div>
            </div>`
          }).join('')}
          ${!list.length ? `<div class="empty-state" style="grid-column:1/-1"><div class="empty-state-icon">📊</div><div class="empty-title">ไม่พบข้อมูลการประเมิน</div></div>` : ''}
        </div>

        <!-- Summary table -->
        <div class="card" style="padding:0;overflow:hidden">
          <div class="table-wrap"><table class="table">
            <thead><tr><th>พนักงาน</th><th>แผนก</th><th>KPI</th><th>พฤติกรรม</th><th>เข้างาน</th><th>รวม</th><th>ระดับ</th><th>ปรับเงินเดือน</th><th></th></tr></thead>
            <tbody>
              ${list.map(e => {
                const pr = PERF_RATING[e.rating]
                return `<tr>
                  <td style="font-weight:600;font-size:0.85rem">${escHtml(e.name)}</td>
                  <td style="font-size:0.82rem">${escHtml(e.dept)}</td>
                  <td class="text-right"><span style="color:${e.kpiScore>=90?'var(--success)':e.kpiScore>=70?'var(--warning)':'var(--danger)'}">${e.kpiScore}</span></td>
                  <td class="text-right">${e.behaviorScore}</td>
                  <td class="text-right">${e.attendanceScore}</td>
                  <td class="text-right" style="font-weight:800;color:var(--${pr?.color ?? 'secondary'})">${e.overallScore.toFixed(1)}</td>
                  <td><span class="badge badge-${pr?.color ?? 'secondary'}">${pr?.label ?? '-'}</span></td>
                  <td class="text-right" style="color:var(--success);font-weight:700">+${e.salary_adjustment}%</td>
                  <td style="white-space:nowrap">
                    <button class="btn btn-xs btn-secondary open-review-btn" data-id="${e.id}">ดู</button>
                    <button class="btn btn-xs btn-secondary edit-review-btn" data-id="${e.id}">✏️</button>
                    <button class="btn btn-xs btn-danger del-review-btn" data-id="${e.id}">🗑</button>
                  </td>
                </tr>`
              }).join('')}
            </tbody>
          </table></div>
        </div>
      </div>
    `

    document.getElementById('period-sel')?.addEventListener('change', e => { period = e.target.value; renderPage() })
    document.getElementById('dept-sel')?.addEventListener('change', e => { deptFilter = e.target.value; renderPage() })
    document.getElementById('add-review-btn')?.addEventListener('click', () => openAddForm(null))
    document.getElementById('export-btn')?.addEventListener('click', () => {
      exportToExcel(list.map(e => ({ ชื่อ: e.name, แผนก: e.dept, KPI: e.kpiScore, พฤติกรรม: e.behaviorScore, เข้างาน: e.attendanceScore, รวม: e.overallScore, ระดับ: PERF_RATING[e.rating]?.label, ปรับเงินเดือน: e.salary_adjustment + '%' })), 'performance_review')
      showToast('📥 Export แล้ว!', 'success')
    })
    container.querySelectorAll('.open-review-btn').forEach(b => b.addEventListener('click', () => {
      const e = employees.find(x => x.id === b.dataset.id); if (e) openDetail(e)
    }))
    container.querySelectorAll('.edit-review-btn').forEach(b => b.addEventListener('click', () => {
      const e = employees.find(x => x.id === b.dataset.id); if (e) openAddForm(e)
    }))
    container.querySelectorAll('.del-review-btn').forEach(b => b.addEventListener('click', async () => {
      const e = employees.find(x => x.id === b.dataset.id)
      if (!e) return
      const ok = await confirmDialog({ title: '🗑 ลบการประเมิน', message: `ลบผลการประเมินของ "${e.name}" งวด ${e.period}?`, confirmText: 'ลบ', danger: true })
      if (!ok) return
      try {
        await softDelete('performance_scorecards', e.id)
        showToast('🗑 ลบการประเมินแล้ว', 'warning')
        await loadData()
      } catch (err) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
  }

  function openDetail(e) {
    const pr = PERF_RATING[e.rating]
    openModal({
      title: '📊 ' + escHtml(e.name) + ' — ' + escHtml(e.period),
      size: 'lg',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
          <div>
            <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:8px">ข้อมูลทั่วไป</div>
            ${row('แผนก', escHtml(e.dept))}${row('ตำแหน่ง', escHtml(e.role))}${row('งวด', escHtml(e.period))}${row('ผู้ประเมิน', escHtml(e.reviewer))}${row('วันที่ประเมิน', formatDate(e.reviewDate))}
          </div>
          <div style="text-align:center;padding:16px;background:var(--surface-2);border-radius:var(--radius)">
            <div style="font-size:3rem;font-weight:900;color:var(--${pr?.color ?? 'secondary'})">${e.overallScore.toFixed(1)}</div>
            <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:4px">คะแนนรวม / 100</div>
            <span class="badge badge-${pr?.color ?? 'secondary'}" style="font-size:0.8rem">${pr?.label ?? '-'}</span>
            <div style="margin-top:8px;font-size:1.2rem">${pr?.icon ?? ''}</div>
          </div>
        </div>

        <div style="margin-top:14px;display:grid;grid-template-columns:repeat(3,1fr);gap:12px">
          ${kpi('🎯 KPI', e.kpiScore, e.kpiScore >= 90 ? 'success' : 'warning')}
          ${kpi('🤝 พฤติกรรม', e.behaviorScore, 'primary')}
          ${kpi('⏰ เข้างาน', e.attendanceScore, 'success')}
        </div>

        <div style="margin-top:14px;display:grid;grid-template-columns:1fr 1fr;gap:14px">
          <div>
            <div style="font-size:0.78rem;font-weight:700;margin-bottom:6px">💪 จุดแข็ง</div>
            <div style="font-size:0.83rem;padding:10px;background:rgba(34,197,94,.1);border-radius:var(--radius-sm);color:var(--success)">${escHtml(e.strengths)}</div>
          </div>
          <div>
            <div style="font-size:0.78rem;font-weight:700;margin-bottom:6px">📈 จุดที่ต้องพัฒนา</div>
            <div style="font-size:0.83rem;padding:10px;background:rgba(245,158,11,.1);border-radius:var(--radius-sm);color:var(--warning)">${escHtml(e.improvements)}</div>
          </div>
        </div>

        <div style="margin-top:14px;display:grid;grid-template-columns:1fr 1fr;gap:14px">
          <div>
            <div style="font-size:0.78rem;font-weight:700;margin-bottom:6px">🎯 เป้าหมายงวดนี้</div>
            <div style="font-size:0.83rem;color:var(--text-muted)">${escHtml(e.goals)}</div>
          </div>
          <div>
            <div style="font-size:0.78rem;font-weight:700;margin-bottom:6px">🚀 เป้าหมายงวดหน้า</div>
            <div style="font-size:0.83rem;color:var(--text-muted)">${escHtml(e.nextGoals)}</div>
          </div>
        </div>

        <div style="margin-top:14px;padding:12px;background:var(--surface-2);border-radius:var(--radius-sm);display:flex;justify-content:space-between">
          <span style="font-size:0.83rem">💰 ปรับเงินเดือน</span>
          <strong style="color:var(--success)">+${e.salary_adjustment}%</strong>
          <span style="font-size:0.83rem;margin-left:16px">🎁 Bonus Multiplier</span>
          <strong style="color:var(--primary)">${e.bonus_multiplier}x</strong>
        </div>
      `
    })
  }

  function openAddForm(existing) {
    const isEdit = !!existing
    openModal({
      title: isEdit ? '✏️ แก้ไขการประเมิน' : '+ เพิ่มการประเมิน',
      size: 'md',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="input-group"><label class="input-label">ชื่อพนักงาน *</label><input class="input" id="prf-name" placeholder="ชื่อ-นามสกุล" value="${escHtml(existing?.name || '')}"></div>
          <div class="input-group"><label class="input-label">แผนก</label><select class="input" id="prf-dept">${keepOpt(existing?.dept, DEPARTMENTS_LIST, existing)}${DEPARTMENTS_LIST.map(d => `<option ${existing?.dept===d?'selected':''}>${d}</option>`).join('')}</select></div>
          <div class="input-group"><label class="input-label">ตำแหน่ง</label><input class="input" id="prf-role" placeholder="เซลส์ / ช่าง / บัญชี..." value="${escHtml(existing?.role || '')}"></div>
          <div class="input-group"><label class="input-label">งวดการประเมิน</label><select class="input" id="prf-period">${keepOpt(existing?.period, REVIEW_PERIODS, existing)}${REVIEW_PERIODS.map(p => `<option value="${p}" ${p===(existing?.period||period)?'selected':''}>${beYears(p)}</option>`).join('')}</select></div>
          ${[['prf-kpi','🎯 คะแนน KPI (0-100)','kpiScore'],['prf-beh','🤝 คะแนนพฤติกรรม (0-100)','behaviorScore'],['prf-att','⏰ คะแนนเข้างาน (0-100)','attendanceScore']].map(([id,l,f]) => `<div class="input-group"><label class="input-label">${l}</label><input type="number" class="input" id="${id}" min="0" max="100" value="${existing?.[f] ?? ''}"></div>`).join('')}
        </div>
      `,
      async onConfirm() {
        const name = document.getElementById('prf-name')?.value?.trim()
        if (!name) { showToast('❗ กรุณากรอกชื่อพนักงาน', 'error'); return false }
        const kpi = needNum('#prf-kpi', 'คะแนน KPI', { max: 100 }); if (kpi === null) return false
        const beh = needNum('#prf-beh', 'คะแนนพฤติกรรม', { max: 100 }); if (beh === null) return false
        const att = needNum('#prf-att', 'คะแนนเข้างาน', { max: 100 }); if (att === null) return false
        const overall = (kpi * 0.5 + beh * 0.3 + att * 0.2)
        const rating = overall >= 90 ? 5 : overall >= 80 ? 4 : overall >= 70 ? 3 : overall >= 60 ? 2 : 1
        const fields = {
          name,
          dept: document.getElementById('prf-dept')?.value||'ฝ่ายขาย',
          role: document.getElementById('prf-role')?.value||'',
          period: document.getElementById('prf-period')?.value||period,
          kpiScore: kpi, behaviorScore: beh, attendanceScore: att, overallScore: overall, rating,
          salary_adjustment: Math.round(overall / 20),
        }
        try {
          if (isEdit) {
            await updateDocData('performance_scorecards', existing.id, fields)
          } else {
            await createDoc('performance_scorecards', {
              ...fields,
              reviewer: myName('ผู้จัดการ'), reviewDate: todayBangkok(),
              goals: '', nextGoals: '', strengths: '', improvements: '',
              bonus_multiplier: 1.0,
              companyId: myEffectiveCompanyId(),
            })
          }
          showToast(isEdit ? '✅ แก้ไขการประเมินแล้ว!' : '✅ บันทึกการประเมินแล้ว!', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  await loadData()
  container.addEventListener('open-detail', e => {
    const card = e.target.closest('[data-id]')
    if (card) { const emp = employees.find(x => x.id === card.dataset.id); if (emp) openDetail(emp) }
  })
}

function row(l, v) { return `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--border);font-size:0.82rem"><span style="color:var(--text-muted)">${l}</span><span>${v}</span></div>` }
