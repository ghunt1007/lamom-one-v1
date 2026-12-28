/**
 * ภารกิจแข่งขัน
 * Route: /gamification/challenges
 * (v1.0.3295) แข่งยอดขายนับเองจากรถที่ขายในช่วงแข่ง แก้ เลือกคนแข่ง ลบ และสรุปผลได้
 */
import { recordBook } from '../../utils/recordBook.js'
import { openRecord } from '../../utils/recordForm.js'
import { formatDate, todayBangkok, addDaysBangkok } from '../../utils/format.js'
import { confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listLive, updateDocData, getSalesData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { staffChoices } from '../../utils/leadAssign.js'
import { escHtml } from '../../utils/escape.js'
import { dueText } from '../../utils/officeDates.js'
import { challengeView, isAuto, startOf } from '../../utils/challenge.js'

const TYPES = { sales: '💰 ขายรถ (นับให้เอง)', lead: '🧲 หาลูกค้า', service: '🔧 งานบริการ', team: '🤝 งานทีม' }
const PHASE = { on: ['กำลังแข่ง', 'primary'], over: ['หมดเวลา รอสรุปผล', 'warning'], before: ['ยังไม่เริ่ม', 'secondary'], done: ['จบแล้ว', 'success'] }

const score = (c, reload) => openRecord({
  icon: '📊', editText: `ใส่คะแนน ${escHtml(c.name)}`, col: 'gamification_challenges', step: true, fields: [],
  more: {
    html: r => (r.participants || []).map((p, i) => `<div class="input-group" style="margin-top:10px"><label class="input-label" for="ch-p${i}">${escHtml(p.name)}</label><input class="input ch-p" id="ch-p${i}" type="number" inputmode="numeric" min="0" value="${+p.progress || 0}"></div>`).join(''),
    read: (el, r) => ({ participants: r.participants.map((p, i) => ({ ...p, progress: Math.max(0, Number(el.querySelector('#ch-p' + i).value) || 0) })) }),
  },
}, c, { reload })

async function finish(c, reload) {
  const w = c.view.winners
  if (!await confirmDialog({ title: 'สรุปผลและจบการแข่ง', message: w.length ? `ถึงเป้า ${w.map(p => escHtml(p.name)).join(', ')} ได้คะแนนสะสมเพิ่มคนละ 150` : 'ยังไม่มีใครถึงเป้า จบเลยไหม', confirmText: 'จบการแข่ง' })) return
  try { await updateDocData('gamification_challenges', c.id, { participants: c.view.people, status: 'completed' }); showToast('🏁 สรุปผลแล้ว', 'success'); await reload() } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
}

export default async function ChallengesPage(container) {
  const today = todayBangkok()
  const staff = staffChoices(await listLive('staff', companyScopeFilters(), 'firstName', 'asc', 500).catch(() => [])).map(s => s.name)
  return recordBook(container, {
    title: 'ภารกิจแข่งขัน', sub: 'แข่งขายรถนับคะแนนให้เองจากรถที่ขายจริง', icon: '🎯', addText: 'สร้างภารกิจ', col: 'gamification_challenges', sort: ['endDate', 'desc'], empty: 'ยังไม่มีภารกิจ',
    fields: [
      { key: 'name', label: 'ชื่อภารกิจ', required: true, wide: true }, { key: 'type', label: 'แข่งอะไร', type: 'select', options: TYPES, required: true }, { key: 'target', label: 'เป้าต่อคน (จำนวน)', type: 'number', required: true },
      { key: 'startDate', label: 'เริ่ม', type: 'date', required: true }, { key: 'endDate', label: 'สิ้นสุด', type: 'date', required: true }, { key: 'reward', label: 'รางวัล', wide: true },
    ],
    defaults: () => ({ type: 'sales', startDate: today, endDate: addDaysBangkok(7), participants: staff.map(name => ({ name })) }), extra: { status: 'active' },
    formValue: c => ({ ...c, startDate: startOf(c) }),
    check: row => row.endDate < row.startDate ? 'วันสิ้นสุดต้องหลังวันเริ่ม' : '',
    more: {
      html: c => { const on = new Set((c.participants || []).map(p => p.name)); return `<div style="font-size:0.85rem;font-weight:600;margin:16px 0 8px">คนที่แข่ง</div><div style="display:flex;flex-wrap:wrap;gap:8px 16px">${[...new Set([...staff, ...on])].map(n => `<label style="display:flex;gap:6px;align-items:center;font-size:0.85rem;min-height:32px"><input type="checkbox" class="ch-who" value="${escHtml(n)}" ${on.has(n) ? 'checked' : ''}> ${escHtml(n)}</label>`).join('') || '<span style="color:var(--text-muted);font-size:0.85rem">เพิ่มพนักงานในหน้า HR ก่อน</span>'}</div>` },
      read: (el, c) => ({ participants: [...el.querySelectorAll('.ch-who:checked')].map(x => (c?.participants || []).find(p => p.name === x.value) || { name: x.value, progress: 0 }) }),
    },
    async prepare(rows) {
      const sales = rows.some(isAuto) ? await getSalesData().catch(() => []) : []
      rows.forEach(c => { c.view = challengeView(c, sales, today); c.phase = c.view.phase })
    },
    groups: { key: 'phase', labels: Object.fromEntries(Object.entries(PHASE).map(([k, v]) => [k, v[0]])) },
    kpis: rows => { const n = k => rows.filter(c => c.phase === k).length; return [['กำลังแข่ง', n('on') + ' ภารกิจ', 'primary'], ['รอสรุปผล', n('over') + ' ภารกิจ', n('over') ? 'warning' : 'success'], ['จบแล้ว', n('done') + ' ภารกิจ', 'secondary']] },
    card: c => ({ title: c.name || '-', badge: PHASE[c.phase], lines: [[TYPES[c.type], c.reward && `🎁 ${c.reward}`].filter(Boolean).map(escHtml).join(' · '), `${formatDate(startOf(c))} ถึง ${formatDate(c.endDate)}${c.phase === 'on' ? ` · ${dueText(c.endDate)}` : ''}`,
      ...c.view.people.slice(0, 5).map((p, i) => { const pct = c.target > 0 ? Math.min(100, Math.round((p.progress || 0) / c.target * 100)) : 0; return `<span style="display:flex;justify-content:space-between;gap:8px;color:var(--text)"><span>${i === 0 && p.progress > 0 ? '👑 ' : ''}${escHtml(p.name)}</span><span>${p.progress || 0}/${c.target}</span></span><span style="display:block;background:var(--surface-2);border-radius:4px;height:6px;margin-top:3px"><span style="display:block;width:${pct}%;height:6px;border-radius:4px;background:var(--${pct >= 100 ? 'success' : 'primary'})"></span></span>` }),
      c.view.people.length > 5 && `และอีก ${c.view.people.length - 5} คน`, !c.view.people.length && 'ยังไม่ได้เลือกคนแข่ง'] }),
    excel: c => ({ ภารกิจ: c.name, เริ่ม: startOf(c), สิ้นสุด: c.endDate, เป้า: c.target, รางวัล: c.reward, อันดับ: c.view.people.map(p => `${p.name} ${p.progress || 0}`).join(', ') }),
    keep: c => c.phase === 'done' ? 'สรุปผลและให้คะแนนไปแล้ว ลบไม่ได้' : '',
    actions: (c, reload) => c.phase === 'done' ? [] : [...(isAuto(c) || !(c.participants || []).length ? [] : [{ label: '📊 ใส่คะแนน', run: () => score(c, reload) }]), { label: '🏁 สรุปผลและจบ', run: () => finish(c, reload) }],
  })
}
