// (v1.0.3154) LINE คำถามเจ้าของร้านที่เคยตอบไม่ได้
import { describe, it, expect } from 'vitest'
import { parseLineCommand } from './daily-report.js'
import { LINE_OPS } from './lineOps.js'

describe('v1.0.3154 LINE คำถามเจ้าของร้าน', () => {
  it('คำร้องเรียนเดือนนี้ = รายการร้องเรียน (ไม่ใช่เล่าเรื่องลูกค้าชื่อ "คำ")', () => {
    expect(parseLineCommand('คำร้องเรียนเดือนนี้')).toMatchObject({ type: 'ops', kind: 'complaint' })
  })
  it('มูลค่าสต็อก', () => {
    expect(parseLineCommand('มูลค่าสต็อกทั้งหมด')).toEqual({ type: 'stockaged', value: true })
    expect(parseLineCommand('สต็อกรวมเป็นเงินเท่าไหร่')).toEqual({ type: 'stockaged', value: true })
  })
  it('ใครมาสายบ่อยสุด = เจ้าของดูได้', () => {
    expect(parseLineCommand('ใครมาสายบ่อยสุด')).toMatchObject({ type: 'ops', kind: 'latemonth' })
    expect(LINE_OPS.latemonth.ownerOnly).toBe(true)
    expect(LINE_OPS.latemonth.run({ attendance: [] }, {}, '2026-12-26').text).toContain('ยังไม่มีข้อมูลลงเวลา')
  })
  it('ดอกเบี้ยฟลอร์แพลน ≠ เรทไฟแนนซ์', () => {
    expect(parseLineCommand('ดอกเบี้ยฟลอร์แพลนเดือนนี้')).toMatchObject({ type: 'ops', kind: 'floorplan' })
    expect(parseLineCommand('ดอกเบี้ยถูกสุด')).toMatchObject({ type: 'rates' })
  })
})

describe('v1.0.3155 LINE การตลาด', () => {
  it('แคมเปญที่ใช้อยู่ตอนนี้ = โปรทั้งหมด', () => {
    expect(parseLineCommand('แคมเปญที่ใช้อยู่ตอนนี้')).toEqual({ type: 'promo', q: '' })
    expect(parseLineCommand('โปรตอนนี้')).toEqual({ type: 'promo', q: '' })
  })
  it('งบการตลาด ไม่ใช่ชื่อลูกค้า', () => {
    expect(parseLineCommand('งบการตลาดเหลือเท่าไหร่').type).not.toBe('find')
  })
})

describe('v1.0.3156 LINE คำถาม HR', () => {
  it('พนักงานทั้งหมดกี่คน = จำนวนพนักงาน (ไม่ใช่การลงเวลา)', () => {
    expect(parseLineCommand('พนักงานทั้งหมดกี่คน')).toMatchObject({ type: 'ops', kind: 'staffcount' })
    expect(LINE_OPS.staffcount.ownerOnly).toBe(true)
    expect(LINE_OPS.staffcount.run({ staff: [{ firstName: 'เอ', position: 'เซลส์' }] }, {}, '2026-12-26').text).toContain('1 คน')
  })
  it('ใบเตือน', () => {
    expect(parseLineCommand('ใบเตือนพนักงาน')).toMatchObject({ type: 'ops', kind: 'warnings' })
    expect(LINE_OPS.warnings.ownerOnly).toBe(true)
  })
  it('โบนัส/ประกันสังคมเดือนนี้', () => {
    expect(parseLineCommand('ใครได้โบนัสเดือนนี้')).toMatchObject({ type: 'ops', kind: 'payroll', spec: { focus: 'bonus' } })
    expect(parseLineCommand('ประกันสังคมเดือนนี้')).toMatchObject({ type: 'ops', kind: 'payroll', spec: { focus: 'sso' } })
  })
})

