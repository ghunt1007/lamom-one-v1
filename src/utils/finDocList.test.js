import { describe, it, expect } from 'vitest'
import { docsFor, occupationFromText, parseFinDocsQuestion, finDocsStaffText, finDocsCustomerText, docsProgress, LEGACY_DOCS } from './finDocList.js'
import { OCCUPATIONS } from './financeMatch.js'

describe('v1.0.2076 เอกสารยื่นไฟแนนซ์ตามอาชีพ', () => {
  it('every occupation except อื่นๆ has its own list; unknown = old list', () => {
    for (const o of OCCUPATIONS.filter(o => o !== 'อื่นๆ')) expect(docsFor(o).length).toBeGreaterThan(2)
    expect(docsFor('')).toEqual(LEGACY_DOCS)
    expect(docsFor('อื่นๆ')).toEqual(LEGACY_DOCS)
  })
  it('occupation words', () => {
    expect(occupationFromText('เจ้าของกิจการ')).toBe('ธุรกิจส่วนตัว/เจ้าของกิจการ')
    expect(occupationFromText('ลูกค้าค้าขาย')).toBe('ธุรกิจส่วนตัว/เจ้าของกิจการ')
    expect(occupationFromText('ข้าราชการครู')).toBe('ราชการ/รัฐวิสาหกิจ')
    expect(occupationFromText('พนักงานบริษัท')).toBe('พนักงานบริษัทเอกชน')
    expect(occupationFromText('ฟรีแลนซ์')).toBe('ฟรีแลนซ์/อาชีพอิสระ')
    expect(occupationFromText('ทำสวน')).toBe('เกษตรกร')
    expect(occupationFromText('วิภา')).toBe('')
  })
  it('questions', () => {
    expect(parseFinDocsQuestion('เอกสารไฟแนนซ์')).toEqual({ occupation: '' })
    expect(parseFinDocsQuestion('เอกสารไฟแนนซ์ เจ้าของกิจการ')).toEqual({ occupation: 'ธุรกิจส่วนตัว/เจ้าของกิจการ' })
    expect(parseFinDocsQuestion('ยื่นไฟแนนซ์ต้องใช้เอกสารอะไรบ้าง')).toEqual({ occupation: '' })
    expect(parseFinDocsQuestion('ยื่นไฟแนนซ์ต้องใช้อะไรบ้าง')).toEqual({ occupation: '' })
    expect(parseFinDocsQuestion('ข้าราชการต้องใช้เอกสารอะไรบ้าง')).toEqual({ occupation: 'ราชการ/รัฐวิสาหกิจ' })
    expect(parseFinDocsQuestion('ฟรีแลนซ์ออกรถต้องเตรียมเอกสารอะไร')).toEqual({ occupation: 'ฟรีแลนซ์/อาชีพอิสระ' })
    expect(parseFinDocsQuestion('เอกสารไฟแนนซ์ วิภา')).toEqual({ occupation: '', name: 'วิภา' })
    expect(parseFinDocsQuestion('เอกสารไฟแนนซ์ของคุณวิภา')).toEqual({ occupation: '', name: 'วิภา' })
    expect(parseFinDocsQuestion('เอกสารไฟแนนซ์ อะไรบ้าง')).toEqual({ occupation: '' })
    expect(parseFinDocsQuestion('ส่งเอกสารไฟแนนซ์แล้ว')).toBeNull()
    expect(parseFinDocsQuestion('วิภาส่งเอกสารไฟแนนซ์แล้ว')).toBeNull()
    expect(parseFinDocsQuestion('ผ่อน S07 เดือนละเท่าไหร่')).toBeNull()
    expect(parseFinDocsQuestion('ใบจองรอไฟแนนซ์กี่คน')).toBeNull()
  })
  it('texts', () => {
    expect(finDocsStaffText('เกษตรกร')).toContain('☐ ทะเบียนเกษตรกร')
    expect(finDocsStaffText('')).toContain('ทุกอาชีพ')
    const c = finDocsCustomerText('ธุรกิจส่วนตัว/เจ้าของกิจการ', 'นางสาว วิภา ใจดี')
    expect(c).toMatch(/^สวัสดีครับคุณวิภา /)
    expect(c).toContain('Statement บัญชีกิจการ 6 เดือน')
    expect(finDocsCustomerText('', '')).toMatch(/^สวัสดีครับ เอกสาร/)
  })
  it('progress', () => {
    const p = docsProgress(['บัตรประชาชน'], 'เกษตรกร')
    expect(p.have).toEqual(['บัตรประชาชน'])
    expect(p.missing.length).toBe(3)
  })
})

