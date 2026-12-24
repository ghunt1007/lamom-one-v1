import { describe, it, expect } from 'vitest'
import { parseApptCmd, openApptsOf, apptClash, runApptCmd } from './apptCmd.js'
import { parseLamiCommand, timeIn, runLamiCommand } from './lamiCommands.js'
import { parseDiscRequest, discRequestRecord, discountNotice } from './discountApproval.js'
import { normalizeQuery } from './queryNormalize.js'
import { bargainOff } from './storyTips.js'
import { factsIn } from './custFacts.js'
import { parseLineCommand } from '../../workers/daily-report.js'

const T = '2026-12-24' // พฤหัส
const CS = [{ id: 'c1', firstName: 'มาลี', lastName: 'ดีใจ', phone: '0811111111' }, { id: 'c2', firstName: 'มานะ', phone: '0822222222' }]
const mk = rows => {
  const log = []
  return { log, listDocs: async col => rows[col] || [], updateDocData: async (col, id, d) => { log.push([col, id, d]) }, createDoc: async (col, d) => { log.push([col, '+', d]); return 'n' } }
}
describe('v1.0.2929 นัดทดลองขับ/โชว์รูมจาก LAMI', () => {
  it('อ่านคำสั่งเลื่อน ยกเลิก ไม่มา', () => {
    expect(parseLamiCommand('เลื่อนลองขับมาลีเป็นวันอาทิตย์ 14:00', CS, T)[0]).toMatchObject({ kind: 'appt', act: 'move', apptKind: 'td', date: '2026-12-27', time: '14:00' })
    expect(parseLamiCommand('ยกเลิกลองขับมาลี', CS, T)[0]).toMatchObject({ kind: 'appt', act: 'cancel' })
    expect(parseLamiCommand('มาลีไม่มาตามนัด', CS, T)[0]).toMatchObject({ kind: 'appt', act: 'noshow' })
  })
  it('คำถามและเรื่องอื่นไม่ใช่คำสั่ง', () => {
    for (const q of ['ใครไม่มาตามนัดบ้าง', 'มาลีเลื่อนลองขับไหม', 'เลื่อนลองขับมาลี', 'เลื่อนนัดมาลีไปศุกร์', 'มาลีลองขับแล้ว', 'มาลีไม่มาก']) expect(parseApptCmd(q, CS, T, timeIn)).toEqual([])
  })
  it('หานัดของคนนั้นเท่านั้น', () => {
    const rows = [{ id: 'a', customerId: 'c1', date: '2026-12-25', status: 'scheduled' }, { id: 'b', customerId: 'c2', customerName: 'มาลี ดีใจ', date: '2026-12-25' }, { id: 'd', customerName: 'มาลี ดีใจ', date: '2026-12-26', status: 'cancelled' }, { id: 'e', phone: '081-111-1111', date: '2026-12-23', status: 'confirmed' }]
    expect(openApptsOf(rows, CS[0], T).map(r => r.id)).toEqual(['a'])
    expect(openApptsOf(rows, CS[0], T, 'noshow').map(r => r.id)).toEqual(['e'])
  })
  it('เลื่อน: กันเวลาชน · ลงวันใหม่', async () => {
    const td = [{ id: 'a', customerId: 'c1', date: '2026-12-25', time: '10:00', status: 'scheduled', staff: 'วิภา' }, { id: 'x', customerId: 'c2', customerName: 'มานะ', date: '2026-12-27', time: '14:00', status: 'scheduled' }]
    const cmd = parseLamiCommand('เลื่อนลองขับมาลีเป็นวันอาทิตย์ 14:00', CS, T)[0]
    const d1 = mk({ test_drives: td })
    expect(await runApptCmd(cmd, { db: d1, today: T })).toContain('ยังไม่ได้เลื่อน')
    expect(d1.log).toEqual([])
    const d2 = mk({ test_drives: [td[0]] })
    expect(await runApptCmd(cmd, { db: d2, today: T })).toContain('27/12')
    expect(d2.log[0][2]).toMatchObject({ date: '2026-12-27', time: '14:00', custConfirmedAt: '' })
  })
  it('นัดโชว์รูมเวลาเดียวกันคนละเซลส์ไม่ถือว่าชน', () => {
    const r = { id: '1', _col: 'appointments', salesperson: 'วิภา' }
    const rows = [{ id: '2', _col: 'appointments', salesperson: 'สมชาย', date: T, time: '10:00' }]
    expect(apptClash(rows, r, T, '10:00')).toBe(null)
    expect(apptClash([{ ...rows[0], salesperson: 'วิ ภา' }], r, T, '10:00')?.id).toBe('2')
  })
  it('ไม่มาตามนัด: ใช้สถานะตรงกับแต่ละหน้า + นัดโทร', async () => {
    const cmd = parseLamiCommand('มาลีไม่มาตามนัด', CS, T)[0]
    const d = mk({ appointments: [{ id: 's', phone: '0811111111', date: T, time: '09:00', status: 'scheduled' }] })
    const got = []
    expect(await runApptCmd(cmd, { db: d, today: T, followup: async r => { got.push(r.id); return true } })).toContain('นัดโทรนัดใหม่')
    expect(d.log[0]).toMatchObject(['appointments', 's', { status: 'noshow' }]); expect(got).toEqual(['s'])
    const d2 = mk({ test_drives: [{ id: 't', customerId: 'c1', date: T, status: 'confirmed' }] })
    await runApptCmd(cmd, { db: d2, today: T })
    expect(d2.log[0]).toMatchObject(['test_drives', 't', { status: 'no_show', result: null }])
    const d3 = mk({})
    expect(await runApptCmd(cmd, { db: d3, today: T })).toContain('ไม่พบนัด'); expect(d3.log).toEqual([])
  })
  it('มาถึงแล้ว = บันทึกว่าเจอตัว + ลงว่ามาตามนัด', async () => {
    const cmd = parseLamiCommand('มาลีมาถึงแล้ว', CS, T)[0]
    expect(cmd).toMatchObject({ kind: 'log', type: 'visit', contacted: true })
    const d = mk({ appointments: [{ id: 's', customerId: 'c1', date: T, status: 'scheduled' }] })
    expect(await runLamiCommand({ ...cmd, today: T }, { db: d, me: 'วิภา' })).toContain('มาตามนัด')
    expect(d.log.find(x => x[0] === 'appointments')[2].status).toBe('arrived')
  })
})
describe('v1.0.2929 ประโยคที่เซลส์พิมพ์', () => {
  it('อยากลองขับ + วัน = ลงนัด', () => {
    expect(normalizeQuery('มานะอยากลองขับเสาร์นี้')).toBe('นัดทดลองขับ มานะ เสาร์นี้')
    expect(parseLineCommand('มานะลองขับ S07 วันเสาร์ 11 โมง')).toMatchObject({ type: 'tdbook', q: 'มานะ', time: '11:00' })
    for (const q of ['มานะลองขับแล้วเสาร์', 'ขอลองขับวันเสาร์', 'ใครลองขับวันเสาร์', 'ลูกค้าลองขับวันเสาร์', 'คิวลองขับวันเสาร์']) expect(parseLineCommand(q).type).not.toBe('tdbook')
  })
  it('วอล์คอินชื่อใหม่ = เพิ่มลูกค้า · รายการวอล์คอินยังเหมือนเดิม', () => {
    expect(normalizeQuery('ลูกค้าวอล์คอินชื่อปลา สนใจ S05')).toBe('ลีดใหม่ ปลา สนใจ S05')
    expect(normalizeQuery('วอล์คอินวันนี้')).toBe('วอล์คอินวันนี้')
  })
  it('สนใจ 2 รุ่น → รุ่นแรกเป็นหลัก อีกรุ่นจดไว้', () => {
    expect(parseLineCommand('มานะสนใจ S05 กับ S07')).toMatchObject({ type: 'interest', model: 'S05', also: 'S07' })
    expect(parseLamiCommand('มานะสนใจ S05 กับ S07', CS, T)[0]).toMatchObject({ kind: 'model', model: 'S05', also: 'S07' })
    expect(factsIn('สนใจ S05 หรือ S07 งบ 9 แสน').model).toBe('S05')
    expect(parseLineCommand('มานะสนใจ S07')).not.toHaveProperty('also')
  })
  it('ขอส่วนลดพร้อมเหตุผล → ผู้จัดการเห็นเหตุผล', () => {
    const r = parseDiscRequest('ขอส่วนลดมานะ 2 หมื่น เพราะลูกค้าเทียบ BYD')
    expect(r).toMatchObject({ customer: 'มานะ', amount: 20000, reason: 'ลูกค้าเทียบ BYD' })
    const rec = discRequestRecord({ customer: r.customer, model: 'S07', listPrice: 1000000, amount: r.amount, sales: 'วิภา', today: T, reason: r.reason })
    expect(discountNotice(rec).body).toContain('เหตุผล: ลูกค้าเทียบ BYD')
    expect(discRequestRecord({ customer: 'ก', model: 'S07', listPrice: 1000000, amount: 1000, today: T })).not.toHaveProperty('reason')
    expect(parseDiscRequest('ขอส่วนลด สมชาย S07 30000')).toMatchObject({ customer: 'สมชาย', modelText: 'S07', amount: 30000 })
  })
  it('ต่อรองราคา + ตัวเลข → คิดส่วนลดให้', () => {
    expect(bargainOff('ต่อรองราคา 1050000', 1099000)).toBe(49000)
    expect(bargainOff('ต่อรองราคา 20000', 1099000)).toBe(0)
  })
})
describe('v1.0.2929 ข้อมูลลูกค้าไม่ลงผิดคน/ผิดวัน', () => {
  it('คนค้ำชื่อเหมือนลูกค้าอีกคน → จดที่ผู้กู้ ไม่แก้เบอร์ใคร', () => {
    const cs = [...CS, { id: 'c3', firstName: 'สมหมาย', phone: '0833333333' }]
    const cmds = parseLamiCommand(normalizeQuery('คนค้ำมาลีชื่อสมหมาย เบอร์ 0899999999'), cs, T)
    expect(cmds.map(c => [c.kind, c.customer.id])).toEqual([['note', 'c1']])
    expect(normalizeQuery('ผู้ค้ำประกันชื่ออะไร')).toBe('ผู้ค้ำประกันชื่ออะไร')
  })
  it('วันเกิด = ลงช่องวันเกิด ไม่ใช่นัดโทร', () => {
    const c = parseLamiCommand(normalizeQuery('วันเกิดมาลี 5/3/2530'), CS, T)[0]
    expect(c).toMatchObject({ kind: 'facts', facts: { birthDate: '1987-03-05' } }); expect(c.next).toBeFalsy()
    expect(factsIn('เกิดวันที่ 5 มีนา 2530').birthDate).toBe('1987-03-05')
    expect(parseLamiCommand('มาลีเกิดวันที่ 5/3/2530 โทรกลับพรุ่งนี้', CS, T)[0].next?.dueDate).toBe('2026-12-25')
  })
})
describe('v1.0.2930 ประโยคของเซลส์ที่เคยตอบไม่ตรง', () => {
  it.each([
    ['มานะจองที่อื่นแล้ว', 'เสียดีล มานะ ซื้อ ที่อื่น'], ['คืนเงินจองมานะ', 'มานะขอคืนเงินจอง'], ['มานะขอเงินจองคืน', 'มานะขอคืนเงินจอง'],
    ['มานะรถถึงหรือยัง', 'รถของมานะมาหรือยัง'], ['หารถ S07 ขาวให้มานะ', 'S07 สีขาวมีกี่คัน'], ['มานะได้คันไหน', 'เลขถังของ มานะ'], ['มานะเบอร์นี้โทรไม่ติด', 'มานะโทรไม่ติด'],
    ['ลูกค้าที่ยังไม่ได้ป้าย', 'ใครยังไม่ได้ป้ายขาว'], ['คืนเงินจองได้ไหม', 'จองแล้วยกเลิกได้เงินคืนไหม'], ['มานะต้องใช้คนค้ำไหม', 'มานะต้องใช้คนค้ำไหม'],
  ])('%s', (a, b) => expect(normalizeQuery(a).replace(/\s+/g, '')).toBe(b.replace(/\s+/g, '')))
  it('ไม่กระทบคำถามรายการ', () => {
    for (const q of ['คืนเงินจองลูกค้าหรือยัง', 'ลูกค้ารับรถแล้วกี่คน', 'รถถึงหรือยัง']) expect(normalizeQuery(q)).toBe(q)
  })
})
