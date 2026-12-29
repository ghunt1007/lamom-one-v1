import { describe, it, expect } from 'vitest'
import { moneyAsk, cashText, closeText, provinceText, rewardText, consignText, payTypeText, washText, partnerText } from './moneyAsk.js'
import { opexEntries, otherIncome } from './opex.js'
import { normalizeQuery } from './queryNormalize.js'
import { periodSpec, periodStats, periodBriefText, isWhoTop } from './monthBrief.js'
import { moneyMonthAnswer } from './opsQuestions.js'
import { profitOf, balanceAt, moneyRows } from './moneyBook.js'

describe('LAMI เรื่องเงินของร้าน', () => {
  it('รู้จักคำถาม', () => {
    for (const q of ['เงินเข้าเงินออกเดือนนี้เท่าไหร่', 'เดือนนี้เงินเหลือเท่าไหร่', 'กระแสเงินสดเดือนนี้เป็นไง', 'เงินในบัญชีเหลือเท่าไหร่']) expect(moneyAsk(q)?.kind, q).toBe('cash')
    expect(moneyAsk('เงินเข้าออกเดือนที่แล้ว')).toEqual({ kind: 'cash', prev: true })
    expect(moneyAsk('ปิดงบเดือนที่แล้วหรือยัง')).toEqual({ kind: 'close', prev: true })
    expect(moneyAsk('ลูกค้าอยู่จังหวัดไหนเยอะสุด').kind).toBe('province')
    expect(moneyAsk('ใครรอรับของรางวัล').kind).toBe('rewards')
  })
  it('เงินที่ยังไม่เข้าร้าน', () => {
    for (const q of ['เงินที่ยังไม่เข้าร้านมีอะไรบ้าง', 'ใครค้างเงินร้านบ้าง', 'ไฟแนนซ์ค้างเงินเราเท่าไหร่', 'ลูกหนี้ทั้งหมดเท่าไหร่']) expect(moneyAsk(q)?.kind, q).toBe('owed')
    for (const q of ['ค่าคอมที่ยังไม่เข้า', 'เงินเดือนยังไม่เข้า', 'ลูกค้าคนไหนค้างเงินจอง']) expect(moneyAsk(q)?.kind, q).not.toBe('owed')
  })
  it('ไม่แย่งคำถามเรื่องอื่น', () => {
    for (const q of ['เงินสดย่อยเหลือเท่าไหร่', 'งบแถมเหลือเท่าไหร่', 'วิภาเงินดาวน์เท่าไหร่', 'ลูกค้าเหลือจ่ายเท่าไหร่', 'รถเหลือกี่คัน', 'ปิดการขายเดือนนี้กี่คัน']) expect(moneyAsk(q), q).toBeNull()
  })
  it('ข้อความ', () => {
    const rows = [{ date: '2026-12-02', type: 'income', cat: 'service', amount: 3000 }, { date: '2026-12-03', type: 'expense', cat: 'rent', amount: 5000 }]
    const t = cashText({ rows, ym: '2026-12', balance: null, label: { service: '🔧 งานซ่อม', rent: '🏢 ค่าเช่า' } })
    expect(t).toContain('สุทธิ −฿2,000'); expect(t).toContain('🏢 ค่าเช่า ฿5,000'); expect(t).toContain('ยังไม่ตั้งยอดยกมา')
    expect(closeText({ ym: '2026-11', p: { net: null }, left: [{ label: 'จ่ายเงินเดือน', detail: 'ค้าง 2 คน' }] })).toContain('ยังไม่กรอกต้นทุนรถ')
    expect(provinceText([{ name: 'ไม่ระบุจังหวัด', customers: 3 }], 3)).toContain('ยังไม่ได้ใส่จังหวัดเลย')
    expect(rewardText([{ status: 'pending', staff: 'กมล', reward: 'บัตรกาแฟ' }, { staff: 'เก่า' }])).toContain('1 ชิ้น')
  })
})

describe('ค่าใช้จ่ายครบทุกทาง', () => {
  const approvals = [{ status: 'approved', submitDate: '2026-12-05T03:00:00.000Z', cat: 'repair', amount: 1500, submittedBy: 'วิภา' }, { status: 'pending', submitDate: '2026-12-05T03:00:00.000Z', amount: 9 }]
  const manual = [{ id: 'r', type: 'expense', cat: 'rent', date: '2026-12-01', amount: 40000 }, { id: 's', type: 'expense', cat: 'salary', date: '2026-12-01', amount: 7 }, { id: 'u', type: 'expense', cat: 'utilities', date: '2026-12-01', amount: 900 }, { id: 'o', type: 'income', cat: 'other_income', date: '2026-12-09', amount: 2000 }]
  it('รายการที่อนุมัติแล้วและค่าเช่าที่กรอกเองถูกนับ', () => {
    expect(opexEntries([], [], [], [], approvals, manual).map(e => [e.cat, e.amt])).toEqual([['repair', 1500], ['rent', 40000], ['utility', 900]])
    expect(otherIncome(manual)).toEqual([{ month: '2026-12', date: expect.any(String), amt: 2000, desc: '', cat: expect.any(String) }])
    expect(profitOf({ approvals, manual }, '2026-12')).toMatchObject({ opex: 42400, other: 2000, net: -40400 })
  })
  it('ยอดคงเหลือนับจากวันที่ตั้งยอดยกมา', () => {
    const rows = moneyRows({ approvals, manual }, '2026-12-31')
    expect(balanceAt(rows, { startBalance: 100000, startDate: '2026-12-05' }, '2026-12-31')).toBe(100500)
    expect(balanceAt(rows, { startBalance: 100000 }, '2026-12-31')).toBeNull()
  })
})