import { parseOccupationCmd, parseIncomeAmount } from './finDocList.js'
describe('v1.0.2078 บันทึกอาชีพ/รายได้ลูกค้า', () => {
  it('amounts', () => {
    expect(parseIncomeAmount('30000')).toBe(30000)
    expect(parseIncomeAmount('25k')).toBe(25000)
    expect(parseIncomeAmount('5 หมื่น')).toBe(50000)
    expect(parseIncomeAmount('1.5 แสน')).toBe(150000)
    expect(parseIncomeAmount('12')).toBe(0)
  })
  it('commands', () => {
    expect(parseOccupationCmd('วิภาเป็นเจ้าของกิจการ')).toEqual({ q: 'วิภา', occupation: 'ธุรกิจส่วนตัว/เจ้าของกิจการ', monthlyIncome: 0 })
    expect(parseOccupationCmd('วิภาทำงานบริษัท เงินเดือน 30000')).toEqual({ q: 'วิภา', occupation: 'พนักงานบริษัทเอกชน', monthlyIncome: 30000 })
    expect(parseOccupationCmd('วิภาอาชีพค้าขาย รายได้ 5 หมื่น')).toEqual({ q: 'วิภา', occupation: 'ธุรกิจส่วนตัว/เจ้าของกิจการ', monthlyIncome: 50000 })
    expect(parseOccupationCmd('วิภาเงินเดือน 25k')).toEqual({ q: 'วิภา', occupation: '', monthlyIncome: 25000 })
    expect(parseOccupationCmd('วิภาเป็นข้าราชการครู')).toEqual({ q: 'วิภา', occupation: 'ราชการ/รัฐวิสาหกิจ', monthlyIncome: 0 })
    expect(parseOccupationCmd('วิภาทำสวน')).toEqual({ q: 'วิภา', occupation: 'เกษตรกร', monthlyIncome: 0 })
    expect(parseOccupationCmd('วิภาเป็นฟรีแลนซ์ รายได้เดือนละ 40,000')).toEqual({ q: 'วิภา', occupation: 'ฟรีแลนซ์/อาชีพอิสระ', monthlyIncome: 40000 })
  })
  it('not commands', () => {
    expect(parseOccupationCmd('วิภาเป็นอะไร')).toBeNull()
    expect(parseOccupationCmd('วิภาเป็นลูกค้า hot')).toBeNull()
    expect(parseOccupationCmd('ใครเป็นเจ้าของกิจการบ้าง')).toBeNull()
    expect(parseOccupationCmd('วิภาทำงานเสร็จแล้ว')).toBeNull()
    expect(parseOccupationCmd('ลูกค้าเป็นเจ้าของกิจการ')).toBeNull()
    expect(parseOccupationCmd('เอกสารไฟแนนซ์ เจ้าของกิจการ')).toBeNull()
  })
})

