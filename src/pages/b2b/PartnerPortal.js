/**
 * พาร์ทเนอร์
 * Route: /b2b/partners
 */
import { recordBook } from '../../utils/recordBook.js'
import { mergePartners, partnerStats } from '../../utils/partnerBook.js'
import { listLive, softDelete } from '../../core/db.js'
import { navigate } from '../../core/router.js'
import { todayBangkok, dmy, formatCurrency } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'

const TYPES = { broker: '🤵 นายหน้า', referral: '👥 คนแนะนำลูกค้า', reseller: '🤝 ตัวแทนขาย', dealer: '🚗 ดีลเลอร์พันธมิตร', insurance: '🛡 ประกัน', finance: '💳 ไฟแนนซ์', leasing: '🔑 บริษัทเช่ารถ', fleet: '🏢 องค์กร', government: '🏛 ราชการ', service: '🔧 ศูนย์บริการ', ev_infra: '⚡ สถานีชาร์จ' }
const ST = { active: ['ใช้งานอยู่', 'success'], pending: ['รออนุมัติ', 'warning'], inactive: ['หยุดใช้งาน', 'secondary'] }
const show = v => v && v !== '-' && v !== '—' ? escHtml(v) : ''

export default container => recordBook(container, {
  title: 'พาร์ทเนอร์', sub: 'คนและบริษัทที่พาลูกค้ามาให้ · ยอดดีลนับจากค่าแนะนำที่บันทึกจริง', icon: '🤝', addText: 'เพิ่มพาร์ทเนอร์', col: 'b2b_partners', empty: 'ยังไม่มีพาร์ทเนอร์',
  async load() {
    const g = (c, by, dir = 'asc') => listLive(c, [], by, dir, 1000).catch(() => []), [a, b, fees] = await Promise.all([g('b2b_partners', 'name'), g('b2b_corporate_partners', 'name'), g('partner_commissions', 'date', 'desc')])
    return mergePartners(a, b).map(p => ({ ...p, _s: partnerStats(p, fees) })).sort((x, y) => y._s.value - x._s.value || String(x.name).localeCompare(String(y.name), 'th'))
  },
  fields: [
    { key: 'name', label: 'ชื่อพาร์ทเนอร์', required: true, wide: true }, { key: 'type', label: 'ประเภท', type: 'select', options: TYPES, required: true }, { key: 'status', label: 'สถานะ', type: 'select', options: Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]])), required: true },
    { key: 'commissionRate', label: 'ค่าแนะนำที่ตกลง (%)', type: 'number' }, { key: 'contact', label: 'ผู้ติดต่อ' }, { key: 'phone', label: 'เบอร์โทร', type: 'tel' }, { key: 'email', label: 'อีเมล', type: 'email' }, { key: 'joinDate', label: 'ร่วมงานตั้งแต่', type: 'date' }, { key: 'note', label: 'หมายเหตุ', type: 'textarea' },
  ],
  defaults: () => ({ type: 'broker', status: 'active', joinDate: todayBangkok() }), check: r => r.commissionRate > 100 ? 'ค่าแนะนำเกิน 100%' : '',
  afterDelete: r => r.twin && softDelete(r.twin.col, r.twin.id),
  groups: { key: 'type', labels: TYPES },
  detail: r => r.oldDeals?.length ? `<div style="font-size:0.82rem;margin-bottom:14px"><b>ดีลที่เคยจดไว้</b>${r.oldDeals.slice(-8).map(d => `<div style="color:var(--text-muted);margin-top:3px">${escHtml(d.desc || '')} · ${d.units || 1} คัน · ${formatCurrency(d.value)}${d.status === 'cancelled' ? ' · ยกเลิก' : ''}</div>`).join('')}</div>` : '',
  actions: r => [{ label: '💰 บันทึกค่าแนะนำ', run: () => navigate(`/b2b/partner-commission?partner=${encodeURIComponent(r.name)}${r.commissionRate != null ? `&rate=${r.commissionRate}` : ''}`) }],
  kpis: rows => { const t = k => rows.reduce((a, r) => a + r._s[k], 0); return [['ใช้งานอยู่', rows.filter(r => r.status === 'active').length + ' ราย', 'primary'], ['ดีลที่พามา', t('deals') + ' ดีล', 'success'], ['มูลค่าดีล', formatCurrency(t('value')), 'success'], ['ค่าแนะนำรอจ่าย', formatCurrency(t('owed')), t('owed') ? 'warning' : 'success']] },
  card: r => ({ title: r.name || '-', badge: ST[r.status] || ['-', 'secondary'], lines: [[TYPES[r.type], r.commissionRate != null && r.commissionRate !== '' && `ค่าแนะนำ ${r.commissionRate}%`].filter(Boolean).join(' · '), [show(r.contact), show(r.phone)].filter(Boolean).join(' · '),
    r._s.deals ? `พามา <b style="color:var(--success)">${r._s.deals} ดีล ${formatCurrency(r._s.value)}</b>` : 'ยังไม่มีดีล', [r._s.talking && `กำลังคุย ${r._s.talking} ดีล`, r._s.owed && `รอจ่ายค่าแนะนำ ${formatCurrency(r._s.owed)}`, r._s.paid && `จ่ายแล้ว ${formatCurrency(r._s.paid)}`].filter(Boolean).join(' · '), r.joinDate && `ร่วมงานตั้งแต่ ${dmy(r.joinDate)}`] }),
})
