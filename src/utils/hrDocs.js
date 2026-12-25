// (v1.0.3022) หนังสือรับรองการทำงาน / การทำงานและเงินเดือน — พนักงานขอไปยื่นธนาคาร กู้ซื้อบ้าน/รถ ทำวีซ่า
// ฟังก์ชันล้วน (ประกอบ HTML) · หน้า Staff เป็นคนพิมพ์ด้วย printDocument
import { tenureDays, tenureLabel } from './severance.js'

const escH = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const thDate = d => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || ''))
  if (!m) return '-'
  const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
  return `${+m[3]} ${MONTHS[+m[2] - 1]} ${+m[1] + 543}`
}
const money = n => (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// staff: { firstName, lastName, position, dept, startDate, endDate, status, nationalId } · salary: ตัวเลข (ใส่เฉพาะแบบมีเงินเดือน)
export function employmentCertBody({ org = {}, staff = {}, withSalary = false, salary = 0, bahtText = null, purpose = '', today = '' } = {}) {
  const name = `${staff.firstName || ''} ${staff.lastName || ''}`.trim() || staff.name || '-'
  const left = staff.status === 'inactive' && staff.endDate
  const until = left ? String(staff.endDate).slice(0, 10) : String(today).slice(0, 10)
  const tenure = staff.startDate ? tenureLabel(tenureDays(staff.startDate, until)) : ''
  const nid = String(staff.nationalId || '').replace(/\D/g, '')
  const nidText = nid.length === 13 ? `${nid[0]}-${nid.slice(1, 5)}-${nid.slice(5, 10)}-${nid.slice(10, 12)}-${nid[12]}` : ''
  const parts = [
    `${escH(org.name || 'บริษัท')} ขอรับรองว่า <b>${escH(name)}</b>${nidText ? ` เลขประจำตัวประชาชน ${nidText}` : ''}`,
    left
      ? `เคยเป็นพนักงานของบริษัท ตั้งแต่วันที่ ${thDate(staff.startDate)} ถึงวันที่ ${thDate(staff.endDate)}`
      : `เป็นพนักงานของบริษัท ตั้งแต่วันที่ ${thDate(staff.startDate)} จนถึงปัจจุบัน`,
    tenure && tenure !== '-' ? `(อายุงาน ${tenure})` : '',
    `ตำแหน่ง ${escH(staff.position || '-')}${staff.dept ? ` ฝ่าย/แผนก ${escH(staff.dept)}` : ''}`,
    withSalary && Number(salary) > 0 ? `ได้รับเงินเดือนเดือนละ ${money(salary)} บาท${bahtText ? ` (${escH(bahtText(Number(salary)))})` : ''}` : '',
  ].filter(Boolean)
  return `<p style="text-indent:2.5em;line-height:2;font-size:15px;margin:18px 0">${parts.join(' ')}</p>
    <p style="text-indent:2.5em;line-height:2;font-size:15px">หนังสือฉบับนี้ออกให้${purpose ? `เพื่อ${escH(purpose)}` : 'ตามคำร้องขอของพนักงาน'} ให้ไว้ ณ วันที่ ${thDate(today)}</p>`
}

export function employmentCertTitle(withSalary) { return withSalary ? 'หนังสือรับรองการทำงานและเงินเดือน' : 'หนังสือรับรองการทำงาน' }

// (v1.0.3075) ประกาศวันหยุดตามประเพณีประจำปี (ม.29 นายจ้างต้องประกาศให้ลูกจ้างทราบล่วงหน้า ≥ 13 วัน/ปี รวมวันแรงงาน)
// holidays: [{ date, name, type, departments }] เฉพาะปีที่ประกาศ · ไม่นับ type 'special' (กิจกรรม)
const WD = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์']
export function holidayNoticeRows(holidays = [], year) {
  const y = String(year), seen = new Set()
  return (holidays || [])
    .filter(h => h && !h.deleted && h.type !== 'special' && String(h.date || '').startsWith(y + '-'))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .filter(h => { const k = String(h.date).slice(0, 10) + '|' + h.name; if (seen.has(k)) return false; seen.add(k); return true })
    .map(h => {
      const d = String(h.date).slice(0, 10)
      const ds = Array.isArray(h.departments) ? h.departments.filter(Boolean) : []
      return { date: d, weekday: WD[new Date(d + 'T00:00:00Z').getUTCDay()], name: String(h.name || '-'), depts: ds.length ? ds.join(', ') : 'ทุกฝ่าย' }
    })
}
export function holidayNoticeBody({ org = {}, holidays = [], year, today = '' } = {}) {
  const rows = holidayNoticeRows(holidays, year)
  const anyDept = rows.some(r => r.depts !== 'ทุกฝ่าย')
  const tbl = rows.map((r, i) => `<tr><td style="text-align:center">${i + 1}</td><td>${r.weekday} ${thDate(r.date)}</td><td>${escH(r.name)}</td>${anyDept ? `<td>${escH(r.depts)}</td>` : ''}</tr>`).join('')
  return `<p style="text-indent:2.5em;line-height:1.9;font-size:15px;margin:16px 0">${escH(org.name || 'บริษัท')} ขอประกาศวันหยุดตามประเพณีประจำปี พ.ศ. ${+year + 543} รวม ${rows.length} วัน ดังนี้</p>
    <table class="doc-table" style="width:100%;border-collapse:collapse;font-size:14px" border="1" cellpadding="6">
      <thead><tr><th style="width:44px">ลำดับ</th><th>วันที่</th><th>วันหยุด</th>${anyDept ? '<th>ฝ่ายที่หยุด</th>' : ''}</tr></thead>
      <tbody>${tbl || `<tr><td colspan="${anyDept ? 4 : 3}" style="text-align:center">-</td></tr>`}</tbody>
    </table>
    <p style="text-indent:2.5em;line-height:1.9;font-size:15px;margin-top:14px">หากวันหยุดตามประเพณีตรงกับวันหยุดประจำสัปดาห์ของพนักงาน ให้หยุดชดเชยในวันทำงานถัดไป จึงประกาศมาให้ทราบโดยทั่วกัน</p>
    <p style="text-indent:2.5em;font-size:15px">ประกาศ ณ วันที่ ${thDate(today)}</p>`
}

// (v1.0.3093) หนังสือเตือน — พิมพ์จากหน้าบันทึกตักเตือน ให้พนักงานลงนามรับทราบ (ม.119(4): มีผลไม่เกิน 1 ปีนับแต่วันที่ทำผิด)
// r: { caseNo, staff, dept, level, levelLabel, reason, date, until }
export function warningLetterBody({ org = {}, r = {} } = {}) {
  const p = 'text-indent:2.5em;line-height:1.9;font-size:15px;margin:12px 0'
  return `<p style="${p}">เรียน ${escH(r.staff || '-')}${r.dept ? ` (${escH(r.dept)})` : ''}</p>
    <p style="${p}">ตามที่ท่านได้กระทำการดังต่อไปนี้ คือ ${escH(r.reason || '-')} ซึ่งเป็นการฝ่าฝืนข้อบังคับเกี่ยวกับการทำงาน ระเบียบ หรือคำสั่งอันชอบด้วยกฎหมายของ${escH(org.name || 'บริษัท')}</p>
    <p style="${p}">${escH(org.name || 'บริษัท')} จึงออกหนังสือฉบับนี้เป็น <b>${escH(r.levelLabel || 'หนังสือเตือน')}</b> เพื่อตักเตือนให้ท่านปรับปรุงตนเอง และห้ามมิให้กระทำผิดในเรื่องเดียวกันนี้ซ้ำอีก${r.until ? ` หนังสือเตือนฉบับนี้มีผลถึงวันที่ ${thDate(r.until)}` : ''} หากท่านกระทำผิดซ้ำในเรื่องเดียวกันภายในระยะเวลาดังกล่าว บริษัทอาจพิจารณาลงโทษตามข้อบังคับ ซึ่งรวมถึงการเลิกจ้างโดยไม่จ่ายค่าชดเชยตามพระราชบัญญัติคุ้มครองแรงงาน มาตรา 119 (4)</p>
    <p style="${p}">ออกให้ ณ วันที่ ${thDate(r.date)}${r.caseNo ? ` · เลขที่ ${escH(r.caseNo)}` : ''}</p>`
}