import { parseFinDocsGot, matchDocNames, pickFinApp, finDocsPending } from './finDocList.js'
describe('v1.0.2079 parseFinDocsGot', () => {
  it('got docs', () => {
    expect(parseFinDocsGot('วิภาได้บัตรประชาชนแล้ว')).toEqual({ q: 'วิภา', said: 'บัตรประชาชน' })
    expect(parseFinDocsGot('วิภาส่งสลิป สเตทเม้นแล้ว')).toMatchObject({ q: 'วิภา' })
    expect(parseFinDocsGot('คุณวิภาส่งทะเบียนบ้านมาแล้ว')).toMatchObject({ q: 'วิภา' })
  })
  it('all / ask', () => {
    expect(parseFinDocsGot('เอกสารวิภาครบแล้ว')).toEqual({ q: 'วิภา', all: true })
    expect(parseFinDocsGot('วิภาเอกสารครบแล้ว')).toEqual({ q: 'วิภา', all: true })
    expect(parseFinDocsGot('วิภาขาดเอกสารอะไร')).toEqual({ q: 'วิภา', ask: true })
    expect(parseFinDocsGot('เอกสารวิภาขาดอะไรบ้าง')).toEqual({ q: 'วิภา', ask: true })
    expect(parseFinDocsGot('วิภายังขาดอะไรอีก')).toEqual({ q: 'วิภา', ask: true })
    expect(parseFinDocsGot('เอกสารวิภาครบยัง')).toEqual({ q: 'วิภา', ask: true })
  })
  it('not these', () => {
    expect(parseFinDocsGot('วิภาส่งเอกสารไฟแนนซ์แล้ว')).toBeNull()
    expect(parseFinDocsGot('วิภาได้รถแล้ว')).toBeNull()
    expect(parseFinDocsGot('ใครขาดเอกสารบ้าง')).toBeNull()
    expect(parseFinDocsGot('ลูกค้าได้บัตรแล้ว')).toBeNull()
    expect(parseFinDocsGot('เอกสารไฟแนนซ์ เจ้าของกิจการ')).toBeNull()
  })
  it('matchDocNames', () => {
    const need = ['บัตรประชาชน', 'ทะเบียนบ้าน', 'หนังสือรับรองบริษัท / ทะเบียนการค้า', 'Statement บัญชีกิจการ 6 เดือน', 'รูปถ่ายร้าน/สถานที่ทำกิจการ']
    expect(matchDocNames('บัตร ทะเบียนการค้า สเตท รูปร้าน', need)).toEqual(need.filter(d => d !== 'ทะเบียนบ้าน'))
    expect(matchDocNames('สลิป', need)).toEqual([])
  })
  it('pickFinApp + finDocsPending', () => {
    const c = { id: 'C1', firstName: 'วิภา', lastName: 'ทดสอบ', phone: '080-000-0001' }
    const apps = [
      { id: 'a', customerId: 'C1', status: 'rejected', submittedDate: '2026-12-11' },
      { id: 'b', customerId: 'C1', status: 'submitted', submittedDate: '2026-12-01' },
      { id: 'c', custName: 'คุณวิภา ทดสอบ', status: 'pending', submittedDate: '2026-12-05' },
    ]
    expect(pickFinApp(apps, c).id).toBe('b')
    expect(pickFinApp(apps.slice(2), c).id).toBe('c')
    expect(pickFinApp([{ id: 'd', phone: '0800000001', status: 'draft' }], c).id).toBe('d')
    expect(finDocsPending([{ status: 'submitted', documents: ['บัตรประชาชน'] }, { status: 'approved', documents: [] }])).toHaveLength(1)
  })
})

