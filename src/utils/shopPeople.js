// (v1.0.3322) คนในร้านที่มีบัญชีเข้าแอป สำหรับประกาศ/บันทึกข้อความ
// ทะเบียนผู้ใช้อ่านได้เฉพาะผู้จัดการขึ้นไป — เดิม HR กดประกาศแล้วรายชื่อว่าง ขึ้นว่า "แจ้งเตือนถึง 0 คน" และไม่มีใครได้รับ
// อ่านไม่ได้ → ใช้ทะเบียนพนักงานที่ผูกบัญชีไว้แทน
import { listDocs } from '../core/db.js'

/** พนักงานที่ผูกบัญชี → รูปเดียวกับทะเบียนผู้ใช้ */
export const staffAsUsers = (staff = []) => staff
  .filter(s => s?.uid && !s.deleted && s.status !== 'inactive')
  .map(s => ({
    uid: s.uid, id: s.uid, role: s.role || '', active: true, displayName: [s.firstName, s.lastName].filter(Boolean).join(' '),
    companyMemberships: (s.companyIds?.length ? s.companyIds : [s.companyId || null]).map(companyId => ({ companyId, department: s.dept || '' })),
  }))

export async function loadPeople() {
  try { return (await listDocs('users', [], 'createdAt', 'desc', 500)).filter(u => !u.deleted) } catch { /* ไม่มีสิทธิ์ → ทะเบียนพนักงาน */ }
  try { return staffAsUsers(await listDocs('staff', [], 'createdAt', 'desc', 500)) } catch { return [] }
}
