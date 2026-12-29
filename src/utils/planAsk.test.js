import { it, expect } from 'vitest'
import { planAsk, kmOf, svcPlanText, plansText, nextServiceText, branchText, consentText, revisitText, tasksOfText, reportOkText } from './planAsk.js'
import { parseOpsSpec } from './opsQuestions.js'
const rows = [{ brand: 'DEEPAL', model: 'S07', intervalKm: 10000, items: [{ name: 'กรองแอร์', partPrice: 200, laborPrice: 50 }, 'ตรวจเบรก'] }, { brand: 'DEEPAL', model: 'S07', intervalKm: 20000, items: ['ตรวจเบรก'] }, { brand: 'DEEPAL', model: 'E07', intervalKm: 10000, items: ['ตรวจลมยาง'] }]
it('จับคำถาม', () => {
  for (const [q, k] of [['S07 เช็กระยะ 20000 ทำอะไรบ้าง', 'svcplan'], ['เช็กระยะ 10000 ราคาเท่าไหร่ S07', 'svcplan'], ['แผนงานของฉันสัปดาห์นี้', 'plans'], ['พนักงานลาออกแล้วยังเข้าระบบได้ไหม', 'leftlogin'], ['ลูกค้าที่ยังไม่ให้ความยินยอม pdpa', 'noconsent'], ['สวัสดิการพนักงานมีอะไรบ้าง', 'welfare'], ['ครั้งหน้าคุณมาลีเข้าศูนย์เมื่อไหร่', 'svcnext'], ['มาลีเข้าศูนย์ครั้งหน้าเมื่อไหร่', 'svcnext'], ['สาขาไหนขายดีสุด', 'branch'], ['รถคันไหนยังไม่มีรูป', 'nophoto'], ['ใครยังไม่ได้อบรม', 'untrained'], ['งานที่มอบหมายให้สมชาย', 'tasksof'], ['ลูกค้าคนไหนมาเดินดูรถสองครั้งแล้ว', 'revisit']]) expect(planAsk(q)?.kind, q).toBe(k)
  for (const q of ['ใครต้องเช็กระยะเดือนนี้', 'ตั้งตารางเช็กระยะยังไง', 'นัดเข้าศูนย์วันนี้', 'ลูกค้าเข้าศูนย์กี่คัน', 'ผ่อน S07 เท่าไหร่']) expect(planAsk(q), q).toBe(null)
  expect(planAsk('ครั้งหน้าคุณมาลีเข้าศูนย์เมื่อไหร่').who).toBe('มาลี')
  expect(['2 หมื่น', '20,000 กม.', '5 พันกิโล', 'S07'].map(kmOf)).toEqual([20000, 20000, 5000, 0])
})
it('ตอบเช็กระยะจากตาราง ไม่เดา', () => {
  const t = svcPlanText(rows, { km: 10000, raw: 's07 เช็กระยะ 10000' })
  expect(t).toContain('กรองแอร์ ฿250'); expect(t).toContain('อีก 1 รายการยังไม่ได้ใส่ราคา')
  expect(svcPlanText(rows, { km: 30000, raw: 'S07' })).toContain('ไม่มีระยะ 30,000')
  expect(svcPlanText(rows, { km: 10000, raw: 'เช็กระยะ' })).toContain('ถามของรุ่นไหน')
  expect(svcPlanText([], { km: 0, raw: '' })).toContain('ยังไม่ได้ตั้ง')
})
it('แผนงาน เข้าศูนย์ครั้งหน้า แยกบริษัท ความยินยอม', () => {
  const p = [{ title: 'ก', dueDate: '2026-12-28' }, { title: 'ข', dueDate: '2027-01-03' }, { title: 'ค', dueDate: '2027-01-04' }, { title: 'ง', status: 'done', dueDate: '2026-12-28' }]
  expect(plansText(p, { today: '2026-12-29', week: true })).toMatch(/2 เรื่อง[\s\S]*เลยกำหนด/)
  expect(nextServiceText([{ customer: 'มาลี ใจงาม', dueDate: '2027-02-01' }], 'มาลี', '2026-12-29')).toContain('01/02/2570')
  expect(branchText([{ companyId: 'a' }, { companyId: 'a' }, {}], [{ id: 'a', name: 'เอ' }, { id: 'b', name: 'บี' }], 'เดือนนี้')).toContain('1. เอ 2 คัน')
  expect(consentText([{ state: 'no', name: 'ก' }, { state: '' }, { state: 'yes' }])).toContain('ไม่รับ 1 · ยังไม่ได้ถาม 1')
})
it('รถค้างในศูนย์', () => { expect(parseOpsSpec('รถค้างในศูนย์นานเกิน 3 วัน')).toMatchObject({ kind: 'service', slow: true }) })
it('มาซ้ำและงานที่มอบหมาย', () => {
  const v = (d, p = '0811111111') => ({ name: 'ก', phone: p, at: d })
  expect(revisitText([v('2026-12-01'), v('2026-12-05'), v('2026-12-05', '0822222222')], new Set())).toContain('1 คน')
  expect(revisitText([v('2026-12-01'), v('2026-12-05')], new Set(['811111111']))).toContain('ยังไม่มี')
  expect(tasksOfText([{ title: 'x', assignedTo: 'สมชาย ใจดี', dueDate: '2026-12-01' }, { title: 'y', assignedTo: 'สมชาย ใจดี', status: 'done' }], 'สมชาย', '2026-12-29')).toMatch(/ค้าง 1 งาน[\s\S]*เลยกำหนด/)
})
it('คำถามที่เคยตอบผิดเรื่อง', () => {
  expect(parseOpsSpec('ยอดจองเทียบเดือนที่แล้ว')).toMatchObject({ kind: 'monthvs' }); expect(parseOpsSpec('มีงานค้างของฉันไหม')?.kind).not.toBe('owed')
  for (const q of ['รุ่นไหนผ่อนถูกสุด', 'ดอกเบี้ยที่ไหนถูกสุด', 'ประกันเจ้าไหนถูกสุด']) expect(planAsk(q)).toBeNull()
  expect(planAsk('รายงานไลน์ส่งไหมเมื่อเช้า').kind).toBe('reportok')
  expect(reportOkText({ morningAt: '2026-12-29T02:00:05.000Z', morningOk: true })).toContain('29/12/2569 09:00 ✅')
})
