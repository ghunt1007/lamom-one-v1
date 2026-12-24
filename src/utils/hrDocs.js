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
