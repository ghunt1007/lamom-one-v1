/**
 * รถลูกค้าองค์กร — รถแต่ละคันอยู่กับใคร ที่ไหน และข้อมูลล่าสุดที่คนขับแจ้ง
 * Route: /b2b/fleet-gps
 * (v1.0.3305) เดิมเป็น "แผนที่ GPS" ที่วาดหมุดจากลำดับในรายการ ไม่ใช่ตำแหน่งจริง และตั้งเตือนที่ไม่เคยเตือน · ร้านไม่มีอุปกรณ์ GPS จึงเก็บเฉพาะที่แจ้งมา
 */
import { recordBook } from '../../utils/recordBook.js'
import { listLive } from '../../core/db.js'
import { escHtml } from '../../utils/escape.js'
import { todayBangkok, nowBangkokTime, formatDate } from '../../utils/format.js'

const ST = { moving: ['กำลังใช้งาน', 'success'], parked: ['จอดอยู่', 'secondary'], idle: ['รอคนขับ', 'warning'], charging: ['กำลังชาร์จ', 'primary'], service: ['เข้าศูนย์', 'danger'] }
const real = v => { const t = String(v || '').trim(); return ['-', 'ยังไม่ระบุ'].includes(t) ? '' : t }
let companies = []

export default async container => {
  companies = (await listLive('fleet_accounts', [], 'company', 'asc', 500).catch(() => [])).map(c => c.company).filter(Boolean)
  return recordBook(container, {
    title: 'รถลูกค้าองค์กร', sub: 'จดตำแหน่งและสถานะล่าสุดที่คนขับแจ้งมา (ร้านยังไม่มีอุปกรณ์ GPS)', icon: '🚐', addText: 'เพิ่มรถ', col: 'fleet_vehicles', sort: ['plate', 'asc'], empty: 'ยังไม่มีรถลูกค้าองค์กร',
    fields: [{ key: 'plate', label: 'ทะเบียน', required: true }, { key: 'model', label: 'รุ่นรถ', required: true }, { key: 'company', label: 'บริษัท', suggest: companies }, { key: 'driver', label: 'คนขับ' }, { key: 'phone', label: 'เบอร์คนขับ', type: 'tel' },
      { key: 'status', label: 'สถานะ', type: 'select', required: true, options: Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]])) }, { key: 'location', label: 'อยู่ที่ไหน', wide: true }, { key: 'soc', label: 'แบตเตอรี่ (%)', type: 'number' }, { key: 'odometer', label: 'เลขไมล์ (กม.)', type: 'number' }, { key: 'trip', label: 'ใช้ทำอะไร', wide: true }],
    defaults: () => ({ status: 'parked' }), formValue: r => ({ ...r, location: real(r.location), trip: real(r.trip) }),
    check: r => r.soc > 100 ? 'แบตเตอรี่เกิน 100%' : '', toSave: r => ({ ...r, lastUpdate: `${todayBangkok()} ${nowBangkokTime()}` }), nameOf: r => r.plate,
    actions: r => real(r.location) ? [{ label: '🗺 เปิดใน Google Maps', run: () => window.open('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(real(r.location)), '_blank', 'noopener') }] : [],
    groups: { key: 'status', labels: Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]])) },
    kpis: rows => [['รถทั้งหมด', rows.length + ' คัน', 'primary'], ...['moving', 'service'].map(k => [ST[k][0], rows.filter(r => r.status === k).length + ' คัน', ST[k][1]]), ['บริษัท', new Set(rows.map(r => r.company).filter(Boolean)).size + ' ราย', 'primary']],
    card: r => { const at = String(r.lastUpdate || ''); return { title: [r.plate, r.model].filter(Boolean).join(' · '), badge: ST[r.status] || ['-', 'secondary'], lines: [[r.company, r.driver].filter(Boolean).map(escHtml).join(' · '), real(r.location) && `📍 ${escHtml(real(r.location))}`, [r.soc > 0 && `🔋 ${r.soc}%`, r.odometer > 0 && `${Number(r.odometer).toLocaleString('en-US')} กม.`, real(r.trip) && escHtml(real(r.trip))].filter(Boolean).join(' · '), /^\d{4}-/.test(at) && `อัปเดต ${formatDate(at.slice(0, 10))} ${escHtml(at.slice(11, 16))}`] } },
  })
}
