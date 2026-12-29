/**
 * สัญญาของร้าน
 * Route: /documents/contracts
 * (v1.0.3294) แก้ ต่อ และลบได้ หมดอายุคิดจากวันนี้ วันหมดขึ้นปฏิทินงาน (เดิมลงนามได้เฉพาะสถานะที่ไม่มีปุ่มไหนตั้งให้ได้ และแก้อะไรไม่ได้เลย)
 */
import { recordBook } from '../../utils/recordBook.js'
import { showToast } from '../../core/store.js'
import { isManagerRole } from '../../utils/managerRole.js'
import { openRecord, setTo } from '../../utils/recordForm.js'
import { formatCurrency, formatDate, todayBangkok, daysFromToday } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'
import { contractEnd, contractDecide, RENEW } from '../../utils/contractDates.js'
import { dueText } from '../../utils/officeDates.js'
import { myName } from '../../utils/myName.js'

const TYPES = { sale: '🚗 ซื้อขาย', service: '🔧 บริการ', lease: '📋 เช่า', employment: '👥 จ้างงาน', supplier: '🤝 ผู้ขาย', nda: '🔒 รักษาความลับ' }
const ST = { expired: ['หมดอายุแล้ว', 'danger'], soon: ['ใกล้หมด', 'warning'], active: ['ใช้อยู่', 'success'], draft: ['ยังไม่ลงนาม', 'secondary'], ended: ['จบแล้ว', 'secondary'] }
const SOON = 60

export function contractState(c) {
  if (['cancelled', 'ended'].includes(c.status)) return 'ended'
  if (['draft', 'review'].includes(c.status)) return 'draft'
  if (!c.endDate) return c.status === 'expired' ? 'expired' : 'active'
  const t = todayBangkok()
  return daysFromToday(contractEnd(c, t)) < 0 ? 'expired' : daysFromToday(contractDecide(c, t)) <= SOON ? 'soon' : 'active'
}

const renew = (c, reload) => openRecord({
  icon: '🔄', editText: `ต่อสัญญา ${escHtml(c.title)}`, col: 'contracts', step: true,
  detail: r => `<p style="font-size:0.85rem;color:var(--text-muted);margin:0 0 12px">ฉบับเดิมหมด ${r.endDate ? formatDate(r.endDate) : 'ไม่ระบุวัน'}</p>`,
  fields: [{ key: 'endDate', label: 'วันหมดอายุใหม่', type: 'date', required: true }, { key: 'value', label: 'มูลค่าใหม่ (บาท)', type: 'number' }],
  formValue: r => ({ endDate: '', value: r.value || null }),
  check: (row, r) => row.endDate <= String(r.endDate || '') ? 'วันหมดอายุใหม่ต้องหลังวันเดิม' : '',
  toSave: (row, r) => ({ ...row, value: row.value ?? 0, status: 'active', past: [...(r.past || []), { endDate: r.endDate || '', value: r.value || 0 }] }),
}, c, { reload })

// วันที่ต้องลงมือขึ้นก่อน: แจ้งไม่ต่อได้ถึงวันไหน แล้วค่อยบอกวันหมด
function dates(c) {
  if (!c.endDate) return []
  const t = todayBangkok(), end = contractEnd(c, t), by = contractDecide(c, t), off = ['ended', 'draft'].includes(c.state), auto = Number(c.renewMonths) > 0
  return [!off && c.state !== 'expired' && c.noticeDays > 0 && (by >= t ? `⏰ ถ้าจะไม่ต่อ แจ้งภายใน <b>${formatDate(by)}</b> · ${dueText(by)}` : `⚠️ เลยวันแจ้งไม่ต่อแล้ว (${formatDate(by)})`), `หมด ${formatDate(end)}${off || c.noticeDays > 0 ? '' : ` · ${dueText(end)}`}${auto && !off ? ` · ${RENEW[c.renewMonths] || 'ต่อเอง'}` : ''}`, c.owner && `คนดูแล ${escHtml(c.owner)}`]
}

