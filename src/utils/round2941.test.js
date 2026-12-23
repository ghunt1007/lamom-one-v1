import { describe, it, expect } from 'vitest'
import { dutyAsk, dutyAnswer } from './dutyAsk.js'
import { DOC_LINKS } from './docLinks.js'
import { LINK_SAMPLES } from './docLinks.samples.js'
import { storyTip } from './storyTips.js'
import { parseLineCommand } from '../../workers/daily-report.js'

const T = '2026-12-24' // พฤหัส
describe('ถามเวร/แผนโพสต์/เป้า/ประชุม/เงินเข้า', () => {
  it('จับคำถาม ไม่แย่งเรื่องอื่น', () => {
    expect(dutyAsk('พรุ่งนี้ใครเข้าเวร')).toEqual({ m: 'shift', day: { add: 1 } })
    expect(dutyAsk('วันเสาร์นี้ใครเข้าเวร')).toEqual({ m: 'shift', day: { wd: 6 } })
    expect(dutyAsk('วันนี้ต้องโพสต์อะไร')).toEqual({ m: 'post', day: { add: 0 } })
    expect(dutyAsk('เป้าเดือนหน้ากี่คัน')).toEqual({ m: 'target' })
    expect(dutyAsk('งานจากประชุมค้างอะไร')).toEqual({ m: 'meet' })
    expect(dutyAsk('เงินเข้าบัญชีที่ยังไม่รู้ว่าของใคร')).toEqual({ m: 'bankin' })
    for (const q of ['ใครอยู่บูธพรุ่งนี้', 'เขียนโพสต์ S07', 'เป้าเดือนนี้กี่คัน', 'มานะโอนเงินเข้าแล้ว', 'พรุ่งนี้ส่งมอบใครบ้าง', 'ประชุมล่าสุดสรุปว่าอะไร']) expect(dutyAsk(q), q).toBeNull()
    expect(parseLineCommand('พรุ่งนี้ใครเข้าเวร')).toMatchObject({ type: 'ops', kind: 'duty' })
    expect(parseLineCommand('เวรพรุ่งนี้')).toMatchObject({ type: 'booth' })
  })
  it('คำตอบ', () => {
    const d = { staff: [{ id: 's1', firstName: 'วิภา' }, { id: 's2', firstName: 'กมล' }], shift_schedules: [{ staffId: 's1', date: '2026-12-26', shift: 'morning' }, { staffId: 's2', date: '2026-12-26', shift: 'off' }],
      content_calendar: [{ title: 'S07 ชาร์จบ้าน', type: 'reel', platforms: ['tiktok'], publishDate: T, status: 'planned', time: '18:00' }, { title: 'ลงแล้ว', publishDate: T, status: 'published' }, { title: 'ค้าง', publishDate: '2026-12-22', status: 'planned' }],
      sales_budgets: [{ year: 2027, units: [8, 9] }], sales_targets: [{ id: '2027-01', targets: { วิภา: 5 } }],
      tasks: [{ title: '📌 โทรตาม S05', desc: 'จากประชุม: เช้า', assignedTo: 'กมล', dueDate: '2026-12-23', status: 'todo' }, { title: 'อื่น', desc: '', status: 'todo' }],
      bank_transactions: [{ date: T, amount: 5000, desc: 'โอน' }, { date: T, amount: 900, matched: 'x' }, { date: T, amount: -50 }] }
    expect(dutyAnswer(dutyAsk('เสาร์นี้ใครเข้าเวร'), d, T).text).toMatch(/เสาร์ 26\/12\/2569\n• เช้า: วิภา\n• หยุด: กมล/)
    const p = dutyAnswer({ m: 'post', day: { add: 0 } }, d, T); expect(p.n).toBe(1); expect(p.text).toContain('18:00 น.'); expect(p.text).toContain('เลยวันแล้วยังไม่ลง 1'); expect(p.text).not.toContain('ลงแล้ว (')
    expect(dutyAnswer({ m: 'target' }, d, T).text).toMatch(/มกราคม 2570: 8 คัน[\s\S]*ยังขาดอีก 3/)
    expect(dutyAnswer({ m: 'meet' }, d, T)).toMatchObject({ n: 1 }); expect(dutyAnswer({ m: 'meet' }, d, T).text).toContain('🔴 เลยกำหนด')
    expect(dutyAnswer({ m: 'bankin' }, d, T)).toMatchObject({ n: 1 })
  })
})
describe('แผนคอนเทนต์', () => {
  const L = DOC_LINKS.content_plan, rows = L.clean([...LINK_SAMPLES.content_plan, { title: 'ไม่มีวัน' }])
  it('ลงปฏิทินคอนเทนต์', () => {
    expect(rows[0]).toMatchObject({ date: '2026-12-28', type: 'reel', platforms: ['tiktok', 'facebook'], tags: ['S07'] })
    expect(L.data(rows[0], { today: T })).toMatchObject({ status: 'planned', publishDate: '2026-12-28', author: 'วิภา' })
    expect(L.block(rows[2], {})).toContain('ไม่เห็นวันที่'); expect(L.same(rows[1], { publishDate: '2027-01-01', title: 'สวัสดีปีใหม่' })).toBe(true)
  })
})
describe('ประโยคเซลส์', () => {
  it('ขั้นต่อไปตรงเรื่อง', () => {
    expect(storyTip('เครดิตไม่ผ่าน ทำไงดี', { first: 'มานะ', model: 'S07' })).toContain('ยื่นไฟแนนซ์ มานะ')
    expect(storyTip('ขอใบเสร็จ', { first: 'มานะ' })).toContain('แจ้งการเงิน มานะ ขอใบเสร็จ')
    expect(storyTip('ขอเพิ่มฟิล์ม 5000', { first: 'มานะ' })).toContain('แจ้งผู้จัดการ มานะ ขอเพิ่มฟิล์ม 5000')
    expect(storyTip('ยังไม่ได้ส่งทะเบียนบ้าน', { first: 'มานะ' })).not.toContain('🪪')
  })
  it('LINE', () => {
    expect(parseLineCommand('เลขเครื่องมานะ')).toMatchObject({ type: 'find', q: 'มานะ', ask: 'vin' })
    expect(parseLineCommand('ป้ายแดงมานะคืนหรือยัง')).toMatchObject({ type: 'find', q: 'มานะ', ask: 'plate' })
    expect(parseLineCommand('รถพร้อมส่งสีขาวมีไหม')).toMatchObject({ type: 'stock', q: 'สีขาว' })
  })
})
