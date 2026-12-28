// (v1.0.3293) ขั้นตอนรับพนักงานใหม่ และขั้นไหนถึงกำหนดแล้ว (dueDay = วันที่เท่าไหร่ของการทำงาน วันแรก = 1)
import { ymdBangkok, todayBangkok } from './format.js'
import { addDaysYmd } from './apptConfirmText.js'

export const ONBOARD_STEPS = [
  { id: 'T01', cat: 'docs', task: 'กรอกแบบฟอร์มข้อมูลส่วนตัว', dueDay: 1 }, { id: 'T02', cat: 'docs', task: 'ส่งสำเนาบัตรประชาชน ทะเบียนบ้าน และบัญชีธนาคาร', dueDay: 1 }, { id: 'T12', cat: 'docs', task: 'เซ็นสัญญาจ้างงาน', dueDay: 3 },
  { id: 'T03', cat: 'system', task: 'สร้างอีเมลบริษัท', dueDay: 1 }, { id: 'T04', cat: 'system', task: 'เปิดบัญชีเข้าใช้ LAMOM ONE', dueDay: 2 }, { id: 'T05', cat: 'equip', task: 'รับอุปกรณ์ทำงาน', dueDay: 1 },
  { id: 'T06', cat: 'meeting', task: 'พบหัวหน้างาน', dueDay: 1 }, { id: 'T07', cat: 'meeting', task: 'พาชมที่ทำงานและแนะนำทีม', dueDay: 2 }, { id: 'T08', cat: 'training', task: 'อบรมความรู้เรื่องรถที่ขาย', dueDay: 3 },
  { id: 'T09', cat: 'training', task: 'อบรมขั้นตอนงานของแผนก', dueDay: 5 }, { id: 'T10', cat: 'training', task: 'อบรมการใช้ LAMOM ONE', dueDay: 5 }, { id: 'T11', cat: 'meeting', task: 'คุยกับหัวหน้าเรื่องเป้าหมายงาน', dueDay: 7 },
]
export const stepDue = (start, t) => { const s = ymdBangkok(start); return s && t.dueDay > 0 ? addDaysYmd(s, t.dueDay - 1) : '' }
export function onboardState(r, today = todayBangkok()) {
  const ts = r.tasks || [], left = ts.filter(t => !t.done).map(t => ({ ...t, due: stepDue(r.startDate, t) })).sort((a, b) => a.due.localeCompare(b.due)), done = ts.length - left.length, late = left.filter(t => t.due && t.due < today).length
  return { done, total: ts.length, pct: ts.length ? Math.round(done / ts.length * 100) : 0, next: left[0] || null, late, key: ts.length && !left.length ? 'done' : late ? 'late' : ymdBangkok(r.startDate) > today ? 'soon' : 'doing' }
}