export default function ContractManagerPage(container) {
  return recordBook(container, {
    tap: () => isManagerRole() ? false : (showToast('แก้สัญญาได้เฉพาะผู้จัดการ', 'info'), true),
    title: 'สัญญาของร้าน', sub: 'วันหมดสัญญาขึ้นปฏิทินงานให้เอง', icon: '📜', addText: 'เพิ่มสัญญา', col: 'contracts', sort: ['startDate', 'desc'], empty: 'ยังไม่มีสัญญา',
    fields: [
      { key: 'title', label: 'ชื่อสัญญา', required: true, wide: true }, { key: 'party', label: 'คู่สัญญา', required: true, suggest: [] }, { key: 'type', label: 'ประเภท', type: 'select', options: TYPES, required: true },
      { key: 'startDate', label: 'วันเริ่ม', type: 'date', required: true }, { key: 'endDate', label: 'วันหมดอายุ (เว้นว่างถ้าไม่มี)', type: 'date' }, { key: 'noticeDays', label: 'ต้องแจ้งไม่ต่อล่วงหน้ากี่วัน', type: 'number' }, { key: 'renewMonths', label: 'พอหมดแล้ว', type: 'select', required: true, options: { 0: 'จบเลย ไม่ต่อเอง', ...RENEW } }, { key: 'owner', label: 'คนดูแลสัญญา', suggest: [] },
      { key: 'value', label: 'มูลค่า (บาท)', type: 'number' }, { key: 'signedDate', label: 'วันลงนาม', type: 'date' },
      { key: 'note', label: 'เงื่อนไขที่ต้องจำ', type: 'textarea' },
    ],
    defaults: () => ({ startDate: todayBangkok(), type: 'service', renewMonths: '0' }), formValue: r => ({ ...r, renewMonths: String(r.renewMonths || 0) }), extra: { tags: [], status: 'draft' },
    check: row => row.endDate && row.endDate < row.startDate ? 'วันหมดอายุต้องหลังวันเริ่ม' : !row.endDate && (row.noticeDays || row.renewMonths > 0) ? 'ใส่วันหมดอายุก่อน จึงจะรู้วันที่ต้องแจ้ง' : '',
    // ใส่วันลงนามแล้ว = เริ่มใช้ · ลบวันลงนามออก = กลับเป็นยังไม่ลงนาม
    toSave: (row, r) => ({ ...row, value: row.value ?? 0, noticeDays: row.noticeDays ?? 0, renewMonths: Number(row.renewMonths) || 0, signedDate: row.signedDate || null, ...(r ? {} : { createdBy: myName() }), ...(['cancelled', 'ended'].includes(r?.status) ? {} : row.signedDate ? { status: 'active' } : r?.signedDate || !r ? { status: 'draft' } : {}) }),
    prepare: rows => rows.forEach(c => { c.state = contractState(c) }),
    groups: { key: 'state', labels: Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]])) },
    kpis: rows => { const n = k => rows.filter(c => c.state === k).length, live = rows.filter(c => ['active', 'soon'].includes(c.state)); return [['ใช้อยู่', live.length + ' ฉบับ', 'success'], ['ใกล้หมดหรือหมดแล้ว', n('soon') + n('expired') + ' ฉบับ', n('soon') + n('expired') ? 'warning' : 'success'], ['ยังไม่ลงนาม', n('draft') + ' ฉบับ', n('draft') ? 'warning' : 'success'], ['มูลค่าที่ใช้อยู่', formatCurrency(live.reduce((s, c) => s + (+c.value || 0), 0)), 'primary']] },
    card: c => ({ title: c.title || '-', badge: ST[c.state], lines: [[c.party, TYPES[c.type]].filter(Boolean).map(escHtml).join(' · '), ...dates(c), c.value > 0 && formatCurrency(c.value)] }),
    actions: (c, reload) => c.state === 'ended' ? [setTo('contracts', c, 'กลับมาใช้', { status: c.signedDate ? 'active' : 'draft' }, reload)]
      : [c.state === 'draft' ? setTo('contracts', c, '✍️ ลงนามแล้ววันนี้', { status: 'active', signedDate: todayBangkok() }, reload) : { label: '🔄 ต่อสัญญา', run: () => renew(c, reload) }, setTo('contracts', c, 'จบสัญญา ไม่ต่อ', { status: 'ended' }, reload)],
  })
}