describe('v1.0.3157 LINE ศูนย์บริการ/บัญชี', () => {
  it('งานซ่อมค้าง / ไม่กลับมาเข้าศูนย์ / ค่าแรงช่าง', () => {
    expect(parseLineCommand('งานซ่อมที่ยังไม่เสร็จ')).toMatchObject({ type: 'ops', kind: 'service', spec: { slow: true } })
    expect(parseLineCommand('ลูกค้าที่ไม่กลับมาเข้าศูนย์')).toMatchObject({ type: 'ops', kind: 'noservice' })
    expect(parseLineCommand('ค่าแรงช่างเดือนนี้')).toMatchObject({ type: 'ops', kind: 'servicerev' })
    expect(parseLineCommand('งานซ่อม')).toEqual({ type: 'jobs' })
  })
  it('ใบเบิกค้าง = รออนุมัติ · ค้างรับไฟแนนซ์', () => {
    expect(parseLineCommand('ใบเบิกที่ยังไม่จ่าย')).toEqual({ type: 'discpending', all: true })
    expect(parseLineCommand('ใครเบิกเงินยังไม่เคลียร์')).toEqual({ type: 'discpending', all: true })
    expect(parseLineCommand('ส่วนลดที่รออนุมัติ')).toEqual({ type: 'discpending' })
    expect(parseLineCommand('ยอดค้างรับจากไฟแนนซ์')).toEqual({ type: 'finpay' })
  })
})

describe('v1.0.3159 LINE หัวหน้าทีม', () => {
  it('ยอดของเซลส์รายคน', () => {
    expect(parseLineCommand('สมชายเดือนนี้ขายได้กี่คัน')).toMatchObject({ type: 'sellerbrief', what: 'stats', who: 'สมชาย' })
    expect(parseLineCommand('ยอดสมชายเดือนนี้')).toMatchObject({ type: 'sellerbrief', who: 'สมชาย' })
    expect(parseLineCommand('เดือนนี้ขายได้กี่คัน')).toEqual({ type: 'mystats' })
    expect(parseLineCommand('ทีมขายได้กี่คัน')).toEqual({ type: 'mystats' })
  })
  it('เซลส์คนไหนดูแลลูกค้าเยอะสุด ไม่ใช่ค้นชื่อลูกค้า', () => {
    expect(parseLineCommand('เซลส์คนไหนดูแลลูกค้าเยอะสุด')).toMatchObject({ type: 'ops', kind: 'custbyseller' })
    expect(parseLineCommand('ใครดูแลมาลี')).toEqual({ type: 'find', q: 'มาลี' })
  })
})

describe('v1.0.3160 LINE พิมพ์เร็ว', () => {
  it('แก้คำแล้วแยกคำสั่งใหม่', () => {
    expect(parseLineCommand('ยอดวันนี้เปนไง')).toEqual({ type: 'report' })
    expect(parseLineCommand('นัดพรุ่งนี้มีไรบ้าง')).toMatchObject({ type: 'ops', kind: 'apptday' })
    expect(parseLineCommand('how many cars sold this month')).toEqual({ type: 'mystats' })
  })
})

describe('v1.0.3161 LINE พิมพ์เร็ว 2', () => {
  it('เบอร์Xอะไร / ขอรายชื่อ… / ลูกค้าที่ยังไม่จอง', () => {
    expect(parseLineCommand('เบอร์มาลีอะไร')).toEqual({ type: 'find', q: 'มาลี' })
    expect(parseLineCommand('ขอรายชื่อลูกค้าที่รอไฟแนนซ์')).toEqual({ type: 'finwait' })
    expect(parseLineCommand('ลูกค้าที่ยังไม่จอง')).toMatchObject({ type: 'ops', kind: 'hotlist' })
  })
})

describe('v1.0.3162 LINE ปฏิทิน', () => {
  it('ไม่เข้าใจ → ลองคำที่ LAMI แปลง (อ่านอย่างเดียว)', () => {
    expect(parseLineCommand('ปฏิทินพรุ่งนี้มีอะไร')).toEqual({ type: 'tomorrow' })
    expect(parseLineCommand('นัดส่งมอบสัปดาห์หน้า')).toMatchObject({ type: 'ops', kind: 'delivery', spec: { day: 'nextweek' } })
    expect(parseLineCommand('สวัสดี')).toEqual({ type: 'none' })
  })
})

