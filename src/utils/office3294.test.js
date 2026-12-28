import { describe, it, expect, vi } from 'vitest'
vi.mock('./recordBook.js', () => ({ recordBook: () => {} }))
vi.mock('./recordForm.js', () => ({ openRecord: () => {}, setTo: () => ({}) }))
vi.mock('../core/db.js', () => ({ listDocs: async () => [], listLive: async () => [], createDoc: async () => '', updateDocData: async () => {} }))
vi.mock('../core/store.js', () => ({ showToast: () => {}, getState: () => null }))
import { licenseState } from '../pages/dms/DealerLicense.js'
import { contractState } from '../pages/documents/ContractManager.js'
import { teamRow } from '../pages/comms/MeetingMinutes.js'
import { allMeetings, meetingsAnswer } from './opsQuestions.js'
import { officeItems } from './officeDates.js'
import { addDaysBangkok as day, todayBangkok } from './format.js'

describe('3294 ใบอนุญาต สัญญา ประชุม', () => {
  it('สถานะใบอนุญาตคิดจากวันนี้', () => {
    expect(licenseState({ expiry: day(-1) })).toBe('expired')
    expect(licenseState({ expiry: day(20), renewDays: 30 })).toBe('expiring')
    expect(licenseState({ expiry: day(40), renewDays: 30 })).toBe('ok')
    expect(licenseState({ expiry: day(-1), status: 'stopped' })).toBe('stopped')
    expect(licenseState({})).toBe('none')
  })
  it('สัญญาที่เลยวันหมดขึ้นว่าหมดอายุ แม้สถานะเก่าค้างว่าใช้อยู่', () => {
    expect(contractState({ status: 'active', endDate: day(-1) })).toBe('expired')
    expect(contractState({ status: 'signed', endDate: day(10) })).toBe('soon')
    expect(contractState({ status: 'active', endDate: '' })).toBe('active')
    expect(contractState({ status: 'review', endDate: day(-1) })).toBe('draft')
    expect(contractState({ status: 'ended', endDate: day(-1) })).toBe('ended')
  })
  it('ประชุมจากหน้าเดิมย้ายมาครบ ผู้เข้าร่วมและบันทึกไม่หาย', () => {
    expect(teamRow({ id: 'a', attendees: 'สมชาย, กมล', notes: 'ตกลงแล้ว', done: true })).toMatchObject({ _col: 'team_meetings', status: 'completed', minutes: 'ตกลงแล้ว', attendees: ['สมชาย', 'กมล'] })
    expect(teamRow({ id: 'b', attendees: '—' })).toMatchObject({ status: 'upcoming', attendees: [] })
  })
  it('ถาม "ประชุมวันไหน" เห็นที่นัดไว้ในหน้าบันทึกประชุม ที่จบแล้วไม่ขึ้น', () => {
    const t = meetingsAnswer(allMeetings([], [], [{ title: 'ประชุมแคมเปญ', date: day(2), status: 'upcoming' }, { title: 'จบไปแล้ว', date: day(3), status: 'completed' }]), { today: todayBangkok() })
    expect(t.n).toBe(1); expect(t.text).toContain('ประชุมแคมเปญ')
  })
  it('ปฏิทิน: ใบอนุญาต/สัญญาเลยวันเตือน ประชุมที่ผ่านไปไม่นับว่าค้าง', () => {
    const it = officeItems({ licenses: [{ id: 1, name: 'ป้าย', expiry: day(-2) }, { id: 2, name: 'เลิก', expiry: day(-2), status: 'stopped' }], contracts: [{ id: 3, title: 'เช่า', endDate: day(5), status: 'active' }, { id: 4, title: 'ร่าง', endDate: day(5), status: 'draft' }], team_meetings: [{ id: 5, title: 'เช้า', date: day(-1), time: '09:00' }] })
    expect(it.map(x => x.title)).toEqual(['ใบอนุญาตหมดอายุ ป้าย', 'สัญญาหมด เช่า', 'ประชุม เช้า'])
    expect(it.map(x => x.canOverdue)).toEqual([true, true, false])
  })
})

import { bookingDeposits, sumState } from './depositRows.js'
import { depositsAnswer } from './opsQuestions.js'
describe('3294 เงินจองจากใบจอง', () => {
  const bk = [
    { id: 1, custName: 'ก', status: 'รอส่งมอบ', bookingDeposit: 5000 }, { id: 2, custName: 'ข', status: 'ถอนจอง', bookingDeposit: 3000 }, { id: 3, custName: 'ค', status: 'ถอนจอง', bookingDeposit: 2000, refundStatus: 'คืนเงินแล้ว' },
    { id: 4, custName: 'ง', status: 'ส่งมอบแล้ว', bookingDeposit: 9000 }, { id: 5, custName: 'จ', status: 'รอส่งมอบ' }, { id: 6, status: 'รอส่งมอบ', bookingDeposit: 7000, deleted: true },
  ]
  it('แยกถืออยู่ รอคืน ตัดเข้าค่ารถ คืนแล้ว', () => expect(bookingDeposits(bk).map(r => [r.bookingId, r.state, r.amount])).toEqual([[1, 'held', 5000], [2, 'refund', 3000], [3, 'refunded', 2000], [4, 'applied', 9000]]))
  it('ยอดที่ถืออยู่ตรงกับที่ LAMI ตอบ', () => {
    expect(sumState(bookingDeposits(bk), 'held', 'refund')).toBe(8000)
    expect(depositsAnswer(bk).text).toContain('8,000')
  })
})
