import { describe, it, expect } from 'vitest'
import { whtSplit, referrerPayRows } from './freelance.js'
import { publicAgent } from '../../workers/agentPortal.js'

describe('v1.0.3419 หักภาษี ณ ที่จ่ายตอนจ่ายฟรีแลนซ์', () => {
  it('แยกยอดก่อนหัก ภาษี และโอนจริง', () => {
    expect(whtSplit(8000, 3)).toEqual({ gross: 8000, rate: 3, tax: 240, net: 7760 })
    expect(whtSplit(5000, 0)).toEqual({ gross: 5000, rate: 0, tax: 0, net: 5000 })
    expect(whtSplit('1001', 3).tax).toBe(30)
  })
  it('ค่าใช้จ่ายใช้ยอดก่อนหัก · หน้าผลงานบอกภาษีที่หัก', () => {
    const fl = { id: 'a', kind: 'freelance', name: 'เอ', code: 'FAAAAA', payHistory: [{ at: '2026-12-30T03:00:00Z', amount: 8000, wht: 240, net: 7760 }] }
    expect(referrerPayRows([fl])[0].dealValue).toBe(8000)
    expect(publicAgent(fl, [], { today: '2026-12-30' }).pays[0]).toEqual({ date: '2026-12-30', amount: 8000, wht: 240 })
  })
})
