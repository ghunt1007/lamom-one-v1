/**
 * เคลมประกัน
 * Route: /insurance/claims
 * (v1.0.3294) แก้และลบได้ มีวันนัดหมายครั้งต่อไป เลขเคลมของบริษัทประกัน (เดิมแก้อะไรไม่ได้ และโชว์รหัสภายในแทนเลขเคลม)
 */
import { recordBook } from '../../utils/recordBook.js'
import { openRecord, setTo } from '../../utils/recordForm.js'
import { formatCurrency, formatDate, todayBangkok, daysFromToday } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'

const ST = { reported: ['แจ้งเคลมแล้ว', 'secondary'], surveying: ['สำรวจภัย', 'primary'], approved: ['อนุมัติแล้ว', 'success'], repairing: ['กำลังซ่อม', 'warning'], completed: ['เสร็จแล้ว', 'success'], rejected: ['ไม่อนุมัติ', 'danger'] }
const LABEL = Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]]))
const TYPES = { collision: '🚗 ชนกับรถ', object: '🚧 ชนสิ่งของ', theft: '🔒 สูญหาย', flood: '🌊 น้ำท่วม', glass: '🪟 กระจกแตก', other: '📌 อื่นๆ' }
const INSURERS = ['วิริยะประกันภัย', 'กรุงเทพประกันภัย', 'ทิพยประกันภัย', 'เมืองไทยประกันภัย', 'ธนชาตประกันภัย']
const closed = c => ['completed', 'rejected'].includes(c.status)
const real = v => v && v !== '—' && v !== '-' ? v : ''

const approve = (c, reload) => openRecord({
  icon: '✅', editText: 'บริษัทประกันอนุมัติแล้ว', col: 'insurance_claims', step: true,
  fields: [{ key: 'approved', label: 'วงเงินที่อนุมัติ (บาท)', type: 'number', required: true }],
  formValue: r => ({ approved: r.approved || r.estimate || null }), toSave: row => ({ ...row, status: 'approved' }),
}, c, { reload })

export default function InsuranceClaimsPage(container) {
  const today = todayBangkok()
  return recordBook(container, {
    title: 'เคลมประกัน', sub: 'ติดตามเคลมของลูกค้าจนซ่อมเสร็จ', icon: '🛡️', addText: 'แจ้งเคลม', col: 'insurance_claims', sort: ['reported', 'desc'], empty: 'ยังไม่มีเคลมประกัน',
    fields: [
      { key: 'customer', label: 'ชื่อลูกค้า', required: true }, { key: 'phone', label: 'เบอร์โทร', type: 'tel' }, { key: 'plate', label: 'ทะเบียนรถ' }, { key: 'model', label: 'รุ่นรถ' },
      { key: 'type', label: 'เหตุที่เคลม', type: 'select', options: TYPES, required: true }, { key: 'insurer', label: 'บริษัทประกัน', suggest: INSURERS }, { key: 'claimNo', label: 'เลขที่เคลม' }, { key: 'reported', label: 'วันที่แจ้ง', type: 'date', required: true },
      { key: 'estimate', label: 'ประเมินค่าซ่อม (บาท)', type: 'number' }, { key: 'approved', label: 'วงเงินที่อนุมัติ (บาท)', type: 'number' }, { key: 'nextDate', label: 'ตามเรื่องอีกครั้ง', type: 'date' }, { key: 'status', label: 'สถานะ', type: 'select', options: LABEL, required: true },
      { key: 'note', label: 'รายละเอียด', type: 'textarea' },
    ],
    defaults: () => ({ reported: today, type: 'collision', status: 'reported' }),
    formValue: r => ({ ...r, plate: real(r.plate), model: real(r.model), insurer: real(r.insurer), approved: r.approved || null, estimate: r.estimate || null }),
    toSave: row => ({ ...row, estimate: row.estimate ?? 0, approved: row.approved ?? 0 }),
    groups: { key: 'status', labels: LABEL },
    kpis: rows => { const live = rows.filter(c => !closed(c)), late = live.filter(c => c.nextDate && c.nextDate < today); return [['กำลังดำเนินการ', live.length + ' เรื่อง', live.length ? 'warning' : 'success'], ['เลยวันตามเรื่อง', late.length + ' เรื่อง', late.length ? 'danger' : 'success'], ['วงเงินที่อนุมัติ', formatCurrency(rows.filter(c => c.status !== 'rejected').reduce((s, c) => s + (+c.approved || 0), 0)), 'success'], ['ทั้งหมด', rows.length + ' เรื่อง', 'primary']] },
    card: c => ({ title: c.customer || '-', badge: ST[c.status] || ['-', 'secondary'], lines: [
      [real(c.plate), real(c.model), TYPES[c.type]].filter(Boolean).map(escHtml).join(' · '), [real(c.insurer), c.claimNo && `เลขเคลม ${c.claimNo}`].filter(Boolean).map(escHtml).join(' · '),
      c.approved > 0 ? `อนุมัติ ${formatCurrency(c.approved)}` : c.estimate > 0 ? `ประเมิน ${formatCurrency(c.estimate)}` : '',
      `แจ้ง ${formatDate(c.reported)}${closed(c) || !c.reported ? '' : ` · ผ่านมา ${Math.max(0, -daysFromToday(c.reported))} วัน`}`,
      !closed(c) && c.nextDate && `<span style="color:var(--${c.nextDate < today ? 'danger' : 'text-muted'})">ตามเรื่อง ${formatDate(c.nextDate)}</span>`, c.note && escHtml(c.note)] }),
    actions: (c, reload) => {
      const go = (status, label) => setTo('insurance_claims', c, label, { status }, reload), no = go('rejected', 'ประกันไม่อนุมัติ')
      return { reported: [go('surveying', '🔍 เริ่มสำรวจภัย'), no], surveying: [{ label: '✅ อนุมัติแล้ว', run: () => approve(c, reload) }, no], approved: [go('repairing', '🔧 เริ่มซ่อม')], repairing: [go('completed', '🏁 ซ่อมเสร็จแล้ว')] }[c.status] || []
    },
  })
}
