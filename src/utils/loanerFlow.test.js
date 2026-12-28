import { describe, it, expect } from 'vitest'
import { openLoanOf, openLoanOfJob, jobsInShop, loanError, returnError, returnNotes, samePlate } from './loanerFlow.js'
import { findClaimCar, coverText } from './claimCar.js'

const L = { id: 'l1', carId: 'c1', status: 'active', jobCard: 'JOB-1', loanDate: '2026-12-20', kmOut: 12000, fuelOut: 80, deposit: 3000 }
describe('รถสำรอง (v1.0.3276)', () => {
  it('หารายการยืมที่ยังไม่คืนของรถ/ใบงาน', () => {
    const l = [{ ...L, id: 'old', status: 'returned' }, { ...L, id: 'del', deleted: true }, L]
    expect(openLoanOf(l, 'c1').id).toBe('l1'); expect(openLoanOf(l, 'c2')).toBeNull()
    expect(openLoanOfJob(l, 'JOB-1').id).toBe('l1'); expect(openLoanOfJob([{ ...L, jobCard: '' }], '')).toBeNull()
  })
  it('เลือกได้เฉพาะใบงานที่รถยังอยู่ศูนย์', () => {
    expect(jobsInShop([{ jobNo: 'A', status: 'inprogress' }, { jobNo: 'B', status: 'delivered' }, { jobNo: 'C', status: 'done' }, { status: 'waiting' }, { jobNo: 'D', deleted: true }]).map(j => j.jobNo)).toEqual(['A', 'C'])
  })
  it('เตือนก่อนบันทึก', () => {
    const f = { custName: 'ก', carId: 'c', loanDate: '2026-12-28', returnDate: '2026-12-30' }
    expect(loanError(f)).toBe(''); expect(loanError({ ...f, returnDate: '' })).toContain('กำหนดคืน'); expect(loanError({ ...f, returnDate: '2026-12-01' })).toContain('ไม่ก่อน')
    expect(returnError(L, { actualReturn: '2026-12-21', kmIn: 12100 })).toBe('')
    expect(returnError(L, { actualReturn: '2026-12-21', kmIn: 1210 })).toContain('12,000'); expect(returnError(L, { actualReturn: '2026-12-01', kmIn: 13000 })).toContain('ไม่ก่อน')
    expect(returnError({ ...L, kmOut: null }, { actualReturn: '2026-12-21', kmIn: 5 })).toBe('')
  })
  it('สรุปตอนคืน และทะเบียนซ้ำ', () => {
    expect(returnNotes(L, { kmIn: 12150, fuelIn: 50 })).toEqual(['🛣 วิ่งไป 150 กม.', '⛽ คืนมาน้อยกว่าตอนออก 30%', '💵 คืนมัดจำลูกค้า ฿3,000'])
    expect(returnNotes({}, { kmIn: '', fuelIn: '' })).toEqual([])
    expect(samePlate('1กข-1234', '1 กข 1234')).toBe(true); expect(samePlate('', '')).toBe(false)
  })
})

describe('เปิดเคลมจากทะเบียน (v1.0.3276)', () => {
  const W = [{ vehiclePlate: '1กข 1234', vin: 'LS5A1234567890001', brand: 'DEEPAL', model: 'S05', customerName: 'มาลี', endDate: '2029-01-10', km: 100000 }, { vehiclePlate: '2ขค 5', vin: 'LS5A1234567890002', brand: 'X', model: 'Y', endDate: '' }]
  it('หาด้วยทะเบียนหรือเลขตัวถังท้าย', () => {
    expect(findClaimCar(W, { plate: '1กข-1234' }).model).toBe('S05'); expect(findClaimCar(W, { vin: '890002' }).model).toBe('Y')
    expect(findClaimCar(W, { vin: '002' })).toBeNull(); expect(findClaimCar(W, { plate: '9ฮฮ 9' })).toBeNull()
    expect(findClaimCar([...W, { ...W[0], vin: 'อื่น' }], { plate: '1กข1234' })).toBeNull()
    expect(findClaimCar([W[0], { ...W[0], endDate: '2031-01-10' }], { plate: '1กข1234' }).endDate).toBe('2031-01-10')
  })
  it('บอกสถานะประกันตามที่ร้านตั้ง', () => {
    expect(coverText(W[0], '2026-12-28')).toEqual({ tone: 'success', text: 'มาลี · DEEPAL S05 · อยู่ในประกันถึง 10/01/2572 หรือ 100,000 กม.' })
    expect(coverText(W[0], '2030-01-01').tone).toBe('danger'); expect(coverText(W[1], '2026-12-28').text).toContain('ยังไม่ได้ตั้งปีรับประกัน'); expect(coverText(null).text).toContain('ไม่พบ')
  })
})
