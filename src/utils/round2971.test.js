import { describe, it, expect } from 'vitest'
import { storyTip } from './storyTips.js'
import { chatWorryLines } from './chatWorry.js'
import { parseDocReply } from './docReader.js'
import { docReadReply } from '../../workers/lineDoc.js'
import { getVehicles } from '../data/vehicleDatabase.js'
import { parseLineCommand } from '../../workers/daily-report.js'

const tip = x => storyTip(x, { first: 'มาลี', model: 'S07' })
describe('v1.0.2971 เล่าเรื่องลูกค้า → ขั้นต่อไปตรงเรื่อง', () => {
  it('คำแนะนำตรงเรื่อง', () => {
    for (const [x, want] of [
      ['ขอราคาสุดท้าย', 'ขอส่วนลด'], ['ขอสเปครถ', 'สเปค S07'], ['ซื้อในนามบริษัท', 'หนังสือรับรองบริษัท'], ['ให้แม่กู้แทน', 'คนที่จะกู้'], ['หาคนค้ำไม่ได้', 'เพิ่มดาวน์'],
      ['ใช้ City ปี 2018 อยู่', 'มาลีมีรถเทิร์น City 2018'], ['อยากขายรถเก่า', 'เล่มทะเบียน'], ['จะเอารถก่อนปีใหม่', 'หารถให้มาลี'], ['ไม่มีสลิปเงินเดือน', 'ใช้อะไรแทน'], ['เพิ่งเปลี่ยนงาน', 'อายุงาน'],
      ['อายุ 19', 'ผู้ปกครอง'], ['อายุ 65', 'จำกัดอายุ'], ['เป็นคนต่างชาติ', 'พาสปอร์ต'], ['อยู่ต่างจังหวัด', 'ที่อยู่'], ['อยากได้เลขทะเบียนสวย', 'แจ้งทะเบียน มาลี'], ['จะจ่ายผ่านบัตรเครดิต', 'แจ้งการเงิน มาลี'], ['ขอจอง 2000', 'ขั้นต่ำ'],
    ]) expect(tip(x), x).toContain(want)
    expect(tip('อายุ 40')).toBe('')
    expect(tip('ขายรถเก่าไปแล้ว')).not.toContain('เปิดรายการรถเทิร์นให้ · หรือพิมพ์')
  })
  it('คำสั่งที่แนะนำ ใช้ได้จริง', () => {
    expect(parseLineCommand('มาลีมีรถเทิร์น City 2018')).toMatchObject({ type: 'tradeinadd', q: 'มาลี', year: 2018 })
    expect(parseLineCommand('แจ้งทะเบียน มาลี อยากได้เลขสวย')).toMatchObject({ dept: 'registration', who: 'มาลี' })
    expect(parseLineCommand('หารถให้มาลี')).toMatchObject({ ask: 'match', q: 'มาลี' })
  })
  it('ประโยคที่เคยเข้าใจผิด', () => {
    expect(parseLineCommand('มาลีไม่มาแล้ว')).toEqual({ type: 'note', words: ['มาลี', 'ไม่มาแล้ว'] })
    expect(parseLineCommand('มาลีรับเงินเดือนเป็นเงินสด').type).toBe('note')
    expect(parseLineCommand('มาลีขอลองขับที่บ้าน').type).toBe('note')
    expect(parseLineCommand('นัดเซ็นสัญญามาลีวันจันทร์ 10 โมง')).toMatchObject({ type: 'tdbook', q: 'มาลี', time: '10:00' })
    expect(parseLineCommand('เงินจองขั้นต่ำเท่าไหร่').kind).not.toBe('deposits')
    expect(parseLineCommand('เงินจองที่ร้านถืออยู่เท่าไหร่').kind).toBe('deposits')
  })
  it('แคปแชต → ตอบข้อกังวลทีละข้อ จากสเปคจริง', () => {
    const chat = { model: 'S07', objections: ['กลัวแบตเสื่อม', 'ขอปรึกษาแฟนก่อน', 'ประกันแพง', 'รอรถนาน'], questions: [] }
    const w = chatWorryLines(chat, { name: 'มาลี ใจดี', vehicles: getVehicles() })
    expect(w).toHaveLength(3)
    expect(w[0]).toContain('แบต')
    expect(w[1]).toContain('ออกใบเสนอ มาลี S07')
    expect(w[2]).toContain('เบี้ย S07')
    // ยังไม่รู้ว่าเป็นใคร → ไม่แนะนำคำสั่งที่ต้องมีชื่อ
    for (const x of chatWorryLines(chat, { vehicles: getVehicles() })) expect(x).not.toMatch(/(?:ออกใบเสนอ|นัดทดลองขับ|หารถให้)\s*ลูกค้า/)
    expect(chatWorryLines(null)).toEqual([])
    const t = chatWorryLines(chat, { name: 'มาลี', vehicles: getVehicles() })
    expect(t.length).toBe(3)
    const r = parseDocReply(JSON.stringify({ category: 'chat_capture', title: 't', summary: 's', customer: { name: 'มาลี' }, chat }))
    expect(docReadReply(r, { code: 'AB12', catalog: getVehicles() }).text).toContain('🧭 ตอบข้อกังวลได้เลย')
  })
  it('ประกันแพง ไม่ใช่การขอลดราคารถ', () => {
    expect(tip('ว่าประกันแพง')).toContain('เบี้ย S07')
    expect(tip('ว่าศูนย์ไกล')).toContain('ศูนย์บริการ')
    expect(tip('แพงไป')).toContain('โปร S07')
  })
})
