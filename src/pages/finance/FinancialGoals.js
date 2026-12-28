/**
 * Financial Goals — เป้าหมายการเงิน
 * Route: /finance/goals
 *
 * (v1.0.3296) รถที่ขาย ยอดขาย และรายได้บริการ นับจากข้อมูลจริงให้เอง (เดิมต้องมากรอกยอดปัจจุบันเองทุกครั้ง) · แก้และลบเป้าได้
 */
import { todayBangkok } from '../../utils/format.js'
import { getSalesData, listLive } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { openRecord, editBtn, bindEdit } from '../../utils/recordForm.js'
import { goalState, goalPeriod, isAuto, canAuto } from '../../utils/goalTrack.js'

const PERIODS = ['รายเดือน', 'รายไตรมาส', 'รายปี']
const CATS = {
  units: { label: 'รถที่ขายได้', icon: '🚗', unit: 'คัน' },
  revenue: { label: 'ยอดขายรถ', icon: '💰', unit: 'บาท' },
  service: { label: 'รายได้บริการ', icon: '🔧', unit: 'บาท' },
  profit: { label: 'กำไร', icon: '📈', unit: 'บาท' },
  cashflow: { label: 'กระแสเงินสด', icon: '💸', unit: 'บาท' },
}
const text = (g, v) => g.unit === 'บาท' ? '฿' + Math.round(v).toLocaleString('en-US') : `${(Math.round(v * 10) / 10).toLocaleString('en-US')} ${g.unit || ''}`.trim()

export const GOAL_FORM = {
  icon: '🎯', addText: 'ตั้งเป้าหมาย', editText: 'แก้เป้าหมาย', col: 'financial_goals', scoped: true, nameOf: r => r.title,
  fields: [
    { key: 'title', label: 'ชื่อเป้าหมาย', required: true, wide: true },
    { key: 'cat', label: 'ประเภท', type: 'select', required: true, options: Object.fromEntries(Object.entries(CATS).map(([k, c]) => [k, c.label])) },
    { key: 'period', label: 'ช่วงเวลา', type: 'select', required: true, options: Object.fromEntries(PERIODS.map(p => [p, p])) },
    { key: 'target', label: 'เป้าหมาย', type: 'number', required: true },
    { key: 'track', label: 'ยอดที่ทำได้', type: 'select', required: true, options: { auto: 'ระบบนับจากข้อมูลจริง', manual: 'กรอกเอง' } },
    { key: 'current', label: 'ยอดที่ทำได้ตอนนี้ (ถ้ากรอกเอง)', type: 'number' },
  ],
  defaults: () => ({ cat: 'units', period: 'รายเดือน', track: 'auto' }),
  formValue: r => ({ ...r, track: r.track || 'manual' }),
  check: row => row.track === 'auto' && !canAuto(row.cat) ? `${CATS[row.cat]?.label || 'ประเภทนี้'} ระบบยังนับให้ไม่ได้ เลือก "กรอกเอง"` : '',
  toSave: (row, r) => ({ ...row, current: row.current ?? 0, unit: r && r.cat === row.cat && r.unit ? r.unit : CATS[row.cat]?.unit || r?.unit || 'บาท' }),
}

export default async function FinancialGoalsPage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  let goals = [], data = {}, period = 'all'

  async function load() {
    const cs = companyScopeFilters(), safe = p => p.catch(() => [])
    const [g, sales, jobs] = await Promise.all([safe(listLive('financial_goals', cs, 'title', 'asc', 500)), safe(getSalesData()), safe(listLive('job_cards', cs, 'createdAt', 'desc', 5000))])
    goals = g; data = { sales, jobs }
    if (container.__routerGen === myGen) render()
  }

  function render() {
    const all = goals.map(g => ({ g, s: goalState(g, data, today) })), list = all.filter(x => period === 'all' || x.g.period === period)
    const n = t => all.filter(x => x.s.tone === t).length
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
          <div class="page-header">
            <div>
              <div class="page-title">🎯 เป้าหมายการเงิน</div>
              <div class="page-subtitle">รถที่ขาย ยอดขาย และรายได้บริการ ระบบนับจากข้อมูลจริงให้เอง</div>
            </div>
            <div class="page-actions"><button class="btn btn-primary" id="goal-add">+ ตั้งเป้าหมาย</button></div>
          </div>
        </section>
        ${goals.length ? `<div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:14px">
          ${kpi('🎯 เป้าหมาย', goals.length, 'primary')}
          ${kpi('✅ ตามแผน', n('success'), 'success')}
          ${kpi('⚠️ ช้ากว่าแผน', n('warning') + n('danger'), n('danger') ? 'danger' : 'secondary')}
        </div>
        <div role="group" aria-label="เลือกช่วงเวลา" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
          ${['all', ...PERIODS].map(p => `<button class="btn btn-sm ${period === p ? 'btn-primary' : 'btn-secondary'}" data-p="${p}" aria-pressed="${period === p}">${p === 'all' ? 'ทั้งหมด' : p}</button>`).join('')}
        </div>` : ''}
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));gap:12px">${list.map(card).join('')}</div>
        ${list.length ? '' : `<div class="card empty-state" style="padding:36px 20px;text-align:center"><div class="empty-icon">🎯</div><div class="empty-title">${goals.length ? 'ไม่มีเป้าในช่วงนี้' : 'ยังไม่มีเป้าหมาย'}</div>${goals.length ? '' : '<div class="empty-sub">ใส่แค่ตัวเลขเป้า ระบบนับยอดที่ทำได้ให้</div>'}</div>`}
      </div>`
    container.querySelector('#goal-add').addEventListener('click', () => openRecord(GOAL_FORM, null, { rows: goals, reload: load }))
    container.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => { period = b.dataset.p; render() }))
    bindEdit(container, GOAL_FORM, goals, load)
  }

  function card({ g, s }) {
    const c = CATS[g.cat], p = goalPeriod(g.period, today), left = Math.max(0, (Number(g.target) || 0) - s.value)
    return `<div class="card" style="padding:16px;--tone:var(--${s.tone})">
      <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start">
        <div style="min-width:0">
          <div style="font-weight:700;overflow-wrap:anywhere">${c?.icon || '🎯'} ${escHtml(g.title)}</div>
          <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px">${g.period === 'รายเดือน' ? 'เดือนนี้' : p.label} · ${isAuto(g) ? 'นับจากข้อมูลจริง' : 'กรอกเอง'}</div>
        </div>
        <div style="font-size:1.5rem;font-weight:900;color:var(--${s.tone});line-height:1">${s.pct == null ? '-' : s.pct + '%'}</div>
      </div>
      <div style="position:relative;background:var(--surface-2);border-radius:4px;height:10px;margin:12px 0 8px"><div style="width:${Math.min(100, s.pct || 0)}%;background:var(--${s.tone});height:10px;border-radius:4px"></div></div>
      <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:0.8rem"><strong>${escHtml(text(g, s.value))}</strong><span style="color:var(--text-muted)">เป้า ${escHtml(text(g, Number(g.target) || 0))}</span></div>
      <div style="font-size:0.78rem;color:var(--${s.tone});margin-top:4px">${s.word}${left ? ` · เหลืออีก ${escHtml(text(g, left))}` : ''}</div>
      <div style="margin-top:10px">${editBtn(g.id)}</div>
    </div>`
  }

  await load()
}