describe('ค่าคอมรถฝากขาย', () => {
  const consign = [{ id: 'k', status: 'sold', soldAt: 300000, commPct: 4, soldDate: '2026-12-10', model: 'Mazda 2' }, { id: 'j', status: 'selling', ask: 9, commPct: 4 }]
  it('ร้านได้เฉพาะค่าคอม และไม่นับซ้ำกับที่กรอกเอง', () => {
    expect(profitOf({ consign }, '2026-12')).toMatchObject({ other: 12000, net: 12000, revenue: 0 })
    expect(moneyRows({ consign }, '2026-12-31').map(r => [r.date, r.type, r.amount])).toEqual([['2026-12-10', 'income', 12000]])
    expect(otherIncome([{ type: 'income', cat: 'other_income', date: '2026-12-11', amount: 12000, desc: 'ค่าคอมฝากขาย' }, { type: 'income', cat: 'other_income', date: '2026-12-11', amount: 5, desc: 'ขายกระดาษ' }], consign).map(e => e.amt)).toEqual([12000, 5])
  })
})

it('LAMI ตอบรถฝากขาย และคำถามที่เคยได้คำตอบผิดเรื่อง', () => {
  expect(moneyAsk('รถฝากขายมีกี่คัน').kind).toBe('consign')
  const t = consignText([{ status: 'selling', model: 'City', ask: 420000, start: '2026-12-01' }, { status: 'sold', model: 'Mazda 2', owner: 'ดนัย', soldAt: 300000, commPct: 4 }], '2026-12-29')
  expect(t).toContain('ฝากมา 28 วัน'); expect(t).toContain('ดนัย (Mazda 2) ฿288,000')
  expect(normalizeQuery('คู่แข่งตอนนี้ทำโปรอะไร')).toBe('โปรคู่แข่ง')
  expect(normalizeQuery('ค่าคอมค้างจ่ายใครบ้าง')).toBe('คันไหนยังไม่ได้จ่ายค่าคอม')
})

it('คิวล้างรถ · สดหรือผ่อน · ค่าแนะนำพาร์ทเนอร์', () => {
  expect(moneyAsk('คิวล้างรถวันนี้').kind).toBe('washq'); expect(moneyAsk('ลูกค้าจ่ายสดกี่คน').kind).toBe('paytype'); expect(moneyAsk('ค่าแนะนำพาร์ทเนอร์ค้างจ่ายเท่าไหร่').kind).toBe('partner')
  for (const q of ['ล้างรถราคาเท่าไหร่', 'วิภาซื้อสดลดเท่าไหร่', 'ซื้อสด S05 ลดเท่าไหร่']) expect(moneyAsk(q), q).toBeNull()
  const B = x => ({ status: 'จอง', bookingDate: '2026-03-01', ...x })
  const t = payTypeText([B({ finStatus: 'ซื้อสด' }), B({ financeCo: 'ธนาคาร ก' }), B({ financeCo: 'ธนาคาร ก' }), B({}), B({ status: 'ถอนจอง', finStatus: 'ซื้อสด' })], '2026')
  expect(t).toContain('ซื้อสด 1 ใบ (33%)'); expect(t).toContain('ผ่อนไฟแนนซ์ 2 ใบ (67%)'); expect(t).toContain('อีก 1 ใบ')
  expect(washText([{ status: 'waiting', plate: '1กข 1', service: 'basic' }, { status: 'washing', plate: '2กข 2', service: 'basic', staff: 'เอ' }], { basic: { label: 'ล้างธรรมดา' } }, '2026-12-29').split('\n')[1]).toContain('2กข 2')
  expect(partnerText([{ status: 'approved', partner: 'อู่', dealValue: 100000, rate: 2 }])).toContain('อู่ ฿2,000')
})

describe('ถามว่าใคร ตอบชื่อก่อน', () => {
  it('ใครขายดีสุดปีนี้', () => {
    const q = normalizeQuery('ใครขายดีสุดปีนี้')
    expect(periodSpec(q)).toMatchObject({ period: 'year' }); expect(isWhoTop(q)).toBe(true)
    const B = (id, salesName) => ({ id, salesName, status: 'ส่งมอบแล้ว', bookingDate: '2026-05-01', cutDate: '2026-05-10', actualDeliveryDate: '2026-05-12', brand: 'DEEPAL', model: 'S05' })
    const s = periodStats({ bookings: [B('1', 'กมล'), B('2', 'กมล'), B('3', 'วิภา')], today: '2026-12-29', period: 'year' })
    expect(periodBriefText(s, { who: true }).split('\n')[0]).toMatch(/🏆.*กมล 2 คัน$/)
    expect(periodBriefText(s).startsWith('📊')).toBe(true)
  })
  it('ไม่รู้ต้นทุนรถ = ไม่บอกกำไร', () => {
    const t = moneyMonthAnswer({ sales: [{ date: '2026-12-05', salePrice: 1000000 }], opex: [], other: [{ month: '2026-12', amt: 500 }], today: '2026-12-25', kind: 'profit', saleCost: x => x.salePrice }).text
    expect(t).toContain('ยังบอกไม่ได้'); expect(t).toContain('รายได้อื่น ฿500'); expect(t).not.toContain('กำไรสุทธิ')
  })
})
