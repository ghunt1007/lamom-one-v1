import { describe, it, expect } from 'vitest'
import { officeItems, dueState, dueText } from './officeDates.js'
import { buildWorkItems, summarize } from './workCalendar.js'
import { claimOf, claimPatch } from './surveyClaim.js'
import { consignMoney } from './consign.js'
import { addDaysBangkok, todayBangkok } from './format.js'

describe('งานออฟฟิศที่มีกำหนด', () => {
  const T = '2026-12-29'
  const src = {
    gov_docs: [{ id: 'g1', type: 'ภาษีป้าย', customer: 'มานี', dueDate: '2026-12-20', status: 'รอดำเนินการ', officer: '-' }, { id: 'g2', dueDate: '2026-12-20', status: 'เสร็จสิ้น' }],
    maintenance_equipment: [{ id: 'm1', name: 'ลิฟต์ A', nextService: '2026-12-30', technician: 'วิชัย' }],
    surveyor_appointments: [{ id: 's1', customer: 'สมชาย', date: T, time: '10:00', status: 'confirmed' }, { id: 's2', date: T, status: 'cancelled' }],
    quality_audits: [{ id: 'q1', name: 'ไม่มีวัน', status: 'scheduled' }],
  }
  it('เอาเฉพาะงานที่ยังไม่เสร็จและมีวัน', () => {
    expect(officeItems(src).map(i => [i.title, i.owner, i.time])).toEqual([['ภาษีป้าย มานี', '', ''], ['บำรุงรักษา ลิฟต์ A', 'วิชัย', ''], ['ช่างประกันตรวจรถ สมชาย', '', '10:00']])
  })
  it('ขึ้นปฏิทินงาน เลยกำหนดนับด้วย และกดเสร็จจากปฏิทินไม่ได้', () => {
    const items = buildWorkItems({ office: src }, T)
    expect(summarize(items, T)).toEqual({ today: 1, week: 2, overdue: 1 })
    expect(items.every(i => i.kind === 'office' && !i.canCheck && i.nav)).toBe(true)
    expect(items[0].ref).toBe('gov_docs:g1')
  })
  it('สถานะคิดจากวันนี้เสมอ', () => {
    expect([dueState(addDaysBangkok(-1)), dueState(todayBangkok()), dueState(addDaysBangkok(7)), dueState(addDaysBangkok(8)), dueState('')]).toEqual(['overdue', 'soon', 'soon', 'ok', 'none'])
    expect([dueText(addDaysBangkok(-2)), dueText(todayBangkok()), dueText(addDaysBangkok(3))]).toEqual(['เลยมา 2 วัน', 'วันนี้', 'อีก 3 วัน'])
  })
})
describe('นัดช่างประกันกับเคลม', () => {
  const claims = [{ id: 'c1', plate: '1กข 234', status: 'reported' }, { id: 'c2', plate: 'ขค99', status: 'surveying' }, { id: 'c3', plate: 'ขค-99', status: 'reported' }, { id: 'c4', plate: '—', status: 'reported' }]
  it('จับคู่ด้วยทะเบียน ไม่เดาเมื่อมีหลายเคลมหรือไม่มีทะเบียน', () => {
    expect(claimOf({ plate: '1กข234' }, claims).id).toBe('c1')
    expect(claimOf({ plate: 'ขค 99' }, claims)).toBeNull()
    expect(claimOf({ plate: '' }, claims)).toBeNull()
  })
  it('ผลตรวจมีวงเงิน = อนุมัติ ไม่มีวงเงิน = แค่สำรวจแล้ว', () => {
    expect(claimPatch(claims[0], { status: 'done', estimateApproved: 25000 })).toEqual({ status: 'approved', approved: 25000 })
    expect(claimPatch(claims[0], { status: 'done' })).toEqual({ status: 'surveying' })
    expect(claimPatch(claims[1], { status: 'confirmed' })).toBeNull()
  })
})
it('รถฝากขาย: ค่าคอมกับเงินที่ต้องจ่ายเจ้าของรวมกันเท่าราคาขาย', () => {
  expect(consignMoney({ soldAt: 515000, commPct: 3 })).toEqual({ price: 515000, comm: 15450, toOwner: 499550 })
  expect(consignMoney({})).toEqual({ price: 0, comm: 0, toOwner: 0 })
})
