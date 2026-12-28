/**
 * สวัสดิการพนักงาน — มีอะไรบ้าง ใครได้ ปีละเท่าไหร่
 * Route: /hr/welfare
 */
import { listLive } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { formatDate, todayBangkok } from '../../utils/format.js'
import { recordBook } from '../../utils/recordBook.js'
import { staffName } from '../../utils/courseBook.js'
import { PER_YEAR, peopleOf, yearCost, welfareTotals } from '../../utils/welfareBook.js'

const CATS = { 'ประกัน': '🛡', 'กองทุน': '🏦', 'สุขภาพ': '🏥', 'สิทธิพิเศษ': '⭐' }
const baht = n => '฿' + Math.round(n).toLocaleString('en-US')

export default async function WelfarePage(container) {
  let staff = []
  await recordBook(container, {
    title: 'สวัสดิการพนักงาน', sub: 'มีอะไรบ้าง ใครได้ ปีละเท่าไหร่', icon: '🎁', addText: 'เพิ่มสวัสดิการ', editText: 'แก้ไขสวัสดิการ', col: 'welfare_items', sort: ['name', 'asc'], scoped: true,
    prepare: async () => { staff = (await listLive('staff', companyScopeFilters(), 'firstName', 'asc', 1000).catch(() => [])).filter(s => !['resigned', 'inactive', 'ลาออก'].includes(s.status)).map(s => ({ id: s.id, name: staffName(s), dept: s.dept || '' })).filter(s => s.name) },
    fields: [
      { key: 'name', label: 'ชื่อสวัสดิการ', required: true, wide: true }, { key: 'category', label: 'หมวด', type: 'select', required: true, options: Object.fromEntries(Object.entries(CATS).map(([k, i]) => [k, `${i} ${k}`])) }, { key: 'provider', label: 'ผู้ให้บริการ' }, { key: 'coverage', label: 'ได้อะไร', wide: true },
      { key: 'cost', label: 'ร้านจ่ายต่อคน (บาท)', type: 'number' }, { key: 'period', label: 'จ่ายทุก', type: 'select', required: true, options: Object.fromEntries(Object.keys(PER_YEAR).map(k => [k, k])) }, { key: 'renewAt', label: 'ต่ออายุหรือครบสัญญา', type: 'date' }, { key: 'state', label: 'สถานะ', type: 'select', required: true, options: { on: 'ใช้อยู่', off: 'เลิกแล้ว' } },
    ],
    defaults: () => ({ category: 'ประกัน', period: 'รายปี', state: 'on' }), formValue: w => ({ ...w, state: w.active === false ? 'off' : 'on' }), nameOf: w => w.name,
    toSave: ({ state, ...r }) => ({ ...r, cost: r.cost ?? 0, active: state === 'on', ...(r.members ? { enrolled: r.members.length } : {}) }),
    more: {
      html: () => '<div id="wf-m" style="margin-top:14px"></div>',
      bind: (el, w) => {
        const has = new Set((w?.members || []).map(m => m.id))
        el.querySelector('#wf-m').innerHTML = staff.length ? `<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:0.9rem">ใครได้สวัสดิการนี้</b><button type="button" class="btn btn-xs btn-secondary" id="wf-all">เลือกทุกคน</button></div><div style="max-height:220px;overflow:auto;margin-top:8px;display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:2px 12px">${staff.map(s => `<label style="display:flex;gap:8px;align-items:center;min-height:36px;cursor:pointer;font-size:0.88rem"><input type="checkbox" class="wf-p" value="${escHtml(s.id)}" ${has.has(s.id) ? 'checked' : ''} style="width:18px;height:18px;flex:none">${escHtml(s.name)}</label>`).join('')}</div>` : ''
        el.querySelector('#wf-all')?.addEventListener('click', () => { const b = [...el.querySelectorAll('.wf-p')], on = b.some(x => !x.checked); b.forEach(x => { x.checked = on }) })
      },
      read: (el, r) => { const ids = new Set([...el.querySelectorAll('.wf-p:checked')].map(x => x.value)), gone = (r?.members || []).filter(m => !staff.some(s => s.id === m.id)); return ids.size || r?.members ? { members: [...staff.filter(s => ids.has(s.id)).map(s => ({ id: s.id, name: s.name })), ...gone] } : {} },
    },
    kpis: rows => { const t = welfareTotals(rows, staff.length); return [['🎁 ใช้อยู่', t.live + ' อย่าง', 'primary'], ['💰 ร้านจ่ายปีละ', baht(t.cost), 'warning'], ['👤 เฉลี่ยต่อคน', t.perHead == null ? '—' : baht(t.perHead), 'primary'], ['👥 พนักงาน', staff.length + ' คน', 'primary']] },
    groups: { key: 'category', all: 'ทั้งหมด', labels: Object.fromEntries(Object.entries(CATS).map(([k, i]) => [k, `${i} ${k}`])) },
    card: w => { const n = peopleOf(w), y = yearCost(w), late = w.renewAt && w.renewAt < todayBangkok(); return { title: `${CATS[w.category] || '🎁'} ${w.name}`, badge: w.active === false ? ['เลิกแล้ว', 'secondary'] : late ? ['ครบสัญญาแล้ว', 'danger'] : null, lines: [w.coverage ? escHtml(w.coverage) : '', w.provider ? `ผู้ให้บริการ ${escHtml(w.provider)}` : '', `👥 ${n} คน${staff.length && n < staff.length ? ` จาก ${staff.length}` : ''}`, w.cost > 0 ? `💰 ${baht(w.cost)} ต่อคน ${escHtml(w.period || '')}${y ? ` · รวมปีละ ${baht(y)}` : ''}` : 'ไม่มีค่าใช้จ่าย', w.renewAt ? `ต่ออายุ ${formatDate(w.renewAt)}` : ''] } },
    empty: 'ยังไม่มีสวัสดิการ',
  })
}