import { finDocsGotApply } from './finDocList.js'
describe('v1.0.2081 finDocsGotApply (LAMI)', () => {
  const c = { id: 'C1', firstName: 'วิภา', lastName: 'ทดสอบ', occupation: 'พนักงานบริษัทเอกชน' }
  const apps = [{ id: 'F1', customerId: 'C1', status: 'submitted', documents: ['บัตรประชาชน'], submittedDate: '2026-12-10' }]
  it('ticks said docs + fills occupation from customer', async () => {
    const saves = []
    const r = await finDocsGotApply({ got: { q: 'วิภา', said: 'ทะเบียนบ้าน สเตท' }, c, apps, save: async (id, d) => saves.push([id, d]) })
    expect(saves[0][0]).toBe('F1')
    expect(saves[0][1].documents).toEqual(['บัตรประชาชน', 'ทะเบียนบ้าน', 'Statement บัญชีเงินเดือน 3-6 เดือน'])
    expect(saves[0][1].occupation).toBe('พนักงานบริษัทเอกชน')
    expect(r.text).toContain('เอกสาร 3/4')
    expect(r.copy).toContain('ยังขาดเอกสารอีก 1 อย่าง')
  })
  it('ask → no doc write besides occupation; none app → hint', async () => {
    const saves = []
    const r = await finDocsGotApply({ got: { q: 'วิภา', ask: true }, c: { ...c, occupation: '' }, apps, save: async (id, d) => saves.push(d) })
    expect(saves).toEqual([])
    expect(r.text).toContain('ยังไม่ระบุอาชีพ')
    const r2 = await finDocsGotApply({ got: { q: 'วิภา', ask: true }, c, apps: [], save: async () => {} })
    expect(r2.text).toContain('ยังไม่มีใบยื่นไฟแนนซ์')
  })
})

import { finResultFromText } from './finDocList.js'
describe('v1.0.2082 finResultFromText', () => {
  it('reads results', () => {
    expect(finResultFromText('ผ่านไฟแนนซ์แล้ว')).toBe('approved')
    expect(finResultFromText('ไฟแนนซ์อนุมัติแล้ว')).toBe('approved')
    expect(finResultFromText('ไฟแนนซ์ไม่ผ่าน ติดบูโร')).toBe('rejected')
    expect(finResultFromText('แบงก์ตก')).toBe('rejected')
    expect(finResultFromText('รอผลไฟแนนซ์')).toBe('')
    expect(finResultFromText('ไฟแนนซ์ขอผู้ค้ำ')).toBe('')
    expect(finResultFromText('ไฟแนนซ์ผ่านยัง')).toBe('')
    expect(finResultFromText('ลูกค้าผ่านมาดูรถแล้ว')).toBe('')
  })
})

import { matchBankOption } from './finDocList.js'
describe('matchBankOption (v1.0.2100)', () => {
  const opts = ['ธนาคารกรุงศรี (Krungsri Auto)', 'ธนาคารทิสโก้ (TISCO)', 'ttb (ธนชาต)', 'SCB ไทยพาณิชย์', 'KBank Leasing', 'กรุงไทย (KTB)', 'เกียรตินาคินภัทร (KKP)', 'BAY Auto']
  it('ชื่อไทย/อังกฤษ → ตัวเลือก', () => {
    expect(matchBankOption('กสิกร', opts)).toBe('KBank Leasing')
    expect(matchBankOption('ธนาคารกสิกรไทย', opts)).toBe('KBank Leasing')
    expect(matchBankOption('กรุงศรี', opts)).toBe('ธนาคารกรุงศรี (Krungsri Auto)')
    expect(matchBankOption('ทีทีบี', opts)).toBe('ttb (ธนชาต)')
    expect(matchBankOption('scb', opts)).toBe('SCB ไทยพาณิชย์')
    expect(matchBankOption('ทิสโก้', opts)).toBe('ธนาคารทิสโก้ (TISCO)')
  })
  it('ไม่มีในรายการ → ว่าง', () => {
    expect(matchBankOption('ออมสิน', opts)).toBe('')
    expect(matchBankOption('', opts)).toBe('')
  })
})

