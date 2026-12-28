/**
 * พนักงานใหม่ เริ่มงานวันแรก
 * Route: /hr/onboarding
 */
import { recordBook } from '../../utils/recordBook.js'
import { ONBOARD_STEPS, stepDue, onboardState } from '../../utils/onboard.js'
import { todayBangkok, dmy } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'

const CATS = { docs: '📄 เอกสาร', system: '💻 ระบบ', equip: '🛠 อุปกรณ์', meeting: '🤝 พบทีม', training: '🎓 อบรม', extra: '📌 เพิ่มเติม' }
const ST = { late: ['มีงานเลยกำหนด', 'danger'], doing: ['กำลังเริ่มงาน', 'primary'], soon: ['ยังไม่เริ่มงาน', 'secondary'], done: ['ครบแล้ว', 'success'] }

const stepHtml = (t, start) => { const due = stepDue(start, t), late = !t.done && due && due < todayBangkok(); return `<label style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border);cursor:pointer;font-size:0.88rem"><input type="checkbox" data-step="${escHtml(t.id)}" ${t.done ? 'checked' : ''} style="width:18px;height:18px;flex:none;accent-color:var(--primary)"><span style="flex:1;min-width:0">${escHtml(t.task)}</span><span style="flex:none;font-size:0.75rem;color:var(--${late ? 'danger' : 'text-muted'})">${due ? dmy(due) : ''}</span></label>` }
export default container => recordBook(container, {
  title: 'พนักงานใหม่', sub: 'สิ่งที่ต้องทำให้ครบตั้งแต่วันแรก · ขั้นที่ถึงกำหนดขึ้นปฏิทินงานให้เอง', icon: '🎉', addText: 'เพิ่มพนักงานใหม่', col: 'onboarding_staff', sort: ['startDate', 'desc'], scoped: true, empty: 'ยังไม่มีพนักงานใหม่',
  fields: [{ key: 'name', label: 'ชื่อพนักงาน', required: true }, { key: 'role', label: 'ตำแหน่ง' }, { key: 'dept', label: 'แผนก', suggest: ['ฝ่ายขาย', 'บริการ', 'การเงิน', 'บุคคล', 'การตลาด'] }, { key: 'startDate', label: 'วันเริ่มงาน', type: 'date', required: true }, { key: 'buddy', label: 'ผู้ดูแล' }],
  defaults: () => ({ startDate: todayBangkok(), tasks: ONBOARD_STEPS.map(t => ({ ...t, done: false })) }),
  more: {
    html: v => `<div style="margin-top:16px">${Object.entries(CATS).map(([c, l]) => { const ts = (v.tasks || []).filter(t => (CATS[t.cat] ? t.cat : 'extra') === c); return ts.length ? `<div style="font-weight:700;font-size:0.82rem;margin:12px 0 2px">${l}</div>${ts.map(t => stepHtml(t, v.startDate)).join('')}` : '' }).join('')}
      <div class="input-group" style="margin:14px 0 0"><label class="input-label" for="ob-extra">เพิ่มขั้นตอนอื่น (บรรทัดละเรื่อง)</label><textarea class="input" id="ob-extra" rows="2"></textarea></div></div>`,
    read: (el, r) => {
      const base = r?.tasks || ONBOARD_STEPS.map(t => ({ ...t, done: false })), extra = el.querySelector('#ob-extra').value.split('\n').map(x => x.trim()).filter(Boolean)
      return { tasks: [...base.map(t => { const done = !!el.querySelector(`[data-step="${CSS.escape(t.id)}"]`)?.checked; return done === !!t.done ? t : { ...t, done, doneOn: done ? todayBangkok() : '' } }), ...extra.map((task, i) => ({ id: `X${Date.now()}${i}`, cat: 'extra', task, dueDay: 7, done: false }))] }
    },
  },
  prepare(rows) { rows.forEach(r => { r._o = onboardState(r); r._st = r._o.key }) },
  groups: { key: '_st', labels: Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]])) },
  kpis: rows => { const c = k => rows.filter(r => r._st === k).length; return [['กำลังเริ่มงาน', c('doing') + c('late') + ' คน', 'primary'], ['ขั้นตอนเลยกำหนด', rows.reduce((a, r) => a + r._o.late, 0) + ' เรื่อง', c('late') ? 'danger' : 'success'], ['ยังไม่เริ่มงาน', c('soon') + ' คน', 'primary'], ['ครบแล้ว', c('done') + ' คน', 'success']] },
  card: r => ({ title: r.name || '-', badge: ST[r._st], lines: [[r.role, r.dept].filter(x => x && x !== '—').map(escHtml).join(' · '), `เริ่มงาน ${dmy(r.startDate)}${r.buddy ? ` · ผู้ดูแล ${escHtml(r.buddy)}` : ''}`, `<span style="display:block;height:6px;border-radius:3px;background:var(--surface-2);overflow:hidden;margin:4px 0"><span style="display:block;height:100%;width:${r._o.pct}%;background:var(--${r._o.pct === 100 ? 'success' : 'primary'})"></span></span>ทำแล้ว ${r._o.done} จาก ${r._o.total}`, r._o.next ? `ต่อไป: ${escHtml(r._o.next.task)}` : ''] }),
  excel: r => ({ ชื่อ: r.name, ตำแหน่ง: r.role, แผนก: r.dept, วันเริ่มงาน: dmy(r.startDate), ทำแล้ว: `${r._o.done}/${r._o.total}` }),
})
