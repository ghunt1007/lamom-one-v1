import { describe, it, expect } from 'vitest'
import { parseSelfRemind, parseTaskDone, openTasksLike, remindTask } from './selfRemind.js'
import { parseLamiCommand, runLamiCommand } from './lamiCommands.js'
import { morningTasks } from './docDates.js'
import { myTimedItems } from './apptAlarm.js'
import { custAsk } from './custAsk.js'
import { normalizeQuery } from './queryNormalize.js'
import { parseLineCommand } from '../../workers/daily-report.js'
import { extractThaiTime } from '../../workers/thaiClock.js'

const T = '2026-12-24', NOW = new Date('2026-12-24T03:00:00Z') // 10:00 ไทย (พฤหัส)
describe('v1.0.2927 เตือนงานส่วนตัว', () => {
  it('อ่านเรื่อง วัน เวลา', () => {
    const p = t => parseSelfRemind(t, T, NOW)
    expect(p('เตือนพรุ่งนี้ 9 โมง ส่งเอกสาร')).toEqual({ title: 'ส่งเอกสาร', date: '2026-12-25', time: '09:00' })
    expect(p('เตือนความจำ สั่งฟิล์ม พรุ่งนี้')).toEqual({ title: 'สั่งฟิล์ม', date: '2026-12-25', time: '' })
    expect(p('จดไว้ว่าต้องสั่งฟิล์ม')).toEqual({ title: 'สั่งฟิล์ม', date: T, time: '' })
    expect(p('เตือนอีก 30 นาที โทรหาช่าง')).toEqual({ title: 'โทรหาช่าง', date: T, time: '10:30' })
    expect(p('เตือนฉัน 9 โมง ส่งรายงาน')).toMatchObject({ date: '2026-12-25', time: '09:00' }) // เลยเวลาแล้ว = พรุ่งนี้
    expect(p('อย่าลืมจ่ายค่าเช่าสิ้นเดือน')).toEqual({ title: 'จ่ายค่าเช่า', date: '2026-12-31', time: '' })
  })
  it('ไม่แย่งนัดโทรลูกค้า คำถาม และโน้ตลูกค้า', () => {
    for (const t of ['เตือนโทรหามานะพรุ่งนี้', 'อย่าลืมโทรวิภา', 'เตือนประกันใกล้หมด', 'เตือนลูกค้านัดพรุ่งนี้', 'จด วิภา ชอบสีขาว', 'พรุ่งนี้มีนัดอะไรบ้าง', 'เตือนพรุ่งนี้มีใครบ้าง']) expect(parseSelfRemind(t, T, NOW)).toBe(null)
    expect(parseLineCommand('เตือนฉันบ่ายสองโทรหามานะ')).toEqual({ type: 'plan', q: 'มานะ', when: 'วันนี้', time: '14:00' })
  })
  it('LAMI ตั้งเตือน → บันทึกเป็นงานของคนสั่ง', async () => {
    const [c] = parseLamiCommand('เตือนพรุ่งนี้ 9 โมง ส่งเอกสาร', [], T)
    expect(c.kind).toBe('remind')
    const rows = []
    const msg = await runLamiCommand(c, { me: 'วิภา', companyId: 'a', db: { createDoc: async (col, d) => rows.push([col, d]) } })
    expect(rows[0][0]).toBe('tasks'); expect(rows[0][1]).toMatchObject({ title: 'ส่งเอกสาร', dueDate: '2026-12-25', time: '09:00', assignedTo: 'วิภา', status: 'todo', companyId: 'a' })
    expect(msg).toContain('09:00')
  })
  it('ปิดงานด้วยชื่อ เฉพาะงานของตัวเอง', () => {
    expect(parseTaskDone('งานเสร็จ สั่งฟิล์ม')).toBe('สั่งฟิล์ม')
    expect(parseTaskDone('งานเสร็จหรือยัง')).toBe('')
    const rows = [{ id: 1, title: 'สั่งฟิล์มรถ', assignedTo: 'วิภา', status: 'todo' }, { id: 2, title: 'สั่งฟิล์ม', assignedTo: 'มานะ', status: 'todo' }, { id: 3, title: 'สั่งฟิล์ม', assignedTo: 'วิภา', status: 'done' }]
    expect(openTasksLike(rows, 'สั่งฟิล์ม', 'วิภา').map(x => x.id)).toEqual([1])
  })
  it('ขึ้นข้อความเช้า และแถบเตือนก่อนเวลา', () => {
    const t = { id: 'x', ...remindTask({ title: 'ส่งเอกสาร', date: T, time: '11:00' }, 'วิภา') }
    expect(morningTasks([t], { today: T, name: 'วิภา' })).toMatchObject({ due: true, text: expect.stringContaining('ส่งเอกสาร (11:00 น.) — วันนี้') })
    expect(morningTasks([{ ...t, dueDate: '2026-12-01' }], { today: T, name: 'วิภา' })).toEqual({ text: '', due: false })
    expect(myTimedItems({ tasks: [t] }, { today: T, me: 'วิภา' })[0]).toMatchObject({ time: '11:00', name: 'ส่งเอกสาร', nav: '/tasks' })
  })
})
describe('v1.0.2927 เวลานัดติดกับวัน และชื่อที่ขึ้นต้นด้วย มา', () => {
  it('บ่าย 2 ติดกับวัน', () => {
    expect(extractThaiTime('มานะวันนี้บ่าย 2')).toEqual({ time: '14:00', text: 'มานะวันนี้' })
    expect(parseLineCommand('นัดสมชายศุกร์นี้บ่าย 2')).toEqual({ type: 'plan', q: 'สมชาย', when: 'ศุกร์นี้', time: '14:00' })
  })
  it('นัดโทรมาลี = นัด ไม่ใช่ติดต่อแล้ว', () => {
    const c = [{ id: 'm', firstName: 'มาลี', phone: '0811111111' }]
    expect(parseLamiCommand('นัดโทรมาลีวันนี้บ่าย 2', c, T)[0]).toMatchObject({ kind: 'fu', dueDate: T, time: '14:00' })
    expect(parseLamiCommand('มาลีโทรมาถามราคา S07', c, T)[0].kind).toBe('log')
    expect(parseLineCommand('โทรมานะแล้ว')).toMatchObject({ type: 'touch', q: 'มานะ' })
  })
  it('คำถามใหม่', () => {
    expect(custAsk('มาลีเงียบไปกี่วันแล้ว')).toEqual({ who: 'มาลี', topic: 'last' })
    expect(custAsk('มาลีคุยกับใครอยู่')).toEqual({ who: 'มาลี', topic: 'seller' })
    expect(custAsk('รถของมาลีสีอะไร')).toEqual({ who: 'มาลี', topic: 'car' })
    expect(normalizeQuery('ลูกค้าขอสเปค S05')).toBe('สเปค S05')
  })
})