import { finAppLine, pickFinApp } from './finDocList.js'
import { customerBrief } from './customerBrief.js'
describe('finAppLine (v1.0.2101)', () => {
  it('รอผล → สถานะ + วันที่ + เอกสาร', () => {
    const t = finAppLine({ bank: 'KBank Leasing', status: 'submitted', submittedDate: '2026-12-10', documents: ['บัตรประชาชน'] })
    expect(t).toContain('🏦 ไฟแนนซ์ KBank Leasing · 📤 ส่งแล้ว รอผล · ยื่น 10/12/2569 · เอกสาร 1/')
    expect(t).toContain('ขาด')
  })
  it('อนุมัติ/ไม่ผ่าน ไม่โชว์เอกสาร', () => {
    expect(finAppLine({ status: 'approved', bank: 'ttb' })).toBe('🏦 ไฟแนนซ์ ttb · ✅ อนุมัติแล้ว')
    expect(finAppLine({ status: 'rejected' })).toBe('🏦 ไฟแนนซ์ · ⛔ ไม่ผ่าน')
    expect(finAppLine(null)).toBe('')
  })
  it('pickFinApp withRejected', () => {
    const apps = [{ id: 'a', customerId: 'C1', status: 'rejected', submittedDate: '2026-12-01' }]
    expect(pickFinApp(apps, { id: 'C1' })).toBe(null)
    expect(pickFinApp(apps, { id: 'C1' }, { withRejected: true }).id).toBe('a')
  })
  it('customerBrief แสดงบรรทัดไฟแนนซ์', () => {
    const t = customerBrief({ customer: { id: 'C1', firstName: 'วิภา', stage: 'pp' }, today: '2026-12-12', finApp: { status: 'approved', bank: 'ttb' } })
    expect(t).toContain('✅ อนุมัติแล้ว')
  })
})

import { quoteFinHint } from './finDocList.js'
describe('quoteFinHint (v1.0.2103)', () => {
  it('ผ่อน → คำสั่ง', () => {
    expect(quoteFinHint({ customerName: 'คุณวิภา ทดสอบ', finalPrice: 1000000, downPayment: 200000, term: 60, monthlyPayment: 15000 })).toBe('ยื่นไฟแนนซ์ วิภา ดาวน์ 20% 60 งวด')
  })
  it('ซื้อสด → ว่าง', () => {
    expect(quoteFinHint({ customerName: 'วิภา', finalPrice: 1000000, downPayment: 0, monthlyPayment: 0 })).toBe('')
    expect(quoteFinHint({ customerName: 'วิภา', finalPrice: 1000000, downPayment: 1000000 })).toBe('')
  })
})

import { finWaitDays, finWaitingLong } from './finDocList.js'
describe('finWaitDays (v1.0.2107)', () => {
  it('counts only waiting apps', () => {
    expect(finWaitDays({ status: 'submitted', submittedDate: '2026-12-01' }, '2026-12-12')).toBe(11)
    expect(finWaitDays({ status: 'approved', submittedDate: '2026-12-01' }, '2026-12-12')).toBe(null)
    expect(finWaitingLong([{ status: 'pending', submittedDate: '2026-12-10' }, { status: 'pending', submittedDate: '2026-12-02' }], '2026-12-12')).toHaveLength(1)
  })
})

import { finCardBadge } from './finDocList.js'
describe('finCardBadge (v1.0.2116)', () => {
  it('states', () => {
    expect(finCardBadge(null)).toBe(null)
    expect(finCardBadge({ status: 'approved' }).text).toBe('🏦 ไฟแนนซ์ผ่าน')
    expect(finCardBadge({ status: 'submitted', documents: [] }).text).toBe('📄 เอกสารขาด 4')
    const all = ['บัตรประชาชน', 'ทะเบียนบ้าน', 'สลิปเงินเดือน หรือหนังสือรับรองเงินเดือน', 'Statement บัญชีเงินเดือน 3-6 เดือน']
    expect(finCardBadge({ status: 'submitted', occupation: 'พนักงานบริษัทเอกชน', documents: all, submittedDate: '2026-12-01' }, '2026-12-12')).toMatchObject({ text: '🏦 รอผล 11 วัน', color: 'danger' })
  })
})

import { finAppsSummaryLines } from './finDocList.js'
describe('finAppsSummaryLines (v1.0.2118)', () => {
  it('summarises', () => {
    const l = finAppsSummaryLines([
      { custName: 'วิภา', status: 'submitted', bank: 'ttb', submittedDate: '2026-12-01', occupation: 'พนักงานบริษัทเอกชน', documents: [] },
      { custName: 'มานี', status: 'approved', approvedDate: '2026-12-10' },
      { custName: 'เก่า', status: 'approved', approvedDate: '2026-01-01' },
    ], '2026-12-12')
    expect(l[0]).toBe('📋 ใบยื่นไฟแนนซ์ในแอป: รอผล 1 · ผ่าน 1 (ผล 30 วัน)')
    expect(l[1]).toBe('  • วิภา · ttb · รอผล 11 วัน · ขาดเอกสาร 4')
    expect(finAppsSummaryLines([], '2026-12-12')).toEqual([])
  })
})

