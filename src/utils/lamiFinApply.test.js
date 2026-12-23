import { describe, it, expect } from 'vitest'
import { parseLamiCommand, commandHref, finApplyPrefill } from './lamiCommands.js'

const vs = [
  { brand: 'DEEPAL', model: 'S07', variant: 'Max', price: 1399000 },
  { brand: 'DEEPAL', model: 'S07', variant: 'Pro', price: 1299000 },
]
const cs = [{ id: 'C1', firstName: 'วิภา', lastName: 'ทดสอบ', phone: '0800000001', interestedModel: 'S07', occupation: 'พนักงานบริษัท' }]

describe('LAMI ยื่นไฟแนนซ์ (v1.0.2100)', () => {
  it('ยื่นไฟแนนซ์ วิภา กสิกร ดาวน์ 20% 60 งวด → การ์ดเปิดฟอร์ม', () => {
    const [c] = parseLamiCommand('ยื่นไฟแนนซ์ วิภา กสิกร ดาวน์ 20% 60 งวด', cs, '2026-12-12')
    expect(c).toMatchObject({ kind: 'finapply', bank: 'กสิกร', downPct: 20, months: 60 })
    expect(commandHref(c)).toBe('/finance/application')
  })
  it('คำถามไม่ใช่คำสั่ง', () => {
    expect(parseLamiCommand('ยื่นไฟแนนซ์ วิภา ต้องใช้อะไร', cs, '2026-12-12').some(c => c.kind === 'finapply')).toBe(false)
  })
  it('prefill ราคาจากรุ่นที่สนใจ + ดาวน์เป็นบาท', () => {
    const p = finApplyPrefill({ customer: cs[0], bank: 'กสิกร', downPct: 20, months: 60 }, vs)
    expect(p).toMatchObject({ customerId: 'C1', custName: 'วิภา ทดสอบ', phone: '0800000001', occupation: 'พนักงานบริษัท', vehicle: 'DEEPAL S07 Pro', vehiclePrice: 1299000, downPayment: 259800, downPct: 20, tenure: 60, bank: 'กสิกร' })
  })
  it('ไม่รู้รุ่น → ไม่เดาราคา', () => {
    const p = finApplyPrefill({ customer: { id: 'C2', firstName: 'สมชาย' } }, vs)
    expect(p).toMatchObject({ custName: 'สมชาย', vehicle: '', vehiclePrice: '', downPayment: '' })
    expect(p.tenure).toBeUndefined()
  })
})

import { runLamiCommand } from './lamiCommands.js'
describe('LAMI ผลไฟแนนซ์ (v1.0.2106)', () => {
  const cs2 = [{ id: 'C1', firstName: 'วิภา', lastName: 'ทดสอบ', phone: '0800000001' }]
  it('parse', () => {
    expect(parseLamiCommand('วิภาไฟแนนซ์ผ่านแล้ว', cs2, '2026-12-12')[0]).toMatchObject({ kind: 'finresult', result: 'approved' })
    expect(parseLamiCommand('วิภาไฟแนนซ์ไม่ผ่าน ติดบูโร', cs2, '2026-12-12')[0]).toMatchObject({ kind: 'finresult', result: 'rejected' })
    expect(parseLamiCommand('วิภาส่งไฟแนนซ์แล้ว', cs2, '2026-12-12')[0]).toMatchObject({ kind: 'finresult', result: 'submitted' })
    expect(parseLamiCommand('วิภาไฟแนนซ์ผ่านไหม', cs2, '2026-12-12').some(c => c.kind === 'finresult')).toBe(false)
  })
  it('run updates the open application', async () => {
    const upd = []
    const db = { listDocs: async () => [{ id: 'F1', customerId: 'C1', status: 'submitted', bank: 'ttb' }], updateDocData: async (col, id, d) => upd.push([col, id, d]) }
    const [cmd] = parseLamiCommand('วิภาไฟแนนซ์ผ่านแล้ว', cs2, '2026-12-12')
    const msg = await runLamiCommand(cmd, { db })
    expect(upd[0][0]).toBe('finance_applications')
    expect(upd[0][2].status).toBe('approved')
    expect(msg).toContain('อนุมัติ')
  })
  it('an approved amount below the request → extra down payment (v1.0.2836)', async () => {
    const upd = []
    const db = { listDocs: async () => [{ id: 'F1', customerId: 'C1', status: 'submitted', bank: 'ttb', loanAmount: 800000, downPayment: 200000, tenure: 60, rate: 2.4 }], updateDocData: async (col, id, d) => upd.push(d) }
    const [cmd] = parseLamiCommand('วิภาไฟแนนซ์ผ่านแล้ว 7 แสน', cs2, '2026-12-12')
    expect(cmd.kind).toBe('finresult')
    expect(await runLamiCommand(cmd, { db })).toContain('ดาวน์เพิ่ม ฿100,000')
    expect(upd[0]).toMatchObject({ status: 'approved', loanAmount: 700000, downPayment: 300000 })
  })
  it('rejected → other bank hint (v1.0.2126)', async () => {
    const db = { listDocs: async col => col === 'finance_banks' ? [{ name: 'ttb drive' }, { name: 'กรุงศรี ออโต้' }] : [{ id: 'F1', customerId: 'C1', status: 'submitted', bank: 'ttb' }], updateDocData: async () => {} }
    const [cmd] = parseLamiCommand('วิภาไฟแนนซ์ไม่ผ่าน ติดบูโร', cs2, '2026-12-12')
    const msg = await runLamiCommand(cmd, { db })
    expect(msg).toContain('ธนาคารอื่นในระบบ: กรุงศรี ออโต้')
    expect(msg).toContain('ยื่นไฟแนนซ์ วิภา กรุงศรี ออโต้ ดาวน์ 30%')
  })
  it('no application → hint', async () => {
    const db = { listDocs: async () => [], updateDocData: async () => { throw new Error('no') } }
    const [cmd] = parseLamiCommand('วิภาส่งไฟแนนซ์แล้ว', cs2, '2026-12-12')
    expect(await runLamiCommand(cmd, { db })).toContain('ยื่นไฟแนนซ์ วิภา')
  })
})

describe('LAMI ราคารับเทิร์น (v1.0.2112)', () => {
  const cs3 = [{ id: 'C1', firstName: 'วิภา', lastName: 'ทดสอบ' }]
  it('parse + run patches open trade-in', async () => {
    const [cmd] = parseLamiCommand('รถเทิร์นวิภา 3 แสน ค้างไฟแนนซ์ 5 หมื่น', cs3, '2026-12-12')
    expect(cmd).toMatchObject({ kind: 'tiprice', offer: 300000, loan: 50000 })
    const upd = []
    const db = { listDocs: async () => [{ id: 'T1', customerId: 'C1', status: 'appraisal', date: '2026-12-01' }], updateDocData: async (col, id, d) => upd.push([col, id, d]), createDoc: async () => { throw new Error('no') } }
    const msg = await runLamiCommand(cmd, { db })
    expect(upd[0]).toEqual(['trade_ins', 'T1', { offerPrice: 300000, status: 'offered', outstandingLoan: 50000 }])
    expect(msg).toContain('สุทธิ ฿250,000')
  })
})