describe('v1.0.3163 LINE ข้อมูล/ทะเบียน', () => {
  it('เบอร์ซ้ำ / เล่มทะเบียน / สำเนาบัตร', () => {
    expect(parseLineCommand('ลูกค้าเบอร์ซ้ำ')).toMatchObject({ type: 'ops', kind: 'dup' })
    expect(parseLineCommand('เล่มทะเบียนที่ยังไม่ได้รับ')).toMatchObject({ type: 'plate' })
    expect(parseLineCommand('สำเนาบัตรประชาชนมาลีมีหรือยัง')).toEqual({ type: 'findocsgot', q: 'มาลี', ask: true })
    expect(parseLineCommand('มาลีไม่รับสาย')).toEqual({ type: 'noanswer', q: 'มาลี' })
  })
})

describe('v1.0.3164 LINE เทียบลีด', () => {
  it('ลีดเดือนนี้มากกว่าเดือนก่อนไหม', () => {
    expect(parseLineCommand('ลีดเดือนนี้มากกว่าเดือนก่อนไหม')).toMatchObject({ type: 'ops', kind: 'newcust', spec: { compare: true } })
    expect(LINE_OPS.newcust.run({ customers: [{ createdAt: '2026-12-02' }] }, { period: 'month', compare: true }, '2026-12-26').text).toContain('เดือนนี้ 1 คน')
  })
})

describe('v1.0.3165 LINE ไฟแนนซ์', () => {
  it('ไม่ผ่านเดือนนี้ / อัตราอนุมัติ', () => {
    expect(parseLineCommand('ไฟแนนซ์ไม่ผ่านเดือนนี้')).toEqual({ type: 'finfail' })
    expect(parseLineCommand('อัตราอนุมัติไฟแนนซ์')).toMatchObject({ type: 'ops', kind: 'finbank' })
  })
})

describe('v1.0.3166 LINE คู่แข่ง', () => {
  it('ไม่ค้นลูกค้าชื่อคู่แข่ง', () => {
    expect(parseLineCommand('คู่แข่งหลักคือใคร')).toMatchObject({ type: 'ops', kind: 'rivalbrands' })
    expect(parseLineCommand('ร้านอื่นให้ส่วนลดเท่าไหร่')).toMatchObject({ type: 'ops', kind: 'rivalbrands' })
  })
})

describe('v1.0.3166 LINE ส่งมอบ', () => {
  it('รีวิว/ฟิล์ม/ของเซลส์', () => {
    expect(parseLineCommand('ส่งมอบแล้วยังไม่ได้ขอรีวิว')).toMatchObject({ type: 'ops', kind: 'csat' })
    expect(parseLineCommand('รถติดฟิล์มเสร็จหรือยัง')).toMatchObject({ type: 'ops', kind: 'giftprep' })
    expect(parseLineCommand('ส่งมอบเดือนนี้ของสมชาย')).toMatchObject({ type: 'sellerbrief', who: 'สมชาย' })
  })
})

describe('v1.0.3168 LINE คำขอรออนุมัติ', () => {
  it('ไม่ค้นลูกค้า', () => {
    expect(parseLineCommand('คำขอที่รอฉันอนุมัติ')).toEqual({ type: 'discpending', all: true })
    expect(parseLineCommand('ใครทำ OT เยอะสุดเดือนนี้')).toMatchObject({ type: 'otsum' })
  })
})

describe('v1.0.3169 LINE ลีด', () => {
  it('ลีดใหม่วันนี้ / ไม่มีเบอร์ / ไม่รับสาย', () => {
    expect(parseLineCommand('ลีดวันนี้กี่คน')).toMatchObject({ type: 'ops', kind: 'newcust' })
    expect(parseLineCommand('ลีดที่ไม่มีเบอร์')).toMatchObject({ type: 'ops', kind: 'nophone' })
    expect(parseLineCommand('ลีดที่ไม่รับสาย')).toMatchObject({ type: 'ops', kind: 'noanswer' })
    expect(parseLineCommand('ลีดใหม่ สมชาย 0812345678').type).not.toBe('ops')
  })
})

