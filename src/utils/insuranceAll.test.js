import { describe, it, expect } from 'vitest'
import { unifyInsurance, insuranceWrite, unifyRow } from './insuranceAll.js'
import { insCallQueue, insMorningLine } from './insuranceRenewal.js'

const T = '2026-12-28'
describe('รวมกรมธรรม์ทุกแหล่ง (3262)', () => {
  it('กรมธรรม์จากหน้าภาพรวมประกันเข้าคิวโทรและรายงานเช้า', () => {
    const l = unifyInsurance({ insurance_policies: [{ id: 'a', custName: 'มาลี', phone: '0810000001', plate: '1กก 1', brand: 'BYD', model: 'Seal', type: 'ชั้น 1', endDate: '2027-01-10', status: 'active' }] })
    expect(l[0]).toMatchObject({ _col: 'insurance_policies', type: 'class1', customerName: 'มาลี', vehicleModel: 'BYD Seal', expiryDate: '2027-01-10' })
    expect(insCallQueue(l, T)).toHaveLength(1)
    expect(insMorningLine(l, T)).toContain('1 ราย')
  })
  it('เล่มเดียวกันกรอกสองหน้า = 1 · เล่มเก่าที่ต่อแล้วไม่ตาม · พ.ร.บ. แยกจากประกัน', () => {
    const d = {
      insurance_renewals: [{ id: 'r1', vehiclePlate: '1กก1', customerName: 'ก', expiryDate: '2027-12-01', type: 'class1' }, { id: 'r2', vehiclePlate: '1กก-1', expiryDate: '2027-01-05', type: 'compulsory' }],
      insurance_policies: [{ id: 'p1', plate: '1กก 1', endDate: '2027-12-01', type: 'ชั้น 1' }, { id: 'p0', plate: '1กก 1', endDate: '2026-12-01', type: 'ชั้น 1' }, { id: 'pd', plate: 'x', endDate: T, deleted: true }, { id: 'pr', custName: 'ข', endDate: '2027-01-02', renewedTo: 'zz' }],
    }
    expect(unifyInsurance(d).map(x => x.id)).toEqual(['r1', 'r2'])
    expect(unifyInsurance(d, { withOld: true }).filter(x => x.superseded).map(x => x.id)).toEqual(['p0', 'pr'])
  })
  it('รถสองคันที่ยังไม่มีทะเบียนไม่ถูกรวมเป็นคันเดียว · ยกเลิกแล้วไม่บังเล่มที่ยังใช้', () => {
    expect(unifyInsurance({ insurance_policies: [{ id: 'a', endDate: '2027-01-01' }, { id: 'b', endDate: '2027-01-01' }] })).toHaveLength(2)
    expect(unifyInsurance({ insurance_policies: [{ id: 'c', plate: '9', endDate: '2027-06-01', status: 'cancelled' }, { id: 'd', plate: '9', endDate: '2027-01-01' }] }).find(x => x.id === 'd')).toBeTruthy()
  })
  it('เขียนกลับที่เก็บเดิมด้วยชื่อช่องเดิม', () => {
    const patch = { status: 'renewed', type: 'class2plus', expiryDate: '2028-01-01', customerName: 'ก', vehicleModel: 'BYD Seal', brand: 'BYD', model: 'Seal' }
    expect(insuranceWrite(unifyRow({ id: 'p' }, 'insurance_policies'), patch)).toEqual(['insurance_policies', 'p', { status: 'active', type: 'ชั้น 2+', endDate: '2028-01-01', custName: 'ก', brand: 'BYD', model: 'Seal' }])
    expect(insuranceWrite(unifyRow({ id: 'o' }, 'policy_renewals'), patch)[2]).toEqual({ status: 'active', type: 'ชั้น 2+', endDate: '2028-01-01', customer: 'ก', model: 'BYD Seal' })
    expect(insuranceWrite({ id: 'r' }, { status: 'active', expiryDate: '2028-01-01' })).toEqual(['insurance_renewals', 'r', { status: 'renewed', expiryDate: '2028-01-01' }])
  })
})
