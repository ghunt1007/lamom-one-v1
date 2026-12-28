import { describe, it, expect } from 'vitest'
import { shopAsk, shopSetup, setupText, SETTINGS } from './shopAsk.js'
import { readinessItems } from '../pages/settings/readiness.js'
import { trialRate } from '../pages/finance/LoanCalculator.js'

describe('ค่าที่ร้านยังไม่ได้ตั้ง (v1.0.3273)', () => {
  it('จับคำถาม', () => {
    for (const q of ['ร้านยังไม่ได้ตั้งอะไรบ้าง', 'ต้องตั้งค่าอะไรบ้าง', 'มีอะไรที่ยังไม่ได้ตั้ง', 'ตั้งค่าร้านครบหรือยัง']) expect(shopAsk(q)?.kind, q).toBe('setup')
    expect(shopAsk('ตั้งราคาล้างรถตรงไหน').kind).toBe('setting')
    expect(shopAsk('ยังไม่ได้ตั้งนัดลูกค้าคนไหน')).toBeNull()
  })
  it('บอกเฉพาะที่ยังไม่ตั้ง · อ่านไม่ได้ไม่เดาว่าตั้งแล้ว', () => {
    const rows = shopSetup({ labor: true, wash: false })
    expect(rows).toHaveLength(SETTINGS.length)
    const t = setupText(rows)
    expect(t).toContain('ยังไม่ได้ตั้ง 1 อย่าง'); expect(t).toContain('ราคาล้างรถ'); expect(t).toContain('ตรวจไม่ได้ตอนนี้')
    expect(t).not.toContain('ค่าแรงช่าง')
    expect(setupText(shopSetup(Object.fromEntries(SETTINGS.map(s => [s.key, true]))))).toContain('ครบแล้ว')
  })
  it('หน้าสถานะระบบมีรายการเดียวกัน', () => {
    const it2 = readinessItems({ auto: {}, shop: shopSetup({ labor: true, wash: false }) })
    expect(it2.find(i => i.id === 'shop-labor').state).toBe('ok')
    expect(it2.find(i => i.id === 'shop-wash')).toMatchObject({ state: 'todo', link: '/service/wash' })
    expect(it2.find(i => i.id === 'shop-club').state).toBe('unknown')
  })
  it('ดอกเบี้ยลองคิด: ว่างไม่ใช่ 0', () => {
    expect([trialRate(''), trialRate('0'), trialRate('2.5'), trialRate('99')]).toEqual([null, 0, 2.5, null])
  })
})