import { finApprovedNoBooking, finApprovedNoBookingLines } from './finDocList.js'
import { crmSalesAlerts } from './crmSalesAlerts.js'
describe('finApprovedNoBooking (v1.0.2120)', () => {
  const today = '2026-12-12'
  const apps = [
    { id: 'a1', custName: 'คุณวิภา ทดสอบ', customerId: 'c1', status: 'approved', approvedDate: '2026-12-10', submittedDate: '2026-12-01', bank: 'KBank', vehicle: 'S07' },
    { id: 'a2', custName: 'สมชาย ใจดี', phone: '0812223333', status: 'approved', approvedDate: '2026-12-05', submittedDate: '2026-12-01' },
    { id: 'a3', custName: 'มานี มีนา', customerId: 'c3', status: 'approved', approvedDate: '2026-12-05' },
    { id: 'a4', custName: 'เก่า มาก', status: 'approved', approvedDate: '2026-09-01' },
    { id: 'a5', custName: 'ยัง รอ', status: 'submitted', submittedDate: '2026-12-01' },
    { id: 'a6', custName: 'ผูก แล้ว', status: 'approved', approvedDate: '2026-12-05', bookingId: 'b9' },
  ]
  const bookings = [{ custName: 'สมชาย ใจดี', phone: '081-222-3333', bookingDate: '2026-12-08', status: 'จอง' }]
  const customers = [{ id: 'c1', stage: 'pp' }, { id: 'c3', stage: 'booking' }]
  it('only approved, recent, not booked', () => {
    const r = finApprovedNoBooking(apps, { bookings, customers, today })
    expect(r.map(x => x.a.id)).toEqual(['a1'])
    expect(r[0].d).toBe(2)
  })
  it('cancelled booking does not count', () => {
    const r = finApprovedNoBooking(apps, { bookings: [{ ...bookings[0], status: 'ถอนจอง' }], customers, today })
    expect(r.map(x => x.a.id)).toEqual(['a2', 'a1'])
  })
  it('old booking (previous car) does not count', () => {
    const r = finApprovedNoBooking(apps, { bookings: [{ ...bookings[0], bookingDate: '2025-01-01' }], customers, today })
    expect(r.map(x => x.a.id)).toContain('a2')
  })
  it('lines + CRM alert', () => {
    const r = finApprovedNoBooking(apps, { bookings, customers, today })
    const t = finApprovedNoBookingLines(r).join('\n')
    expect(t).toContain('ไฟแนนซ์ผ่านแล้ว ยังไม่ทำใบจอง 1 ราย')
    expect(t).toContain('วิภา (KBank) · S07 · ผ่านมา 2 วัน')
    expect(finApprovedNoBookingLines([])).toEqual([])
    const al = crmSalesAlerts({ finApps: apps, bookings, customers, today })
    expect(al[0].msg).toContain('ไฟแนนซ์ผ่านแล้ว ยังไม่ทำใบจอง: 1 ราย (วิภา)')
    expect(crmSalesAlerts({ bookings, customers, today }).length).toBe(0)
  })
})

import { isFinOkQuestion } from './finDocList.js'
describe('isFinOkQuestion (v1.0.2122)', () => {
  it('questions yes, name-first results no', () => {
    for (const q of ['ใครไฟแนนซ์ผ่านแล้วบ้าง', 'ไฟแนนซ์ผ่านแล้วยังไม่จอง', 'ลูกค้าที่ไฟแนนซ์อนุมัติแล้ว', 'ใครผ่านไฟแนนซ์แล้วบ้างครับ', 'ไฟแนนซ์ผ่านแล้วแต่ยังไม่ได้ทำใบจองกี่คน']) expect(isFinOkQuestion(q)).toBe(true)
    for (const q of ['วิภาไฟแนนซ์ผ่านแล้ว', 'ใครรอไฟแนนซ์', 'ไฟแนนซ์', '']) expect(isFinOkQuestion(q)).toBe(false)
  })
})