describe('v1.0.3170 LINE นัดทดลองขับพรุ่งนี้', () => {
  it('ดูรายการ ไม่ใช่นัดลูกค้าชื่อ "ทด"', () => {
    expect(parseLineCommand('นัดทดลองขับพรุ่งนี้')).toEqual({ type: 'testdrive', day: 'tomorrow' })
    expect(parseLineCommand('นัดทดลองขับ วิภา พรุ่งนี้ 10 โมง')).toMatchObject({ type: 'tdbook', q: 'วิภา' })
  })
})

describe('v1.0.3171 LINE นัดโชว์รูม/ทดลองขับ ไม่มีชื่อลูกค้า', () => {
  it('ถามรายการ ไม่ใช่สร้างนัดให้ "เข้า"/"ทด"', () => {
    expect(parseLineCommand('นัดเข้าโชว์รูมพรุ่งนี้')).toMatchObject({ type: 'ops', kind: 'showroom' })
    expect(parseLineCommand('นัดดูรถสัปดาห์นี้')).toMatchObject({ type: 'ops', kind: 'showroom' })
    expect(parseLineCommand('นัดทดลองขับสัปดาห์หน้า').type).not.toBe('tdbook')
    expect(parseLineCommand('นัดเข้าโชว์รูม วิภา พรุ่งนี้')).toMatchObject({ type: 'tdbook', q: 'วิภา', kind: 'show' })
    expect(parseLineCommand('นัดทดลองขับวิภาพรุ่งนี้')).toMatchObject({ type: 'tdbook', q: 'วิภา' })
  })
})

describe('v1.0.3172 LINE คำถามที่ขึ้นต้นด้วยคำสั่ง', () => {
  it('ไม่กลายเป็นคำสั่งกับลูกค้าชื่อแปลก', () => {
    expect(parseLineCommand('ตามใบเสนอวันนี้')).toMatchObject({ type: 'quote', spec: { focus: 'waiting' } })
    expect(parseLineCommand('ยกเลิกนัดวันนี้มีใคร').type).not.toBe('apptchange')
    expect(parseLineCommand('ทดลองขับเสร็จวันนี้')).toEqual({ type: 'testdrive', day: 'today' })
    expect(parseLineCommand('ยกเลิกนัด วิภา')).toMatchObject({ type: 'apptchange', q: 'วิภา' })
    expect(parseLineCommand('ตามวิภาพรุ่งนี้')).toMatchObject({ type: 'plan', q: 'วิภา' })
  })
})

describe('v1.0.3173 LINE คำถามไม่กลายเป็นคำสั่ง (ชุด 2)', () => {
  it('ใบลา/ไม่รับสาย/ถอนจอง/นัด/โปร', () => {
    expect(parseLineCommand('ขอลาวันนี้มีใคร').type).not.toBe('leavereq')
    expect(parseLineCommand('ขอลาป่วยพรุ่งนี้ ไม่สบาย')).toMatchObject({ type: 'leavereq', leaveType: 'sick' })
    expect(parseLineCommand('โทรแล้วไม่รับ').type).not.toBe('noanswer')
    expect(parseLineCommand('วิภาไม่รับสาย')).toMatchObject({ type: 'noanswer', q: 'วิภา' })
    expect(parseLineCommand('ยกเลิกจองวันนี้')).toMatchObject({ type: 'ops', kind: 'withdrawn' })
    expect(parseLineCommand('มาลียกเลิกจอง')).toMatchObject({ type: 'withdrawlink', q: 'มาลี' })
    expect(parseLineCommand('นัดใหม่วันนี้').type).not.toBe('plan')
    expect(parseLineCommand('ทักไลน์วันนี้').type).not.toBe('plan')
    expect(parseLineCommand('ส่งโปรวันนี้').type).not.toBe('promocust')
    expect(parseLineCommand('ส่งโปรให้มาลี')).toMatchObject({ type: 'promocust', q: 'มาลี' })
  })
})

