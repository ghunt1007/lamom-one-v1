import { it, expect } from 'vitest'
import { repairDaysText, buyAsk, buyIncomeText, closeDaysText, longOwnText, openWorkText, partsBuyText } from './buyAsk.js'
it('คำถาม', () => {
  const k = q => buyAsk(q)?.kind
  expect(buyAsk('ลูกค้าเงินเดือนเท่าไหร่ซื้อ S05')).toEqual({ kind: 'buyincome', car: 'S05' }); expect(buyAsk('คนซื้อ S07 รายได้เท่าไหร่')).toEqual({ kind: 'buyincome', car: 'S07' })
  expect(k('ใช้เวลากี่วันกว่าจะปิดการขาย')).toBe('closedays'); expect(buyAsk('ลูกค้าใช้รถเก่าเกิน 5 ปี')).toEqual({ kind: 'longown', years: 5 })
  expect(k('ใครยังไม่ปิดงาน')).toBe('openwork'); expect(k('เดือนนี้ซื้ออะไหล่ไปเท่าไหร่')).toBe('partsbuy')
  for (const q of ['เงินเดือนเดือนนี้เท่าไหร่', 'จองแล้วรอรถนานแค่ไหน', 'ลูกค้าเงินเดือน 25000 ซื้อ S05 ได้ไหม', 'เซลส์คนไหนปิดการขายนานสุด', 'ใครปิดเร็วสุด']) expect(buyAsk(q), q).toBeNull()
})
it('คำตอบ', () => {
  expect(repairDaysText([0, 0, 2, 9].map(n => ({ status: 'done', createdAt: '2026-12-01', completedAt: `2026-12-${String(1 + n).padStart(2, '0')}` })), '2026-12-29')).toContain('ปกติใช้ 2 วัน (4 งาน')
  const cs = [20000, 40000, 60000].map((monthlyIncome, i) => ({ id: 'c' + i, monthlyIncome, createdAt: '2026-12-0' + (i + 1) })), bs = cs.map((c, i) => ({ customerId: c.id, model: 'S05', status: 'รอรถ', bookingDate: '2026-12-10', phone: '081000000' + i }))
  expect(buyIncomeText(cs, bs, 'S05')).toContain('฿40,000 ต่อเดือน'); expect(buyIncomeText(cs, bs, 'S07')).toContain('0 จาก 0')
  expect(closeDaysText(cs, bs, '2026-12-29')).toContain('ปกติใช้ 8 วัน (3 คน')
  expect(longOwnText([{ status: 'ส่งมอบแล้ว', custName: 'มานะ', phone: '0811111111', actualDeliveryDate: '2021-01-05', model: 'MG3' }, { status: 'ส่งมอบแล้ว', custName: 'ใหม่', phone: '0822222222', actualDeliveryDate: '2021-01-05' }, { status: 'ส่งมอบแล้ว', custName: 'ใหม่', phone: '0822222222', actualDeliveryDate: '2026-01-05' }], 5, '2026-12-29')).toContain('1 คน')
  expect(openWorkText([{ assignedTo: 'กมล', status: 'todo', dueDate: '2026-12-01' }, { assignedTo: 'กมล', status: 'done' }], '2026-12-29')).toBe('📋 งานที่มอบหมายยังไม่ปิด 1 งาน\n• กมล 1 งาน · 🔴 เลยกำหนด 1')
  expect(partsBuyText([{ total: 100, createdDate: '2026-12-03', status: 'received', supplier: 'ก', items: [{ name: 'ผ้าเบรก' }] }], [{ cat: 'parts', amount: 500, requestDate: '2026-12-02', status: 'pending', title: 'กรอง' }, { cat: 'parts', amount: 900, requestDate: '2026-12-02', status: 'cancelled' }], '2026-12', 'เดือนนี้')).toContain('฿600 (2 ใบ)')
})