import { finRetryHint } from './finDocList.js'
describe('finRetryHint (v1.0.2124)', () => {
  it('lists other banks, skips the rejected one', () => {
    const t = finRetryHint('วิภา', 'กสิกร', [{ name: 'KBank Leasing' }, { name: 'กรุงศรี ออโต้' }, { name: 'ทิสโก้' }])
    expect(t).toContain('ธนาคารอื่นในระบบ: กรุงศรี ออโต้, ทิสโก้')
    expect(t).not.toContain('KBank')
    expect(t).toContain('"ยื่นไฟแนนซ์ วิภา กรุงศรี ออโต้ ดาวน์ 30%"')
  })
  it('no banks set → generic', () => {
    expect(finRetryHint('วิภา', '', [])).toContain('<ธนาคารอื่น>')
  })
})

import { finBankRateLines } from './finDocList.js'
import { lineOpsAnswer } from '../../workers/lineOps.js'
describe('finBankRateLines (v1.0.2131)', () => {
  const today = '2026-12-12'
  const apps = [
    ...[1, 2, 3].map(i => ({ bank: 'KBank', status: 'approved', approvedDate: '2026-12-0' + i })),
    { bank: 'KBank', status: 'rejected', rejectedDate: '2026-12-05' },
    { bank: 'ttb', status: 'submitted', submittedDate: '2026-12-10' },
    { bank: 'ttb', status: 'draft', submittedDate: '2026-12-10' },
    { bank: 'SCB', status: 'approved', approvedDate: '2025-01-01' },
  ]
  it('lines', () => {
    const t = finBankRateLines(apps, today).join('\n')
    expect(t).toContain('1. KBank — ยื่น 4 · ✅ 3 · ❌ 1 · ⏳ 0 · ผ่าน 75%')
    expect(t).toContain('2. ttb — ยื่น 1 · ✅ 0 · ❌ 0 · ⏳ 1')
    expect(t).not.toContain('SCB')
    expect(t).toContain('💡 ในแอป KBank ผ่านง่ายสุด (75%)')
    expect(finBankRateLines([], today)).toEqual([])
  })
  it('LINE finbank appends app stats', () => {
    const t = lineOpsAnswer('finbank', {}, { bookings: [], finance_applications: apps }, today, () => true)
    expect(t).toContain('📱 ใบยื่นไฟแนนซ์ในแอป')
  })
})

describe('finRetryHint with history (v1.0.2133)', () => {
  it('orders banks by approval rate', () => {
    const apps = [{ bank: 'ทิสโก้', status: 'approved' }, { bank: 'ทิสโก้', status: 'approved' }, { bank: 'กรุงศรี', status: 'rejected' }, { bank: 'กรุงศรี', status: 'approved' }]
    const t = finRetryHint('วิภา', 'กสิกร', [{ name: 'KBank' }, { name: 'กรุงศรี ออโต้' }, { name: 'ทิสโก้' }, { name: 'SCB' }], apps)
    expect(t).toContain('ธนาคารอื่นในระบบ: ทิสโก้ (ผ่าน 100%), กรุงศรี ออโต้ (ผ่าน 50%), SCB')
    expect(t).toContain('"ยื่นไฟแนนซ์ วิภา ทิสโก้ ดาวน์ 30%"')
  })
})