describe('v1.0.3174 LINE คำสั่งบันทึกที่ไม่มีชื่อจริง = ไม่ทำอะไร', () => {
  it('คำถาม/คำรวม แทนชื่อ', () => {
    for (const q of ['ขอลาวันนี้กี่ราย', 'ขอลาพรุ่งนี้ยัง', 'เตือนพรุ่งนี้ยัง', 'ส่งใบเสนอวันนี้แล้ว', 'ยื่นไฟแนนซ์เดือนนี้', 'ทีมเลื่อนนัดพรุ่งนี้', 'เซลส์โทรแล้ว', 'ลีดที่เทิร์นแล้ว', 'ส่งมอบวันนี้ยัง'])
      expect(parseLineCommand(q).type, q).toMatch(/^(?:none|ops)$/) // (v1.0.3196) ไม่บันทึก — ตอบเป็นคำถามได้ถ้าเข้าใจ
  })
  it('คำสั่งจริงยังทำงาน', () => {
    expect(parseLineCommand('ขอลาพรุ่งนี้')).toMatchObject({ type: 'leavereq' })
    expect(parseLineCommand('วิภาเลื่อนนัดพรุ่งนี้')).toMatchObject({ type: 'apptchange', q: 'วิภา' })
    expect(parseLineCommand('มาลีโทรแล้ว')).toMatchObject({ type: 'touch', q: 'มาลี' })
    expect(parseLineCommand('มาลีมาแล้ว')).toMatchObject({ type: 'apptarrive', q: 'มาลี' })
  })
})

describe('v1.0.3176 LINE "…แล้วยัง" = คำถาม', () => {
  it('ไม่บันทึก', () => {
    for (const q of ['มาลีโทรแล้วยัง', 'มาลีโทรแล้วหรือยัง', 'ยกเลิกจองมาลีแล้วยัง']) expect(['none', 'find'], q).toContain(parseLineCommand(q).type)
    expect(parseLineCommand('มาลีโทรแล้วยัง')).toMatchObject({ type: 'find', q: 'มาลี', ask: 'last' })
    expect(parseLineCommand('มาลีโทรแล้ว')).toMatchObject({ type: 'touch', q: 'มาลี' })
  })
})

describe('v1.0.3177 LINE ถามท้ายแบบอื่น', () => {
  it('ไม่บันทึก', () => {
    for (const q of ['มาลีจองแล้วเหรอ', 'มาลีโทรแล้วเมื่อไหร่', 'มาลีไม่รับสายรึเปล่า', 'มาลีมาแล้วหรอ']) expect(['none', 'find'], q).toContain(parseLineCommand(q).type)
    expect(parseLineCommand('มาลีไม่รับสาย')).toMatchObject({ type: 'noanswer', q: 'มาลี' })
  })
})

