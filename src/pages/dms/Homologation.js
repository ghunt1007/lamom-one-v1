/**
 * ใบรับรองมาตรฐานรถ
 * Route: /dms/homologation
 */
import { recordBook } from '../../utils/recordBook.js'
import { daysToExpiry } from '../../utils/insuranceRenewal.js'
import { formatDate, todayBangkok } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'

export default container => {
  const today = todayBangkok(), left = r => daysToExpiry(r.expDate, today)
  const st = r => { const d = left(r); return d == null ? ['ไม่ระบุวันหมด', 'secondary'] : d < 0 ? ['หมดอายุ', 'danger'] : d < 90 ? [`อีก ${d} วัน`, 'warning'] : ['ใช้ได้', 'success'] }
  return recordBook(container, {
    title: 'ใบรับรองมาตรฐานรถ', sub: 'รู้ก่อนใบรับรองหมดอายุ', icon: '📋', addText: 'เพิ่มใบรับรอง', col: 'homologations', sort: ['expDate', 'asc'], empty: 'ยังไม่มีใบรับรอง',
    fields: [
      { key: 'model', label: 'รุ่นรถ', required: true }, { key: 'certNo', label: 'เลขที่ใบรับรอง', required: true },
      { key: 'category', label: 'เรื่อง', suggest: ['แบตเตอรี่', 'การชน', 'ไฟส่องสว่าง', 'พวงมาลัย', 'เบรก', 'คลื่นรบกวน', 'ระบบช่วยขับ'] }, { key: 'standard', label: 'มาตรฐาน', suggest: [] },
      { key: 'agency', label: 'หน่วยงานที่ออก', suggest: ['สมอ.', 'กรมการขนส่งทางบก'] }, { key: 'vin_prefix', label: 'เลขตัวถังขึ้นต้น' },
      { key: 'issueDate', label: 'วันที่ออก', type: 'date' }, { key: 'expDate', label: 'วันหมดอายุ', type: 'date', required: true }, { key: 'note', label: 'หมายเหตุ', wide: true },
    ],
    check: r => r.issueDate && r.expDate < r.issueDate ? 'วันหมดอายุต้องหลังวันที่ออก' : '', extra: { status: 'valid' }, groups: { key: 'model' },
    kpis: rows => [['ทั้งหมด', rows.length + ' ใบ', 'primary'], ['หมดใน 90 วัน', rows.filter(r => { const d = left(r); return d != null && d >= 0 && d < 90 }).length + ' ใบ', 'warning'], ['หมดอายุแล้ว', rows.filter(r => left(r) < 0 && left(r) != null).length + ' ใบ', 'danger']],
    card: r => ({ title: r.model || '-', badge: st(r), lines: [[r.certNo, r.standard, r.category].filter(v => v && v !== '-').map(escHtml).join(' · '), [r.agency !== '-' && r.agency, r.expDate && `หมดอายุ ${formatDate(r.expDate)}`].filter(Boolean).map(escHtml).join(' · ')] }),
  })
}
