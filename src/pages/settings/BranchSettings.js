/**
 * สาขา — ที่อยู่ เบอร์ ผู้จัดการ และรถที่อยู่สาขานั้นตอนนี้ (ชื่อสาขาใช้ในหน้าโอนรถ)
 * Route: /settings/branches
 */
import { recordBook } from '../../utils/recordBook.js'
import { listLive } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { isProgramOwner } from '../../core/hierarchy.js'
import { callLink } from '../../utils/callLink.js'
import { escHtml } from '../../utils/escape.js'

const GONE = ['sold', 'ขายแล้ว', 'ส่งมอบแล้ว'], ST = { active: ['เปิดอยู่', 'success'], planned: ['กำลังจะเปิด', 'warning'], closed: ['ปิดแล้ว', 'secondary'] }
export default container => recordBook(container, {
  title: 'สาขา', sub: isProgramOwner() ? 'ชื่อสาขาใช้เลือกปลายทางตอนโอนรถ' : 'เพิ่มหรือแก้สาขาได้เฉพาะเจ้าของโปรแกรม', icon: '🏬', addText: 'เพิ่มสาขา', editText: 'แก้ไขสาขา', readOnly: !isProgramOwner(),
  col: 'branches', sort: ['name', 'asc'], empty: 'ยังไม่มีสาขา',
  fields: [
    { key: 'name', label: 'ชื่อสาขา', required: true }, { key: 'code', label: 'รหัสสาขา' }, { key: 'address', label: 'ที่อยู่', type: 'textarea' }, { key: 'phone', label: 'โทรศัพท์', type: 'tel' }, { key: 'email', label: 'อีเมล' },
    { key: 'manager', label: 'ผู้จัดการสาขา' }, { key: 'status', label: 'สถานะ', type: 'select', options: Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]])), required: true },
  ],
  defaults: () => ({ status: 'active' }), formValue: r => ({ ...r, status: r.status || 'active' }), extra: { isMain: false },
  keep: r => r.isMain ? 'สาขาหลักลบไม่ได้' : '',
  async prepare(rows) {
    const cars = (await listLive('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 3000).catch(() => [])).filter(v => !GONE.includes(v.status))
    rows.forEach(b => { b._cars = cars.filter(v => String(v.location || v.branch || '').trim() === String(b.name || '').trim()).length })
    rows.sort((a, b) => (b.isMain ? 1 : 0) - (a.isMain ? 1 : 0))
  },
  kpis: rows => [['🏬 สาขาที่เปิดอยู่', rows.filter(b => (b.status || 'active') === 'active').length, 'primary'], ['🚗 รถที่ระบุสาขาแล้ว', rows.reduce((a, b) => a + b._cars, 0) + ' คัน', 'success']],
  card: b => ({
    title: [b.name || '-', b.code && `(${b.code})`].filter(Boolean).join(' '), badge: b.isMain ? ['สาขาหลัก', 'primary'] : ST[b.status || 'active'],
    lines: [b.address && `📍 ${escHtml(b.address)}`, b.phone && `📞 ${callLink(b.phone)}`, b.manager && `👤 ผู้จัดการ ${escHtml(b.manager)}`, `🚗 รถอยู่ที่นี่ ${b._cars} คัน`],
  }),
})