describe('v1.0.3178 LINE โทรแล้วอะไร / เทิร์นรถยัง', () => {
  it('ไม่บันทึก', () => {
    for (const q of ['มาลีโทรแล้วอะไร', 'มาลีโทรแล้วยังไง', 'มาลีเทิร์นรถยัง']) expect(parseLineCommand(q).type, q).not.toMatch(/touch|tradeinadd/)
    expect(parseLineCommand('มาลีโทรแล้ว สนใจ S07')).toMatchObject({ type: 'touch', q: 'มาลี' })
  })
  it('v1.0.3183 ร่างข้อความแจ้งรถมาถึง / ลูกค้าบอกว่าซื้อที่อื่นแล้ว → draft', () => {
    expect(parseLineCommand('ร่างข้อความแจ้งรถมาถึงแล้ว')).toMatchObject({ type: 'draft' })
    expect(parseLineCommand('ลูกค้าบอกว่าไปซื้อที่อื่นแล้ว')).toMatchObject({ type: 'draft' })
  })
  it('v1.0.3184 ลูกค้าถามว่า/บอกว่า/ตอบลูกค้าว่า/ร่างข้อความ… ไม่กลายเป็นคำสั่งบันทึก', () => {
    for (const q of ['ลูกค้าถามว่าจองแล้ว', 'ลูกค้าบอกว่าไม่สนใจแล้ว', 'ลูกค้าบอกว่ารถมาถึงแล้ว', 'ตอบลูกค้าว่าไม่สนใจแล้ว', 'ตอบลูกค้าว่าโทรมาแล้ว', 'ร่างข้อความรอโปร', 'ช่วยร่างไลน์รถมาถึงแล้ว', 'ลูกค้าถามว่านัดทดลองขับ', 'ลูกค้าอยากรู้ว่าไปซื้อที่อื่นแล้ว']) expect(parseLineCommand(q).type, q).toBe('draft')
    expect(parseLineCommand('ลูกค้าขอจองแล้ว').type).toBe('none')
    expect(parseLineCommand('มาลีจองแล้ว')).toMatchObject({ type: 'quoteresult', q: 'มาลี' })
    expect(parseLineCommand('มาลีซื้อที่อื่นแล้ว')).toMatchObject({ type: 'lost', q: 'มาลี' })
    expect(parseLineCommand('ปิดมาลี ซื้อที่อื่นแล้ว')).toMatchObject({ type: 'lost', q: 'มาลี' })
  })
  it('v1.0.3186 มาลีถามว่า… → ร่างคำตอบ · มาลีบอกว่า… → จดที่มาลี · หัวหน้าบอกว่า… ไม่บันทึก', () => {
    for (const q of ['มาลีถามว่าจองแล้ว', 'คุณมาลีถามว่ารถมาถึงแล้ว', 'มาลีอยากรู้ว่าไม่สนใจแล้ว']) expect(parseLineCommand(q).type, q).toBe('draft')
    expect(parseLineCommand('มาลีบอกว่าจองแล้ว')).toEqual({ type: 'note', words: ['มาลี', 'บอกว่าจองแล้ว'] })
    expect(parseLineCommand('มาลี บอกว่า แพงไป')).toEqual({ type: 'note', words: ['มาลี', 'บอกว่าแพงไป'] })
    for (const q of ['หัวหน้าบอกว่าจองแล้ว', 'หัวหน้าบอกว่ามาดูรถพรุ่งนี้', 'หัวหน้าบอกว่ารถมาถึงแล้ว']) expect(parseLineCommand(q).type, q).toBe('none')
  })
  it('v1.0.3187 มาลีโทรมาว่า… → บันทึกการติดต่อ · บอกมาลีว่า… → ร่างข้อความ · ลูกค้าโทรมาว่า… ไม่บันทึก', () => {
    expect(parseLineCommand('มาลีโทรมาว่าจองแล้ว')).toEqual({ type: 'touch', q: 'มาลี', note: 'โทรมา ว่าจองแล้ว', via: 'call' })
    expect(parseLineCommand('มาลีทักมา ไม่สนใจแล้ว')).toEqual({ type: 'touch', q: 'มาลี', note: 'ทักมา ว่าไม่สนใจแล้ว', via: 'line' })
    expect(parseLineCommand('มาลีไลน์มาบอกว่าโอนมัดจำแล้ว')).toMatchObject({ type: 'touch', q: 'มาลี', via: 'line' })
    expect(parseLineCommand('มาลีแจ้งว่าจองแล้ว')).toEqual({ type: 'note', words: ['มาลี', 'แจ้งว่าจองแล้ว'] })
    for (const q of ['บอกมาลีว่าจองแล้ว', 'ฉันบอกมาลีว่ารถมาถึงแล้ว']) expect(parseLineCommand(q).type, q).toBe('draft')
    for (const q of ['ลูกค้าโทรมาว่าจองแล้ว', 'ลูกค้าทักมาว่ารถมาถึงแล้ว', 'แจ้งบัญชีว่ามาลีโอนแล้ว']) expect(parseLineCommand(q).type, q).toBe('none')
    expect(parseLineCommand('มาลีโทรมา')).toMatchObject({ type: 'touch', q: 'มาลี' })
    expect(parseLineCommand('แจ้งผู้จัดการว่ารถเสีย')).toMatchObject({ type: 'urgent' })
  })
  it('v1.0.3188 หลายคำสั่งในข้อความเดียว → ขอให้ส่งทีละข้อความ (ไม่รวมเป็นคำสั่งชื่อเพี้ยน)', () => {
    expect(parseLineCommand('นัด มาลี พรุ่งนี้ 10 โมง\nนัด สมพร ศุกร์ 14:00')).toMatchObject({ type: 'multicmd' })
    expect(parseLineCommand('มาลีจองแล้ว\nสมพรขอคิดก่อน')).toMatchObject({ type: 'multicmd' })
    expect(parseLineCommand('มาลี โทรแล้ว\nสมพร ไม่รับสาย').type).toBe('callbatch')
    expect(parseLineCommand('ขอลากิจ พรุ่งนี้\nไปธุระที่อำเภอ').type).toBe('leavereq')
    expect(parseLineCommand('นัด มาลี พรุ่งนี้ 10 โมง\nดูรถ ATTO 3').type).toBe('tdbook')
    expect(parseLineCommand('มาลี โทรแล้ว สนใจ SEAL\nนัด ศุกร์ 10 โมง').type).toBe('touch')
  })
  it('v1.0.3189 นัดวันที่แบบเดือนไทย + เวลา ทุ่ม', async () => {
    expect(parseLineCommand('นัด มาลี 28 ธ.ค. 10 โมง')).toEqual({ type: 'plan', q: 'มาลี', when: '28/12', time: '10:00' })
    expect(parseLineCommand('นัด มาลี 5 มกรา 13:00')).toEqual({ type: 'plan', q: 'มาลี', when: '5/1', time: '13:00' })
    expect(parseLineCommand('นัด มาลี พรุ่งนี้ 2 ทุ่ม')).toEqual({ type: 'plan', q: 'มาลี', when: 'พรุ่งนี้', time: '20:00' })
    const { extractThaiTime } = await import('./thaiClock.js')
    expect(extractThaiTime('สองทุ่มครึ่ง')?.time).toBe('20:30')
  })
  it('v1.0.3190 วันที่แบบเดือนไทยใช้ได้กับทุกคำสั่ง (ทดลองขับ/เลื่อน/ลา)', () => {
    expect(parseLineCommand('นัดทดลองขับ มาลี 28 ธ.ค. 10 โมง')).toMatchObject({ type: 'tdbook', q: 'มาลี', when: '28/12', time: '10:00' })
    expect(parseLineCommand('เลื่อนนัด มาลี เป็น 2 ม.ค.')).toMatchObject({ type: 'apptchange', q: 'มาลี', when: '2/1' })
    expect(parseLineCommand('ขอลาพักร้อน 2-3 ม.ค.')).toMatchObject({ type: 'leavereq', days: 2, leaveType: 'annual' })
    expect(parseLineCommand('ขอลากิจ วันที่ 5 ม.ค.')).toMatchObject({ type: 'leavereq', days: 1 })
    expect(parseLineCommand('ส่งมอบเดือน ธ.ค. กี่คัน').type).toBe('dlvmonth')
  })
  it('v1.0.3196 LINE ส่งมอบ 30 ธ.ค. มีใคร', () => {
    expect(parseLineCommand('ส่งมอบ 30 ธ.ค. มีใคร')).toMatchObject({ type: 'ops', kind: 'delivery', spec: { day: 'dom', dom: 30, mon: 12 } })
  })
})

