import { it, expect } from 'vitest'
import { finNextBanks, finRetryPrefill } from './finDocList.js'
import { normalizeQuery } from './queryNormalize.js'
import { custAskLine } from './custAsk.js'

it('ธนาคารถัดไป ไม่ซ้ำที่ยื่นแล้ว เรียงผ่านบ่อยก่อน', () => {
  const banks = ['KBank', 'กรุงศรี', 'ทิสโก้', 'SCB'], me = { id: 'a', customerId: 'c1', bank: 'กสิกร', status: 'rejected', submittedDate: '2026-12-10' }
  const old = { customerId: 'c1', bank: 'ทิสโก้', status: 'rejected' }
  const good = [1, 2].map(i => ({ customerId: 'x' + i, bank: 'SCB', status: 'approved' }))
  expect(finNextBanks('กสิกร', banks, [me, { ...old, submittedDate: '2026-12-01' }, ...good], me).map(x => x.n)).toEqual(['SCB', 'กรุงศรี'])
  expect(finNextBanks('กสิกร', banks, [me, { ...old, submittedDate: '2025-12-01' }], me).map(x => x.n)).toContain('ทิสโก้')
  expect(finRetryPrefill({ ...me, custName: 'ก', documents: ['บัตร'] }, 'SCB')).toMatchObject({ bank: 'SCB', documents: ['บัตร'], note: 'ยื่นใหม่หลัง กสิกร ไม่ผ่าน' })
})
it('คำพูดเซลส์', () => {
  for (const [a, b] of [['ยื่นมานะที่กรุงศรี', 'ยื่นไฟแนนซ์ มานะ กรุงศรี'], ['มานะขอผ่อน 72 งวดแทน', 'มานะผ่อน 72 งวด'], ['คืนป้ายแดงมานะแล้ว', 'จด มานะ คืนป้ายแดงแล้ว'], ['ป้ายแดงมานะ ก 1234', 'จด มานะ ป้ายแดง ก 1234'], ['รถมานะตรวจแล้ว', 'จด มานะ ตรวจรถแล้ว'], ['มานะต้องมีคนค้ำไหม', 'มานะต้องมีคนค้ำไหม']]) expect(normalizeQuery(a), a).toBe(b)
  for (const t of ['ค้าขายต้องมีคนค้ำไหม', 'ใครยังไม่ได้ป้ายแดง', 'ลูกค้ารับรถต้องเตรียมอะไรบ้าง']) expect(normalizeQuery(t), t).not.toMatch(/^(?:จด|งาน)|ไหวไหม/)
  expect(custAskLine('finpaid', { b: { status: 'ส่งมอบแล้ว', payType: 'cash' } })).toContain('ซื้อสด')
})
