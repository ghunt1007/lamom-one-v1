/**
 * เป้าทีมและฝ่าย — ตั้งเป้ารายเดือน ผลจริงระบบนับให้
 * Route: /hr/targets
 */
import { todayBangkok } from '../../utils/format.js'
import { monShort } from '../../utils/monthShort.js'
import { showToast, getState } from '../../core/store.js'
import { confirmDialog } from '../../utils/modal.js'
import { listLive, createDoc } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { openRecord } from '../../utils/recordForm.js'
import { METRICS, fmtMetric, isAuto, targetState } from '../../utils/teamTarget.js'
import { fillActuals } from '../../utils/teamTargetLoad.js'

const DEPTS = ['ฝ่ายขาย', 'ฝ่ายบริการ', 'ฝ่ายการเงิน', 'ฝ่าย HR', 'ฝ่าย IT', 'ผู้บริหาร']
const shift = (ym, n) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7) }

export default async function TeamTargetsPage(container) {
  const myGen = container.__routerGen, today = todayBangkok(), boss = ['owner', 'admin', 'manager'].includes(getState('role') || getState('user')?.role)
  let all = [], month = today.slice(0, 7)
  async function load() {
    try { all = await fillActuals(await listLive('team_targets', companyScopeFilters(), 'department', 'asc', 1000)) } catch { showToast('โหลดเป้าไม่สำเร็จ', 'error') }
    if (container.__routerGen === myGen) render()
  }
  const FORM = {
    icon: '🎯', addText: 'ตั้งเป้า', editText: 'แก้เป้า', col: 'team_targets', scoped: true, nameOf: t => `${t.department} ${METRICS[t.metric]?.[0] || ''}`,
    fields: [
      { key: 'department', label: 'ฝ่าย', required: true, suggest: DEPTS }, { key: 'team', label: 'ทีมย่อย (ไม่มีให้เว้นว่าง)' },
      { key: 'metric', label: 'วัดจาก', type: 'select', required: true, options: Object.fromEntries(Object.entries(METRICS).map(([k, [l, u]]) => [k, u ? `${l} (${u})` : l])) },
      { key: 'period', label: 'เดือน', type: 'month', required: true }, { key: 'target', label: 'เป้า', type: 'number', required: true },
      { key: 'track', label: 'ผลจริง', type: 'select', required: true, options: { auto: 'ระบบนับจากข้อมูลจริง', manual: 'กรอกเอง' } }, { key: 'actual', label: 'ผลจริงตอนนี้ (ถ้ากรอกเอง)', type: 'number' },
    ],
    defaults: () => ({ department: 'ฝ่ายขาย', metric: 'units', period: month, track: 'auto' }), formValue: t => ({ ...t, track: isAuto(t) ? 'auto' : 'manual', actual: isAuto(t) ? null : t.actual }),
    check: r => r.track === 'auto' && !isAuto(r) ? (r.team ? 'เป้าของทีมย่อยระบบยังแยกยอดให้ไม่ได้ เลือก "กรอกเอง"' : 'ตัวชี้วัดนี้ระบบยังนับให้ไม่ได้ เลือก "กรอกเอง"') : '',
    toSave: r => ({ ...r, actual: r.actual ?? 0 }),
  }
  async function copyPrev(rows) {
    if (!await confirmDialog({ title: 'ใช้เป้าเดิม', message: `ตั้งเป้า ${monShort(month)} เท่ากับเดือนก่อน ${rows.length} รายการ?`, confirmText: 'ใช้เป้าเดิม' })) return
    try { for (const t of rows) await createDoc('team_targets', { department: t.department, team: t.team || '', metric: t.metric, period: month, target: t.target, track: isAuto(t) ? 'auto' : 'manual', actual: 0, companyId: t.companyId ?? myEffectiveCompanyId() }); showToast('✅ ตั้งเป้าแล้ว', 'success') } catch { showToast('บันทึกไม่ครบ ลองดูรายการอีกครั้ง', 'error') }
    await load()
  }
  function render() {
    const rows = all.filter(t => t.period === month).map(t => ({ t, s: targetState(t, today) })), prev = all.filter(t => t.period === shift(month, -1)), depts = [...new Set(rows.map(r => r.t.department))], n = w => rows.filter(r => r.s.tone === w).length
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">🎯 เป้าทีมและฝ่าย</div><div class="page-subtitle">ตั้งเป้ารายเดือน ระบบนับผลจริงให้</div></div>${boss ? '<div class="page-actions"><button class="btn btn-primary" id="tt-add">+ ตั้งเป้า</button></div>' : ''}</div></section>
        <div style="display:flex;align-items:center;justify-content:center;gap:12px;margin-bottom:14px"><button class="btn btn-sm btn-secondary tt-m" data-n="-1" aria-label="เดือนก่อน">◀</button><b style="min-width:110px;text-align:center">${monShort(month)}</b><button class="btn btn-sm btn-secondary tt-m" data-n="1" aria-label="เดือนถัดไป">▶</button></div>
        ${rows.length ? `<div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">${kpi('🎯 เป้าทั้งหมด', rows.length, 'primary')}${kpi('✅ ถึงเป้า/ตามแผน', n('success'), 'success')}${kpi('🐢 ช้าเล็กน้อย', n('warning'), n('warning') ? 'warning' : 'success')}${kpi('⚠️ ต้องเร่ง', n('danger'), n('danger') ? 'danger' : 'success')}</div>` : ''}
        ${depts.map(d => `<b style="display:block;margin:16px 0 9px">${escHtml(d)}</b><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(310px,100%),1fr));gap:10px">${rows.filter(r => r.t.department === d).map(({ t, s }) => `<div class="card" style="padding:14px 16px;--tone:var(--${s.tone === 'text-muted' ? 'border' : s.tone})">
          <div style="display:flex;justify-content:space-between;gap:10px"><b style="min-width:0;overflow-wrap:anywhere">${METRICS[t.metric]?.[0] || escHtml(t.metric)}${t.team ? ` <span style="font-weight:400;color:var(--text-muted)">ทีม ${escHtml(t.team)}</span>` : ''}</b><span style="flex:none;color:var(--${s.tone});font-weight:700;font-size:0.86rem">${s.word}</span></div>
          <div style="font-size:1.45rem;font-weight:900;margin-top:6px">${t.actual == null ? '—' : fmtMetric(t.metric, t.actual)} <span style="font-size:0.86rem;font-weight:400;color:var(--text-muted)">จากเป้า ${fmtMetric(t.metric, t.target)}</span></div>
          <div style="height:7px;border-radius:4px;background:var(--surface-2);overflow:hidden;margin:10px 0"><div style="height:100%;width:${Math.min(100, s.pct || 0)}%;background:var(--${s.tone})"></div></div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:0.8rem;color:var(--text-muted)"><span>${s.pct == null ? '' : s.pct + '% · '}${t.auto ? 'ระบบนับให้' : 'กรอกเอง'}</span>${boss ? `<button class="btn btn-xs btn-secondary tt-e" data-id="${escHtml(t.id)}">✏️ แก้ไข</button>` : ''}</div></div>`).join('')}</div>`).join('') || `<div class="card empty-state" style="padding:34px"><div class="empty-icon">🎯</div><div class="empty-title">เดือนนี้ยังไม่ได้ตั้งเป้า</div>${boss && prev.length ? `<button class="btn btn-primary" id="tt-copy" style="margin-top:12px">ใช้เป้าเดิมจากเดือนก่อน ${prev.length} รายการ</button>` : ''}</div>`}
      </div>`
    const on = (s, fn) => container.querySelectorAll(s).forEach(b => b.addEventListener('click', () => fn(b.dataset)))
    on('#tt-add', () => openRecord(FORM, null, { rows: all, reload: load })); on('.tt-e', d => openRecord(FORM, all.find(t => t.id === d.id), { rows: all, reload: load })); on('.tt-m', d => { month = shift(month, +d.n); render() }); on('#tt-copy', () => copyPrev(prev))
  }
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await load()
}