describe('v1.0.3197 LINE คำถามที่ขึ้นต้นด้วยคำสั่ง ไม่บันทึกให้ลูกค้าชื่อ "วันที่"', () => {
  it('ไม่เป็นคำสั่งบันทึก', () => {
    for (const q of ['นัด วันที่ 30 มีใคร', 'นัด 28 ธ.ค. กี่คน', 'ส่งใบเสนอพรุ่งนี้ไหม', 'เลื่อนนัด วันที่ 30 กี่คน', 'ทีมทดลองขับวันที่ 30มีใคร', 'ขอลาวันนี้ไหม', 'จด วันที่ 30 ยัง'])
      expect(['plan', 'tdbook', 'apptchange', 'quoteresult', 'leavereq', 'note'], q).not.toContain(parseLineCommand(q).type)
  })
  it('คำสั่งจริงยังทำงาน', () => {
    expect(parseLineCommand('นัด มาลี พรุ่งนี้ 10 โมง').type).toBe('plan')
    expect(parseLineCommand('ขอลาป่วย 28 ธ.ค.').type).toBe('leavereq')
    expect(parseLineCommand('ขอลาพรุ่งนี้ได้ไหมครับ').type).toBe('leavereq')
    expect(parseLineCommand('มาลีจองแล้ว').type).toBe('quoteresult')
  })
})

