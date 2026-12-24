import { describe, it, expect } from 'vitest'
import { parseLineCommand } from '../../workers/daily-report.js'
import { parseLamiCommand } from './lamiCommands.js'
import { visitNoBookAnswer, shopLookAsk } from './shopLook.js'
import { storyTip } from './storyTips.js'

const today = '2026-12-24'
describe('v1.0.2973 พิมพ์แบบเซลส์จริง', () => {
  it('LINE เข้าใจประโยคเต็ม', () => {
    expect(parseLineCommand('พี่มาลีโอนจองมาแล้ว 5000 เดี๋ยวส่งสลิป').type).toBe('note')
    expect(parseLineCommand('มาลีดาวน์ครบแล้ว')).toMatchObject({ type: 'note' })
    expect(parseLineCommand('TTB ขอสเตทเมนท์มาลีเพิ่ม')).toMatchObject({ type: 'note' })
    expect(parseLineCommand('มาลีขอเลื่อนรับรถเป็นวันที่ 5')).toMatchObject({ type: 'dlvset', q: 'มาลี' })
    expect(parseLineCommand('ฝากตามมาลีให้หน่อย วันนี้ไม่ว่าง')).toMatchObject({ type: 'urgent', boss: true })
    expect(parseLineCommand('รถเข้าอาทิตย์นี้มีอะไร')).toEqual(parseLineCommand('รถเข้าอาทิตย์นี้'))
    expect(parseLineCommand('เหลืออะไรต้องทำกับมาลี')).toEqual(parseLineCommand('มาลีค้างอะไร'))
    expect(parseLineCommand('ทักมาลีไปแล้วยังไม่ตอบ')).toEqual(parseLineCommand('ทักแล้ว มาลี ยังไม่ตอบ'))
  })
  it('LAMI ลงวันส่งมอบใหม่ในใบจอง (มีใบจอง) / จดไว้ (ยังไม่มี)', () => {
    const c = [{ id: '1', firstName: 'มาลี', phone: '0800000000', bookingId: 'b' }]
    expect(parseLamiCommand('เลื่อนส่งมอบมาลีเป็น วันที่ 5', c, today)[0]).toMatchObject({ kind: 'deliv', dueDate: '2027-01-05' })
    expect(parseLamiCommand('เลื่อนส่งมอบมาลีไป 5/1', [{ ...c[0], bookingId: null }], today)[0]?.kind).toBe('note')
  })
  it('มาดูรถแล้วยังไม่จอง รวมทุกทาง ไม่ซ้ำคน', () => {
    expect(shopLookAsk('ใครดูรถแล้วยังไม่จอง')).toEqual({ kind: 'visitnobook' })
    expect(shopLookAsk('ใครทดลองขับแล้วยังไม่จอง')).toBeNull()
    const r = visitNoBookAnswer({
      walkIns: [{ name: 'มาลี', phone: '0811111111', visitTime: '2026-12-20T10:00', interest: 'hot', interestedIn: 'S07' }, { name: 'จองแล้ว', phone: '0822222222', visitTime: '2026-12-20T10:00' }],
      appointments: [{ customerName: 'มาลี', phone: '0811111111', date: '2026-12-10', status: 'arrived' }, { customerName: 'ไม่มา', phone: '0833333333', date: '2026-12-10', status: 'noshow' }],
      drives: [{ customerName: 'เอก', phone: '0844444444', date: '2026-12-11', status: 'done' }], bookings: [{ phone: '0822222222', custName: 'จองแล้ว', status: 'รอส่งมอบ' }],
    }, { today })
    expect(r.n).toBe(2)
    expect(r.text).toContain('มาดูรถแล้วยังไม่จอง'); expect(r.text).not.toContain('ไม่มา ·')
  })
  it('คำแนะนำหลังจด', () => {
    const t = x => storyTip(x, { first: 'มาลี', model: 'S07' })
    expect(t('โอนจองมาแล้ว 5000 เดี๋ยวส่งสลิป')).toContain('สลิป')
    expect(t('ยังไม่โอนส่วนที่เหลือ')).toContain('มาลีต้องจ่ายอีกเท่าไหร่')
    expect(t('ได้รถแล้วชอบมาก')).toContain('ขอรีวิว มาลี')
    expect(t('TTBขอสเตทเมนท์เพิ่ม')).toContain('เอกสารไฟแนนซ์ มาลี')
  })
})
