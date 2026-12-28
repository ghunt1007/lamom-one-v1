/**
 * บริษัทลูกค้าองค์กร
 * Route: /b2b/fleet
 */
import { recordBook } from '../../utils/recordBook.js'
import { navigate } from '../../core/router.js'
import { listLive } from '../../core/db.js'
import { companyDeals } from '../../utils/fleetDeal.js'
import { getSalesStaff } from '../../data/masterData.js'
import { formatCurrency } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'

const ST = { prospect: ['ยังไม่เคยซื้อ', 'secondary'], active: ['ลูกค้าประจำ', 'success'], inactive: ['หยุดซื้อ', 'warning'] }
const INDUSTRIES = ['ขนส่งและโลจิสติกส์', 'โรงแรมและท่องเที่ยว', 'ก่อสร้าง', 'ธนาคารและการเงิน', 'หน่วยงานรัฐ', 'การศึกษา', 'สุขภาพ', 'ค้าปลีก']
const n = v => Number(v) || 0
const state = r => r.bought.units && r.status === 'prospect' ? 'active' : r.status

export default container => recordBook(container, {
  title: 'บริษัทลูกค้าองค์กร', sub: 'ข้อมูลบริษัท เงื่อนไขที่ตกลง และยอดที่ซื้อกับเรา', icon: '🏢', addText: 'เพิ่มบริษัท', col: 'fleet_accounts', sort: ['company', 'asc'], empty: 'ยังไม่มีบริษัท',
  fields: [
    { key: 'company', label: 'ชื่อบริษัท', required: true, wide: true }, { key: 'industry', label: 'ธุรกิจ', suggest: INDUSTRIES }, { key: 'status', label: 'สถานะ', type: 'select', options: Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]])), required: true },
    { key: 'contact', label: 'ผู้ติดต่อ' }, { key: 'phone', label: 'เบอร์โทร', type: 'tel' }, { key: 'email', label: 'อีเมล', type: 'email' }, { key: 'salesperson', label: 'เซลส์ผู้ดูแล', suggest: getSalesStaff() },
    { key: 'fleetSize', label: 'รถที่บริษัทมี (คัน)', type: 'number' }, { key: 'evCount', label: 'เป็นรถไฟฟ้า (คัน)', type: 'number' }, { key: 'targetFleet', label: 'คาดว่าจะซื้อ (คัน)', type: 'number' }, { key: 'discount', label: 'ส่วนลดที่ตกลง (%)', type: 'number' }, { key: 'creditTerms', label: 'เครดิต (วัน)', type: 'number' }, { key: 'notes', label: 'หมายเหตุ', type: 'textarea' },
  ],
  defaults: () => ({ status: 'prospect' }), check: r => r.discount > 100 ? 'ส่วนลดเกิน 100%' : '',
  async prepare(rows) { const deals = await listLive('fleet_deals', [], 'delivery', 'asc', 1000).catch(() => []); rows.forEach(r => { r.bought = companyDeals(r.company, deals) }) },
  actions: () => [{ label: '📈 ดูดีล', run: () => navigate('/crm/fleet') }],
  kpis: rows => [['บริษัททั้งหมด', rows.length + ' ราย', 'primary'], ['ซื้อกับเราแล้ว', rows.reduce((a, r) => a + r.bought.units, 0) + ' คัน', 'success'], ['ยอดซื้อรวม', formatCurrency(rows.reduce((a, r) => a + r.bought.revenue, 0)), 'success'], ['กำลังคุย', rows.reduce((a, r) => a + r.bought.open, 0) + ' ดีล', 'warning']],
  card: r => ({ title: r.company || '-', badge: ST[state(r)] || ['-', 'secondary'], lines: [escHtml(r.industry || ''), [r.contact, r.phone].filter(Boolean).map(escHtml).join(' · '), [n(r.fleetSize) && `มีรถ ${r.fleetSize} คัน`, n(r.evCount) && `ไฟฟ้า ${r.evCount}`, n(r.targetFleet) && `คาดว่าจะซื้อ ${r.targetFleet}`].filter(Boolean).join(' · '),
    r.bought.units ? `ซื้อกับเรา <b style="color:var(--success)">${r.bought.units} คัน ${formatCurrency(r.bought.revenue)}</b>` : '', [n(r.discount) && `ส่วนลด ${r.discount}%`, n(r.creditTerms) && `เครดิต ${r.creditTerms} วัน`, r.bought.open && `กำลังคุย ${r.bought.open} ดีล`].filter(Boolean).join(' · ')] }),
})