describe('v1.0.3198 LINE ถามสี/รถเทิร์นของลูกค้า ไม่บันทึกค่า "ยัง"', () => {
  it('เป็นคำถาม', () => {
    expect(parseLineCommand('มาลีเลือกสียัง')).toEqual({ type: 'find', q: 'มาลี', ask: 'car' })
    expect(parseLineCommand('คุณมาลี เทิร์นหรือยัง')).toEqual({ type: 'find', q: 'มาลี', ask: 'old' })
    expect(parseLineCommand('มาลีเทิร์นได้ยัง').type).toBe('find')
  })
  it('คำสั่งจริงยังทำงาน', () => {
    expect(parseLineCommand('มาลีเลือกสีขาว').type).toBe('setpref')
    expect(parseLineCommand('มาลีเทิร์น city 2018').type).toBe('tradeinadd')
  })
})

describe('v1.0.3199 LINE ประโยคปฏิเสธของลูกค้า', () => {
  it('ชื่อไม่ติด "ยัง" · สถานะไม่กลายเป็นรายการทั้งทีม', () => {
    expect(parseLineCommand('มาลียังไม่รับสาย')).toMatchObject({ type: 'noanswer', q: 'มาลี' })
    expect(parseLineCommand('มาลียังไม่มา')).toMatchObject({ type: 'apptarrive', q: 'มาลี' })
    for (const q of ['มาลียังไม่ตัดสินใจ', 'มาลีไม่ทดลองขับ', 'มาลียังไม่ได้ทดลองขับ']) expect(parseLineCommand(q).type, q).toBe('none')
    expect(parseLineCommand('ลูกค้ายังไม่ทดลองขับ').type).not.toBe('none')
  })
})

describe('v1.0.3200 LINE เล่าเรื่องลูกค้า → จดโน้ต', () => {
  it('none (ไปจดโน้ต)', () => {
    for (const q of ['มาลีป่วย ขอเลื่อนนัด', 'มาลีมาดูรถกับสามี']) expect(parseLineCommand(q).type, q).toBe('none')
  })
  it('คำถามทั้งร้านยังตอบ', () => {
    expect(parseLineCommand('ลูกค้ามาดูรถวันนี้กี่คน').type).not.toBe('none')
    expect(parseLineCommand('เลื่อนนัด มาลี พรุ่งนี้ 10 โมง').type).toBe('apptchange')
  })
})

describe('v1.0.3201 LINE คำเรียก/คำลงท้าย', () => {
  it('อ่านคำสั่งได้เหมือนเดิม', () => {
    expect(parseLineCommand('พี่ นัด มาลี พรุ่งนี้ 10 โมง').type).toBe('plan')
    expect(parseLineCommand('น้องลามิ ขอลาป่วยพรุ่งนี้').type).toBe('leavereq')
    expect(parseLineCommand('มาลีไม่รับสายค้าบ 🙏').type).toBe('noanswer')
    expect(parseLineCommand('รบกวนเบิกค่าน้ำมัน 500').type).toBe('claimreq')
  })
})

describe('v1.0.3204 LINE นัด วันที่ 30 มีใคร', () => {
  it('เป็นคำถามนัดของวันนั้น', () => {
    expect(parseLineCommand('นัด วันที่ 30 มีใคร')).toMatchObject({ type: 'ops', kind: 'apptday', spec: { day: 'dom', dom: 30 } })
  })
})
