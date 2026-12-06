import { describe, it, expect } from 'vitest'
import { parsePayCustomer } from './payQuestions.js'
import { loadPayAnswer } from './lamiCommandCard.js'

describe('pay for customer (v1.0.2022)', () => {
  it('parses', () => {
    expect(parsePayCustomer('วิภาผ่อนเท่าไหร่')).toEqual({ q: 'วิภา', rest: '' })
    expect(parsePayCustomer('ค่างวดวิภา ดาวน์ 30%')).toEqual({ q: 'วิภา', rest: 'ดาวน์ 30%' })
    for (const t of ['ผ่อนไม่ผ่าน', 'ค่างวดเท่าไหร่', 'ใครผ่อนเยอะสุด', 'ถ้าผ่อน 60 งวด', 'ผ่อนเดือนละเท่าไหร่']) expect(parsePayCustomer(t), t).toBeNull()
  })
  it('LAMI uses interested model', async () => {
    const cust = [{ id: 'C1', firstName: 'วิภา', lastName: 'ทดสอบ', interestedModel: 'S07' }]
    const r = await loadPayAnswer('วิภาผ่อนเท่าไหร่ ดาวน์ 30%', Promise.resolve(cust))
    expect(r.text).toContain('วิภา ทดสอบ (สนใจ S07)')
    expect(r.copy).toBeTruthy()
  })
  it('LAMI no model → hint; unknown → null', async () => {
    expect((await loadPayAnswer('ค่างวดวิภา', Promise.resolve([{ id: 'C1', firstName: 'วิภา' }]))).text).toContain('สนใจรุ่นไหน')
    expect(await loadPayAnswer('ค่างวดมานะ', Promise.resolve([]))).toBeNull()
  })
  it('plain model question still works', async () => {
    const r = await loadPayAnswer('ผ่อน S07 ดาวน์ 20%', Promise.resolve([]))
    expect(r.text).not.toContain('👤')
  })
})
