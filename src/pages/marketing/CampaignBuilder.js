/**
 * แคมเปญโฆษณา
 * Route: /marketing/campaigns
 */
import { recordBook } from '../../utils/recordBook.js'
import { loadCampaigns } from '../../utils/campaignLoad.js'
import { CHANNELS, typeOf, uniq } from '../../utils/campaignBook.js'
import { formatCurrency, formatDate, todayBangkok, addDaysBangkok } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'

const ST = { active: ['กำลังวิ่ง', 'success'], planned: ['ยังไม่เริ่ม', 'primary'], paused: ['พักไว้', 'warning'], draft: ['ร่าง', 'secondary'], ended: ['จบแล้ว', 'secondary'] }
const label = Object.fromEntries(Object.entries(CHANNELS).map(([k, v]) => [k, v.join(' ')]))
const money = v => v == null ? '-' : formatCurrency(v)
const stat = (l, v) => `<span style="flex:1;min-width:0;text-align:center"><span style="display:block;font-size:0.7rem">${l}</span><b style="color:var(--text)">${v}</b></span>`

export default container => recordBook(container, {
  title: 'แคมเปญโฆษณา', sub: 'ใส่แค่ยอดที่จ่าย ลีดและการจองระบบนับจากลูกค้าจริงให้', icon: '📣', addText: 'เพิ่มแคมเปญ', col: 'marketing_campaigns', empty: 'ยังไม่มีแคมเปญ',
  load: () => loadCampaigns(),
  fields: [
    { key: 'name', label: 'ชื่อแคมเปญ (ตรงกับชื่อในเฟซบุ๊กจะนับแม่นที่สุด)', required: true, wide: true }, { key: 'channel', label: 'ช่องทาง', type: 'select', options: label, required: true },
    { key: 'status', label: 'สถานะ', type: 'select', options: { active: 'เปิดใช้ (เริ่มและจบตามวันที่)', paused: 'พักไว้', draft: 'ร่าง', ended: 'จบแล้ว' }, required: true },
    { key: 'startDate', label: 'วันเริ่ม', type: 'date', required: true }, { key: 'endDate', label: 'วันจบ', type: 'date' }, { key: 'budget', label: 'งบ (บาท)', type: 'number' }, { key: 'spent', label: 'ใช้ไปแล้ว (บาท)', type: 'number' },
    { key: 'utmCampaign', label: 'รหัสในลิงก์ (utm_campaign)' }, { key: 'target', label: 'กลุ่มเป้าหมาย' }, { key: 'note', label: 'หมายเหตุ', type: 'textarea' },
  ],
  defaults: () => ({ channel: 'facebook', status: 'active', startDate: todayBangkok(), endDate: addDaysBangkok(30) }),
  formValue: r => ({ ...r, status: r.status === 'planned' ? 'active' : r.status }),
  check: r => r.endDate && r.endDate < r.startDate ? 'วันจบต้องไม่ก่อนวันเริ่ม' : '',
  toSave: r => ({ ...r, budget: r.budget || 0, spent: r.spent || 0, type: typeOf(r.channel) }),
  groups: { key: 'state', labels: Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]])) },
  kpis: rows => { const run = rows.filter(r => r.state === 'active'), sum = k => run.reduce((a, r) => a + r[k], 0); return [['กำลังวิ่ง', run.length + ' แคมเปญ', 'primary'], ['ใช้ไปแล้ว', formatCurrency(sum('spent')) + (sum('budget') ? `<span style="display:block;font-size:0.72rem;font-weight:400;color:var(--text-muted)">จากงบ ${formatCurrency(sum('budget'))}</span>` : ''), 'warning'], ['ลีดจริง', uniq(run, 'leadIds') + ' ราย', 'success'], ['จอง', uniq(run, 'bookedIds') + ' ราย', 'success']] },
  card: r => ({
    title: r.name || '-', badge: ST[r.state], lines: [
      `${label[r.channel] || escHtml(r.channel)} · ${formatDate(r.startDate)}${r.endDate ? ' ถึง ' + formatDate(r.endDate) : ''}`,
      `<span style="display:flex;gap:4px;margin:8px 0;background:var(--surface-2);border-radius:var(--radius-sm);padding:8px 2px">${stat('ใช้ไป', r.spent ? formatCurrency(r.spent) : '-')}${stat('ลีด', r.leads)}${stat('จอง', r.booked)}${stat('ส่งมอบ', r.delivered)}</span>`,
      r.spent ? `ลีดละ ${money(r.cpl)} · จองละ ${money(r.perBooking)}${r.roi == null ? '' : ` · คืนทุน ${r.roi}%`}` : r.state === 'draft' ? '' : 'ใส่ยอดที่ใช้ไป เพื่อดูต้นทุนต่อลีด',
      r.reported && r.reported !== r.leads ? `แพลตฟอร์มรายงาน ${r.reported.toLocaleString('en-US')} ลีด` : '',
      r.leads ? (r.exact ? 'นับจากชื่อแคมเปญที่ติดมากับลูกค้า' : 'นับทุกคนจากช่องทางนี้ในช่วงแคมเปญ') : '',
    ],
  }),
  excel: r => ({ ชื่อ: r.name, ช่องทาง: CHANNELS[r.channel]?.[1] || r.channel, สถานะ: ST[r.state][0], เริ่ม: formatDate(r.startDate), จบ: formatDate(r.endDate), งบ: r.budget, ใช้ไป: r.spent, ลีดจริง: r.leads, จอง: r.booked, ส่งมอบ: r.delivered, รายได้: r.income, ต้นทุนต่อลีด: r.cpl ?? '', ต้นทุนต่อการจอง: r.perBooking ?? '' }),
})
