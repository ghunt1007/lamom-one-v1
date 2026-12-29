import { describe, it, expect } from 'vitest'
import { whoDrove, drivesToday, tripKm, tripMins } from './demoTrips.js'
describe('ประวัติออกรถทดลองขับ', () => {
  const trips = [{ plate: 'ทด-001', customer: 'มานะ', staff: 'เอก', outAt: '2026-12-12T03:00:00Z', inAt: '2026-12-12T03:40:00Z', kmOut: 100, kmIn: 112 }, { plate: 'ทด-001', customer: 'วิภา', outAt: '2026-12-12T07:00:00Z', inAt: '2026-12-12T07:30:00Z' }, { plate: 'ทด-002', customer: 'ค้างคืน', outAt: '2026-12-11T10:00:00Z' }]
  const loans = [{ carPlate: '2กข 2222', custName: 'มาลี', loanDate: '2026-12-10', actualReturn: '2026-12-13' }]
  it('ใครขับตามวันเวลา (เวลาไทย)', () => {
    expect(whoDrove({ plate: 'ทด-001', date: '2026-12-12', time: '10:15' }, { trips }).map(r => r.who)).toEqual(['มานะ'])
    expect(whoDrove({ plate: 'ทด-001', date: '2026-12-12', time: '12:00' }, { trips })).toEqual([])
    expect(whoDrove({ date: '2026-12-12' }, { trips, loans }).map(r => r.who)).toEqual(['มาลี', 'ค้างคืน', 'มานะ', 'วิภา'])
    expect(whoDrove({ plate: '2กข2222', date: '2026-12-14' }, { trips, loans })).toEqual([])
  })
  it('ระยะและเวลา', () => { expect(tripKm(trips[0])).toBe(12); expect(tripMins(trips[0])).toBe(40); expect(tripKm(trips[1])).toBe(null) })
  it('นัดวันนี้', () => {
    const d = [{ date: '2026-12-29', model: 'DEEPAL S05', time: '09:00' }, { date: '2026-12-29', model: 'DEEPAL S07', time: '11:00' }, { date: '2026-12-29', status: 'done' }, { date: '2026-12-28' }]
    expect(drivesToday(d, { model: 'S07' }, '2026-12-29').map(x => x.model)).toEqual(['DEEPAL S07', 'DEEPAL S05'])
  })
})