import { quoteNeedsFinApp, quoteFinPrefill } from './finDocList.js'
describe('quoteNeedsFinApp (v1.0.2134)', () => {
  const q = { id: 'q1', status: 'accepted', customerId: 'c1', customerName: 'คุณวิภา ทดสอบ', phone: '0811111111', finalPrice: 1000000, downPayment: 200000, term: 60, vehicleLabel: 'S07', financeCo: 'KBank' }
  it('financed accepted quote without app', () => {
    expect(quoteNeedsFinApp(q, [])).toBe(true)
    expect(quoteNeedsFinApp(q, [{ customerId: 'c1', status: 'draft' }])).toBe(false)
    expect(quoteNeedsFinApp(q, [{ phone: '081-111-1111', status: 'rejected' }])).toBe(false)
    expect(quoteNeedsFinApp({ ...q, downPayment: 0, monthlyPayment: 0 }, [])).toBe(false)
    expect(quoteNeedsFinApp({ ...q, status: 'sent' }, [])).toBe(false)
  })
  it('prefill', () => {
    expect(quoteFinPrefill(q)).toEqual({ customerId: 'c1', custName: 'คุณวิภา ทดสอบ', phone: '0811111111', vehicle: 'S07', vehiclePrice: 1000000, downPayment: 200000, tenure: 60, bank: 'KBank' })
  })
})

import { finNextTip } from './finDocList.js'
describe('finNextTip (v1.0.2136)', () => {
  const c = { id: 'c1', firstName: 'วิภา', stage: 'pp' }
  it('cases', () => {
    expect(finNextTip(c, { status: 'approved' }, [])).toContain('นัดเซ็นใบจอง วิภา')
    expect(finNextTip({ ...c, stage: 'booking' }, { status: 'approved' }, [])).toBe('')
    expect(finNextTip(c, { status: 'rejected', bank: 'ttb' }, [])).toContain('ไฟแนนซ์ ttb ไม่ผ่าน')
    expect(finNextTip(c, null, [{ status: 'accepted', customerName: 'วิภา ทดสอบ', finalPrice: 1000000, downPayment: 200000, term: 60 }])).toContain('พิมพ์: ยื่นไฟแนนซ์ วิภา ดาวน์ 20% 60 งวด')
    expect(finNextTip(c, { status: 'submitted' }, [])).toBe('')
  })
})

import { finRejectedOpen } from './finDocList.js'
describe('finRejectedOpen (v1.0.2145)', () => {
  const today = '2026-12-12'
  it('recent rejected without a newer application', () => {
    const apps = [
      { id: 'a1', custName: 'วิภา', customerId: 'c1', status: 'rejected', submittedDate: '2026-12-01', rejectedDate: '2026-12-10' },
      { id: 'a2', custName: 'สมชาย', customerId: 'c2', status: 'rejected', submittedDate: '2026-12-01', rejectedDate: '2026-12-09' },
      { id: 'a3', custName: 'สมชาย', customerId: 'c2', status: 'submitted', submittedDate: '2026-12-11' },
      { id: 'a4', custName: 'เก่า', status: 'rejected', submittedDate: '2026-10-01', rejectedDate: '2026-10-10' },
    ]
    expect(finRejectedOpen(apps, today).map(x => x.a.id)).toEqual(['a1'])
  })
})

import { finDocsReady } from './finDocList.js'
describe('finDocsReady (v1.0.2632)', () => {
  const need = docsFor('พนักงานบริษัทเอกชน')
  it('draft with all docs → ready; missing or submitted → not', () => {
    const apps = [
      { id: 'a', status: 'draft', occupation: 'พนักงานบริษัทเอกชน', documents: need, submittedDate: '2026-12-18' },
      { id: 'b', status: 'draft', occupation: 'พนักงานบริษัทเอกชน', documents: need.slice(1) },
      { id: 'c', status: 'submitted', occupation: 'พนักงานบริษัทเอกชน', documents: need },
      { id: 'd', status: 'draft', occupation: 'พนักงานบริษัทเอกชน', documents: need, deleted: true },
    ]
    const r = finDocsReady(apps, '2026-12-21')
    expect(r.map(x => x.a.id)).toEqual(['a'])
    expect(r[0].days).toBe(3)
  })
})
