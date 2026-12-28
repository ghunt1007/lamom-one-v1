import { describe, it, expect } from 'vitest'
import { serviceHistory } from './serviceHistoryRows.js'
import { allCalls } from './callRows.js'

describe('3263 รวมข้อมูลที่เคยแยกหน้า', () => {
  it('ประวัติซ่อมมีงานจาก Job Card พร้อมค่าแรง+อะไหล่จริง', () => {
    const l = serviceHistory([{ id: 'old', totalCost: 100, status: 'done' }, { id: 'x', deleted: true }], [{ id: 'j', jobNo: 'JOB-1', custName: 'มาลี', status: 'inprogress', labor: 500, parts: [{ price: 200, qty: 2 }, { price: 50 }], desc: 'เช็คระยะ\nเปลี่ยนยาง', createdAt: '2026-12-27T20:00:00Z' }, { id: 'd', deleted: true }])
    expect(l.map(x => x.id)).toEqual(['old', 'j'])
    expect(l[1]).toMatchObject({ _job: true, no: 'JOB-1', status: 'in_progress', totalCost: 950, date: '2026-12-28', services: ['เช็คระยะ', 'เปลี่ยนยาง'] })
  })
  it('บันทึกสายรวมผลโทรจากหน้าลูกค้า ไม่นับซ้ำ', () => {
    const l = allCalls([{ id: 'a', type: 'inbound', time: '2026-12-28T03:00:00.000Z', commLogId: 'k1' }], [
      { id: 'k1', type: 'call', customerId: 'c', createdAt: '2026-12-28T03:00:00Z' }, { id: 'k2', type: 'call', customerId: 'c', note: 'สนใจ', createdAt: '2026-12-28T04:00:00Z', createdBy: 'บี' },
      { id: 'k3', type: 'line', customerId: 'c' }, { id: 'k4', type: 'call', customerId: 'ไม่เห็น' }], [{ id: 'c', firstName: 'มาลี', phone: '081' }])
    expect(l.map(x => x.id)).toEqual(['k2', 'a'])
    expect(l[0]).toMatchObject({ caller: 'มาลี', type: 'outbound', staff: 'บี' })
  })
})

describe('จัดคิวนัดเข้าศูนย์', () => {
  it('ใช้นัดจริง ไม่เอาช่องที่ผ่านไปแล้วหรือมีคนจองแทนแล้ว', async () => {
    const { rescheduleRows, matchWaitlist, toRealAppt } = await import('./rescheduleRows.js')
    const rows = rescheduleRows([{ id: 'w', status: 'waitlist', date: '2026-12-01', service: 'เช็คระยะ' }], [
      { id: 'past', status: 'cancelled', date: '2026-12-20', time: '09:00', type: 'เช็คระยะ' }, { id: 'c1', status: 'cancelled', date: '2026-12-30', time: '09:00', type: 'เช็คระยะ', bay: 1 },
      { id: 'b', status: 'scheduled', date: '2026-12-30', time: '09:00', bay: 1 }, { id: 'c2', status: 'cancelled', date: '2026-12-31', time: '10:00', type: 'ซ่อม' }], '2026-12-28')
    expect(rows.map(r => r.id)).not.toContain('past')
    expect(matchWaitlist(rows).map(m => m.slot.id)).toEqual(['c2'])
    expect(toRealAppt({ customer: 'ก', slot: '10:00' })).toEqual({ custName: 'ก', time: '10:00' })
  })
})
