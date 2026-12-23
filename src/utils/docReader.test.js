import { describe, it, expect } from 'vitest'
import { deflateRawSync } from 'node:zlib'
import {
  fileKind, unsupportedReason, zipEntries, docxText, pptxText, docxXmlToText, sheetsToText, cellText, parseDocReply,
  maskSensitive, knowledgeContent, customerNoteText, defaultSavePlan, pickCustomerForDoc, finDocSaid, docReaderPrompt, hintFromName, xmlDecode,
  docNewCustomer, chatMoney, tdFormDrive, planVinFills, deliveryPlanCheck, docHash, previousRead, programsToClose, newCustomerFromDoc, xlsxText, docHistMatch, mergeImageGroups, mergedName, receiptClaim, receiptClaimDup, receiptLine, repairJson, stockListPlan, stockListLines, receivingRows, stockMatchNotice, docOwnerNotice, chatFollowup,
} from './docReader.js'
import { matchDocNames, docsFor } from './finDocList.js'

// สร้างไฟล์ zip จริง (deflate) ในเทส — เหมือนไฟล์ .docx/.pptx ที่ผู้ใช้โยนเข้ามา
function makeZip(files) {
  const enc = new TextEncoder()
  const locals = [], centrals = []
  let off = 0
  for (const [name, text] of Object.entries(files)) {
    const nm = enc.encode(name), raw = enc.encode(text), comp = deflateRawSync(raw)
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nm.length, 26)
    locals.push(lh, nm, comp)
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42)
    centrals.push(ch, nm)
    off += 30 + nm.length + comp.length
  }
  const cd = Buffer.concat(centrals)
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16)
  const b = Buffer.concat([...locals, cd, end])
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
}

describe('fileKind', () => {
  it('แยกชนิดไฟล์จากชื่อ/ชนิด', () => {
    expect(fileKind({ name: 'IMG_01.JPG', type: 'image/jpeg' })).toBe('image')
    expect(fileKind({ name: 'แคมเปญ ธ.ค.pdf', type: '' })).toBe('pdf')
    expect(fileKind({ name: 'rate.xlsx' })).toBe('excel')
    expect(fileKind({ name: 'old.xls' })).toBe('xls')
    expect(fileKind({ name: 'a.docx' })).toBe('word')
    expect(fileKind({ name: 'deck.pptx' })).toBe('pptx')
    expect(fileKind({ name: 'list.csv' })).toBe('csv')
    expect(fileKind({ name: 'note.txt' })).toBe('text')
    expect(fileKind({ name: 'x.zip', type: 'application/zip' })).toBe('unknown')
  })
  it('บอกวิธีแก้ไฟล์ที่อ่านไม่ได้', () => {
    expect(unsupportedReason('xls')).toBe('') // (v1.0.2626) อ่านได้แล้ว
    expect(unsupportedReason('doc')).toBe('')
    expect(unsupportedReason('unknown')).toMatch(/\.xls/)
    expect(unsupportedReason('pdf')).toBe('')
  })
})

describe('อ่าน Word / PowerPoint', () => {
  it('docx → ข้อความ (ย่อหน้า ตาราง ภาษาไทย entity)', async () => {
    const xml = '<w:document><w:body><w:p><w:r><w:t>แคมเปญ DEEPAL S07</w:t></w:r></w:p><w:p><w:r><w:t>ส่วนลด 50,000 &amp; ฟรีประกัน</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>ดาวน์ 25%</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>1.99%</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>'
    const txt = await docxText(makeZip({ '[Content_Types].xml': '<x/>', 'word/document.xml': xml }))
    expect(txt).toContain('แคมเปญ DEEPAL S07')
    expect(txt).toContain('ส่วนลด 50,000 & ฟรีประกัน')
    expect(txt).toMatch(/ดาวน์ 25%\s+1\.99%/)
  })
  it('pptx → ข้อความเรียงตามสไลด์', async () => {
    const s = t => `<p:sld><a:p><a:r><a:t>${t}</a:t></a:r></a:p></p:sld>`
    const txt = await pptxText(makeZip({ 'ppt/slides/slide10.xml': s('สิบ'), 'ppt/slides/slide2.xml': s('สอง'), 'ppt/slides/slide1.xml': s('หนึ่ง') }))
    expect(txt.indexOf('หนึ่ง')).toBeLessThan(txt.indexOf('สอง'))
    expect(txt.indexOf('สอง')).toBeLessThan(txt.indexOf('สิบ'))
    expect(txt).toContain('--- สไลด์ 3 ---')
  })
  it('ไฟล์ที่ไม่ใช่ zip / ไม่ใช่ Word แจ้งข้อความเข้าใจง่าย', async () => {
    expect(() => zipEntries(new Uint8Array(40))).toThrow(/เสียหาย|Office/)
    await expect(docxText(makeZip({ 'a.txt': 'x' }))).rejects.toThrow(/Word/)
  })
  it('xmlDecode รับเลข entity', () => {
    expect(xmlDecode('&#3585;&#x0E02;&lt;')).toBe('กข<')
    expect(docxXmlToText('<w:p><w:r><w:t>a</w:t></w:r><w:tab/><w:r><w:t>b</w:t></w:r></w:p>')).toBe('a\tb')
  })
})

describe('Excel → ข้อความ', () => {
  it('รวมทุกชีต ข้ามแถวว่าง วันที่เป็น DD/MM/YYYY สูตรใช้ผลลัพธ์', () => {
    const txt = sheetsToText([
      { name: 'ดอกเบี้ย', rows: [['ไฟแนนซ์', 'ดาวน์', 'งวด', 'ดอกเบี้ย'], [], ['SCB', 25, 60, { formula: 'A1', result: 1.99 }], ['KK', 15, 72, 2.49, null]] },
      { name: 'ว่าง', rows: [[null, '']] },
      { name: 'วันที่', rows: [['เริ่ม', new Date(Date.UTC(2026, 11, 1))]] },
    ])
    expect(txt).toContain('=== ชีต: ดอกเบี้ย (3 แถว) ===')
    expect(txt).toContain('SCB | 25 | 60 | 1.99')
    expect(txt).toContain('KK | 15 | 72 | 2.49')
    expect(txt).not.toContain('ว่าง')
    expect(txt).toContain('เริ่ม | 01/12/2026')
  })
  it('ตัดเมื่อยาวเกิน', () => {
    const rows = Array.from({ length: 500 }, (_, i) => [`แถว ${i}`, 'x'.repeat(50)])
    const txt = sheetsToText([{ name: 'S', rows }], 2000)
    expect(txt.length).toBeLessThan(2200)
    expect(txt).toMatch(/ตัดส่วนที่เหลือ/)
  })
  it('cellText rich text / hyperlink', () => {
    expect(cellText({ richText: [{ text: 'ดอก' }, { text: 'เบี้ย' }] })).toBe('ดอกเบี้ย')
    expect(cellText({ text: 'ลิงก์', hyperlink: 'https://x' })).toBe('ลิงก์')
    expect(cellText({ error: '#REF!' })).toBe('')
  })
})

describe('parseDocReply', () => {
  it('แคมเปญ: ได้ programs + ปี พ.ศ. ในช่องวันที่แปลงเป็น ค.ศ.', () => {
    const r = parseDocReply('```json\n' + JSON.stringify({ category: 'campaign', title: 'บูโรติน ธ.ค.', summary: 'ลด 50,000', keyPoints: ['ลด 50,000', ''], brand: 'DEEPAL', validFrom: '2569-12-01', validTo: '2026-12-31', programs: [{ title: 'ลดพิเศษ', amount: 50000 }], memory: 'จำ' }) + '\n```')
    expect(r.category).toBe('campaign')
    expect(r.validFrom).toBe('2026-12-01')
    expect(r.keyPoints).toEqual(['ลด 50,000'])
    expect(r.programs).toHaveLength(1)
    expect(r.programs[0].type).toBe('brand')
    expect(r.customer).toBeNull()
  })
  it('ตารางดอกเบี้ย: type เริ่มต้นเป็น finance', () => {
    const r = parseDocReply(JSON.stringify({ category: 'finance_rate', programs: [{ financeCo: 'SCB', rates: [{ down: 25, months: 60, rate: 1.99 }] }] }))
    expect(r.programs[0].type).toBe('finance')
    expect(r.title).toBe('ตารางดอกเบี้ยไฟแนนซ์')
  })
  it('เอกสารลูกค้า: ตัดคำนำหน้า ปิดเลขบัตร ไม่เอา programs', () => {
    const r = parseDocReply(JSON.stringify({ category: 'customer_doc', summary: 'บัตรประชาชน เลข 1-1001-00123-45-6 ของ นาย สมชาย', keyPoints: ['เลขบัตร 1100100123456'], programs: [{ title: 'x' }], customer: { name: 'นาย สมชาย ใจดี', phone: '081-234-5678', docTypes: 'บัตรประชาชน, ทะเบียนบ้าน', income: '35,000 บาท' } }))
    expect(r.programs).toEqual([])
    expect(r.customer.name).toBe('สมชาย ใจดี')
    expect(r.customer.phone).toBe('0812345678')
    expect(r.customer.docTypes).toEqual(['บัตรประชาชน', 'ทะเบียนบ้าน'])
    expect(r.customer.income).toBe(35000)
    expect(r.summary).not.toMatch(/00123/)
    expect(r.keyPoints[0]).not.toMatch(/1100100123456/)
    expect(r.keyPoints[0]).toMatch(/3456|45-6/)
  })
  it('คำตอบเพี้ยน/ว่าง ไม่พัง', () => {
    for (const bad of ['', 'ขอโทษครับ', '[1,2]', '{"category":"zzz"}', null]) {
      const r = parseDocReply(bad)
      expect(r.category).toBe('other')
      expect(r.programs).toEqual([])
      expect(typeof r.title).toBe('string')
    }
  })
})

describe('maskSensitive', () => {
  it('ปิดเลขบัตร 13 หลักทุกรูปแบบ แต่ไม่แตะเบอร์โทร/ราคา', () => {
    expect(maskSensitive('1100100123456')).toBe('x-xxxx-xxxx3-45-6')
    expect(maskSensitive('1 1001 00123 45 6')).toBe('x-xxxx-xxxx3-45-6')
    expect(maskSensitive('โทร 0812345678 ราคา 1,099,000')).toBe('โทร 0812345678 ราคา 1,099,000')
    expect(maskSensitive('บัญชี 123-4-56789-0')).toBe('บัญชี xxx-x-x7890')
  })
})

describe('สิ่งที่บันทึก', () => {
  const r = { category: 'campaign', title: 'โปร ธ.ค.', summary: 'ลด 50,000 บาท', keyPoints: ['ดาวน์ 0%'], memory: 'DEEPAL S07 ลด 50,000 ถึงสิ้นเดือน', brand: 'DEEPAL', models: 'S07', validFrom: '2026-12-01', validTo: '2026-12-31', programs: [{}] }
  it('knowledgeContent มีสรุป ข้อสำคัญ ช่วงวันที่ DD/MM/YYYY และชื่อไฟล์', () => {
    const t = knowledgeContent(r, { fileName: 'promo.pdf', today: '2026-12-20' })
    expect(t).toContain('ลด 50,000 บาท')
    expect(t).toContain('• ดาวน์ 0%')
    expect(t).toContain('DEEPAL S07 ลด 50,000')
    expect(t).toMatch(/ใช้ได้: 01\/12\/\d{4} ถึง 31\/12\/\d{4}/)
    expect(t).toContain('promo.pdf')
  })
  it('defaultSavePlan ตามประเภท', () => {
    expect(defaultSavePlan(r)).toEqual({ programs: true, knowledge: true, customer: false })
    expect(defaultSavePlan({ category: 'customer_doc', summary: 'x', customer: { name: 'a' } })).toEqual({ programs: false, knowledge: false, customer: true })
    expect(defaultSavePlan({ category: 'receipt', summary: 'x' }).knowledge).toBe(false)
    expect(defaultSavePlan({ category: 'other', summary: 'x' }).knowledge).toBe(false)
    expect(defaultSavePlan({ category: 'price_list', summary: 'x' }).knowledge).toBe(true)
  })
  it('customerNoteText สั้น ไม่มีเลขบัตร', () => {
    const t = customerNoteText({ summary: 'บัตร 1100100123456', customer: { docTypes: ['บัตรประชาชน'], occupation: 'พนักงานบริษัท', income: 30000 } }, 'id.jpg')
    expect(t).toMatch(/^📄 AI อ่านเอกสาร: บัตรประชาชน/)
    expect(t).toContain('รายได้ 30,000 บาท/เดือน')
    expect(t).not.toContain('1100100123456')
  })
  it('ชนิดเอกสารที่ AI บอก → ติ๊กเอกสารไฟแนนซ์ได้จริง', () => {
    const need = docsFor('พนักงานบริษัทเอกชน')
    expect(matchDocNames(finDocSaid({ docTypes: ['บัตรประชาชน', 'สลิปเงินเดือน', 'Statement'] }), need)).toEqual([need[0], need[2], need[3]])
  })
})

describe('pickCustomerForDoc', () => {
  const cs = [
    { id: 'a', firstName: 'สมชาย', lastName: 'ใจดี', phone: '081-234-5678' },
    { id: 'b', firstName: 'สมชาย', lastName: 'มีสุข', phone: '0899999999' },
    { id: 'c', firstName: 'วิภา', lastName: 'รักดี', phone: '' },
    { id: 'd', firstName: 'วิภา', lastName: 'รักดี', phone: '0811111111', deleted: true },
  ]
  it('เบอร์ตรงคนเดียว = มั่นใจ', () => {
    const m = pickCustomerForDoc(cs, { name: 'ใครก็ได้', phone: '+66812345678' })
    expect(m.sure).toBe(true); expect(m.best.id).toBe('a')
  })
  it('ชื่อ-นามสกุลตรงคนเดียว = มั่นใจ (ไม่นับที่ลบแล้ว)', () => {
    const m = pickCustomerForDoc(cs, { name: 'นางสาว วิภา รักดี' })
    expect(m.sure).toBe(true); expect(m.best.id).toBe('c')
  })
  it('ชื่อซ้ำ/แค่ชื่อต้น = ไม่มั่นใจ ให้เลือกเอง', () => {
    const m = pickCustomerForDoc(cs, { name: 'สมชาย' })
    expect(m.sure).toBe(false)
    expect(m.candidates.map(x => x.id).sort()).toEqual(['a', 'b'])
  })
  it('ไม่มีข้อมูล', () => {
    expect(pickCustomerForDoc(cs, null)).toEqual({ best: null, candidates: [], sure: false })
    expect(pickCustomerForDoc(cs, { name: 'ไม่มีคนนี้ เลย' }).best).toBeNull()
  })
})

describe('prompt', () => {
  it('บอกวันนี้ ชื่อไฟล์ และกฎห้ามเลขบัตร', () => {
    const p = docReaderPrompt({ today: '2026-12-20', fileName: 'ดอกเบี้ย.xlsx', hint: hintFromName('ดอกเบี้ย.xlsx') })
    expect(p).toContain('2026-12-20')
    expect(p).toContain('ดอกเบี้ย.xlsx')
    expect(p).toContain('ตารางดอกเบี้ยไฟแนนซ์')
    expect(p).toMatch(/ห้ามใส่เลขบัตรประชาชน/)
  })
})

describe('v1.0.2506 ไฟล์ซ้ำ / แทนที่รอบเดิม / ลูกค้าใหม่', () => {
  it('docHash: ไฟล์เดียวกันได้ค่าเดียวกัน · ข้อความที่วางไม่สนช่องว่าง', async () => {
    const a = await docHash(new TextEncoder().encode('abc').buffer)
    expect(a).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
    expect(await docHash('ลด  50,000\n บาท')).toBe(await docHash('ลด 50,000 บาท'))
  })
  it('previousRead: ล่าสุดก่อน ไม่นับที่ลบ', () => {
    const h = [{ hash: 'x', title: 'เก่า', createdAt: '2026-12-01T00:00:00Z' }, { hash: 'x', title: 'ใหม่', createdAt: '2026-12-10T00:00:00Z' }, { hash: 'x', title: 'ลบ', createdAt: '2026-12-15T00:00:00Z', deleted: true }, { hash: 'y', title: 'อื่น' }]
    expect(previousRead(h, 'x').title).toBe('ใหม่')
    expect(previousRead(h, 'z')).toBeNull()
    expect(previousRead(h, '')).toBeNull()
  })
  it('programsToClose: เรทเดือนใหม่ของไฟแนนซ์เดิม → ปิดของเดิมวันก่อนเริ่ม · คนละไฟแนนซ์ไม่แตะ', () => {
    const existing = [
      { id: 'old', type: 'finance', brand: 'DEEPAL', models: [], financeCo: 'SCB', dateFrom: '2026-11-01', dateTo: '2026-12-31', status: 'active', title: 'SCB พ.ย.' },
      { id: 'kk', type: 'finance', brand: 'DEEPAL', models: [], financeCo: 'KK', dateFrom: '2026-11-01', dateTo: '2026-12-31', status: 'active', title: 'KK' },
      { id: 'new', type: 'finance', brand: 'DEEPAL', models: [], financeCo: 'SCB', dateFrom: '2026-12-16', dateTo: '2027-01-15', status: 'active', title: 'SCB ใหม่' },
    ]
    const out = programsToClose([existing[2]], existing)
    expect(out.map(x => [x.p.id, x.end])).toEqual([['old', '2026-12-15']])
    expect(programsToClose([{ ...existing[2], status: 'draft' }], existing)).toEqual([])
  })
  it('newCustomerFromDoc: อาชีพเป็นหมวดของระบบ รายได้ปัดเป็นจำนวนเต็ม', () => {
    expect(newCustomerFromDoc({ name: 'สมชาย ใจดี', phone: '0812345678', occupation: 'พนักงานบริษัท', income: 35000.4, province: 'นนทบุรี' }))
      .toEqual({ name: 'สมชาย ใจดี', contact: '0812345678', extra: { occupation: 'พนักงานบริษัทเอกชน', monthlyIncome: 35000, province: 'นนทบุรี' } })
    expect(newCustomerFromDoc({})).toEqual({ name: '', contact: '', extra: {} })
  })
})

describe('xlsxText (ไม่ใช้ exceljs)', () => {
  it('อ่านไฟล์ที่ exceljs เขียนจริง: ชื่อชีต ข้อความไทย ตัวเลข ช่องว่างกลางแถว', async () => {
    const ExcelJS = (await import('exceljs')).default
    const wb = new ExcelJS.Workbook()
    const ws = wb.addWorksheet('ดอกเบี้ย ธ.ค.')
    ws.addRow(['ไฟแนนซ์', 'ดาวน์ %', 'งวด', 'ดอกเบี้ย %'])
    ws.addRow(['SCB', 25, 60, 1.99])
    ws.getCell('A3').value = 'KK'; ws.getCell('D3').value = 2.49
    wb.addWorksheet('หมายเหตุ').addRow(['ใช้ได้ถึง 31/12/2569 & เฉพาะ DEEPAL'])
    const buf = await wb.xlsx.writeBuffer()
    const t = await xlsxText(buf)
    expect(t).toContain('=== ชีต: ดอกเบี้ย ธ.ค. (3 แถว) ===')
    expect(t).toContain('SCB | 25 | 60 | 1.99')
    expect(t).toContain('KK |  |  | 2.49')
    expect(t).toContain('=== ชีต: หมายเหตุ')
    expect(t).toContain('& เฉพาะ DEEPAL')
  })
  it('ไม่ใช่ Excel', async () => {
    await expect(xlsxText(makeZip({ 'a.txt': 'x' }))).rejects.toThrow(/Excel/)
  })
})

describe('v1.0.2509 announceNote', async () => {
  const { announceNote } = await import('./docReader.js')
  it('campaign → short note with programs and end date', () => {
    const n = announceNote({ category: 'finance_rate', title: 'เรท SCB ธ.ค.', validTo: '2026-12-31', programs: [{ title: 'ดอกเบี้ยพิเศษ', financeCo: 'SCB' }] })
    expect(n).toBe('🏦 เรทไฟแนนซ์ใหม่: เรท SCB ธ.ค. ถึง 31/12/2569\n• ดอกเบี้ยพิเศษ SCB\nถาม LAMI หรือพิมพ์ "โปร" ใน LINE ดูรายละเอียด')
  })
  it('respects max and skips non-sales docs', () => {
    expect(announceNote({ category: 'campaign', title: 'x'.repeat(300), summary: 'y'.repeat(900) }, 200).length).toBeLessThanOrEqual(200)
    expect(announceNote({ category: 'knowledge', title: 'x' })).toBe('')
  })
})

describe('v1.0.2510 promoLeadsForDoc', async () => {
  const { promoLeadsForDoc, promoLeadsLine } = await import('./docReader.js')
  const prog = { id: 'n1', type: 'brand', title: 'ลด S07', brand: 'DEEPAL', models: ['S07'], amount: 30000, dateFrom: '2026-12-19', dateTo: '2026-12-31', status: 'active' }
  const cs = [
    { id: 'a', firstName: 'เอ', interestedModel: 'S07', stage: 'lead', assignedTo: 'บี' },
    { id: 'b', firstName: 'บี', interestedModel: 'S07', isLost: true, lostReason: 'แพงไป', lostAt: '2026-12-01', assignedTo: 'บี' },
    { id: 'c', firstName: 'ซี', interestedModel: 'L07', stage: 'lead', assignedTo: 'บี' },
    { id: 'd', firstName: 'ดี', interestedModel: 'S07', stage: 'lead', assignedTo: 'ซี' },
    { id: 'e', firstName: 'อี', interestedModel: 'AION V', stage: 'lead', assignedTo: 'บี' },
    { id: 'f', firstName: 'เอฟ', interestedModel: 'รถไม่รู้จัก', stage: 'lead', assignedTo: 'บี' },
  ]
  it('finds interested and lost-on-price customers for the new campaign', () => {
    const rows = promoLeadsForDoc([prog], cs, { today: '2026-12-20', mine: n => n === 'บี' })
    expect(rows.map(r => r.c.id).sort()).toEqual(['a', 'b'])
    // โปรไม่ระบุรุ่นของ DEEPAL ไม่ขึ้นกับลูกค้า AION / รุ่นที่ไม่รู้ยี่ห้อ
    const all = promoLeadsForDoc([{ ...prog, models: [] }], cs, { today: '2026-12-20', mine: n => n === 'บี' })
    expect(all.map(r => r.c.id).sort()).toEqual(['a', 'b', 'c'])
    const line = promoLeadsLine(rows)
    expect(line).toContain('🎯 โปรนี้ช่วยปิดลูกค้าได้ 2 คน')
    expect(line).toContain('เคยติดเรื่องราคา')
  })
  it('drafts / no programs → nothing', () => {
    expect(promoLeadsForDoc([{ ...prog, status: 'draft' }], cs, { today: '2026-12-20' })).toEqual([])
    expect(promoLeadsLine([])).toBe('')
  })
})

describe('v1.0.2511 rival quote', async () => {
  const { parseDocReply, rivalLine, rivalCompare, defaultSavePlan, customerNoteText } = await import('./docReader.js')
  const raw = JSON.stringify({ category: 'rival_quote', title: 'ใบเสนอราคา ร้าน X', summary: 'ลูกค้าได้ราคา', rival: { dealer: 'โชว์รูม X', brand: 'DEEPAL', model: 'S07', price: '1,199,000', discount: 50000, gifts: 'ฟิล์ม, ประกันชั้น 1', rate: 2.49, months: 60, downPct: 25 }, customer: { name: 'คุณวิภา สุขใจ', phone: '089-999-8888', docTypes: ['ใบเสนอราคาร้านอื่น'] } })
  it('parses rival + customer, never into knowledge', () => {
    const r = parseDocReply(raw)
    expect(r.rival).toMatchObject({ dealer: 'โชว์รูม X', price: 1199000, discount: 50000, gifts: ['ฟิล์ม', 'ประกันชั้น 1'], rate: 2.49 })
    expect(r.customer.name).toBe('วิภา สุขใจ')
    expect(defaultSavePlan(r)).toEqual({ programs: false, knowledge: false, customer: true })
    expect(rivalLine(r.rival)).toContain('🥊 โชว์รูม X · DEEPAL S07 · ราคา 1,199,000 บาท · ลด 50,000 บาท')
    expect(customerNoteText(r, 'q.jpg')).toContain('🥊 โชว์รูม X')
  })
  it('compares with our campaigns for that car', () => {
    const r = parseDocReply(raw)
    const progs = [
      { id: '1', type: 'brand', title: 'ลด S07', brand: 'DEEPAL', models: ['S07'], amount: 30000, dateFrom: '2026-12-01', dateTo: '2026-12-31', status: 'active' },
      { id: '2', type: 'finance', title: 'SCB', brand: 'DEEPAL', models: [], financeCo: 'SCB', rates: [{ down: 25, months: 60, rate: 1.99 }], dateFrom: '2026-12-01', dateTo: '2026-12-31', status: 'active' },
      { id: '3', type: 'brand', title: 'AION', brand: 'AION', models: [], amount: 90000, dateFrom: '2026-12-01', dateTo: '2026-12-31', status: 'active' },
    ]
    const c = rivalCompare(r.rival, progs, { today: '2026-12-20' })
    expect(c.gap).toBe(20000)
    expect(c.lines[0]).toContain('ส่วนลด 30,000 บาท')
    expect(c.lines.join('\n')).toContain('ร้านอื่นลดมากกว่าเรา 20,000 บาท')
    expect(c.lines.join('\n')).toContain('ดอกเบี้ยเราต่ำกว่า (1.99% กับ 2.49%)')
    expect(rivalCompare(r.rival, [], { today: '2026-12-20' }).lines[0]).toContain('ยังไม่มีโปร')
  })
})

describe('v1.0.2512 trade-in from registration book', async () => {
  const { parseDocReply, tradeInPlan, customerNoteText, defaultSavePlan } = await import('./docReader.js')
  const r = parseDocReply(JSON.stringify({ category: 'trade_in', title: 'เล่มทะเบียน', summary: 'Honda City', car: { brand: 'Honda', model: 'City', year: 2561, color: 'ขาว', plate: 'กข 1234', province: 'กรุงเทพมหานคร', loan: true, financeCo: 'KTB Leasing' }, customer: { name: 'นายวิภา สุขใจ' } }))
  const c = { id: 'C1', firstName: 'วิภา', lastName: 'สุขใจ', interestedModel: 'DEEPAL S07' }
  it('parses car (BE year → CE) and plans to file it', () => {
    expect(r.car).toMatchObject({ brand: 'Honda', year: 2018, loan: true, plate: 'กข 1234' })
    expect(defaultSavePlan(r)).toEqual({ programs: false, knowledge: false, customer: true })
    expect(customerNoteText(r)).toContain('🔄 รถเทิร์น: Honda City 2018 ขาว · ทะเบียน กข 1234 กรุงเทพมหานคร · ยังติดไฟแนนซ์ (KTB Leasing)')
  })
  it('creates a new appraisal, or fills blanks of the open one', () => {
    const p = tradeInPlan(r.car, c, [], { today: '2026-12-20', by: 'บี' })
    expect(p.create).toMatchObject({ customerId: 'C1', oldCar: 'Honda City 2018 ขาว', plate: 'กข 1234 กรุงเทพมหานคร', status: 'appraisal', newCar: 'DEEPAL S07', date: '2026-12-20' })
    const open = [{ id: 'T1', customerId: 'C1', oldCar: '—', plate: '—', status: 'offered', offerPrice: 300000, date: '2026-12-10' }]
    expect(tradeInPlan(r.car, c, open)).toEqual({ id: 'T1', patch: { oldCar: 'Honda City 2018 ขาว', plate: 'กข 1234 กรุงเทพมหานคร' } })
    expect(tradeInPlan(r.car, c, [{ ...open[0], oldCar: 'Honda City', plate: 'กข 1234' }])).toBeNull()
    expect(tradeInPlan(null, c, [])).toBeNull()
  })
})

describe('v1.0.2513 rivalForCustomer', async () => {
  const { rivalForCustomer } = await import('./docReader.js')
  const docs = [
    { id: '1', category: 'rival_quote', status: 'saved', rival: { dealer: 'A', discount: 40000 }, savedTo: { customerId: 'C1', customerName: 'วิภา สุขใจ' }, createdAt: '2026-12-01T03:00:00Z' },
    { id: '2', category: 'rival_quote', status: 'saved', rival: { dealer: 'B', discount: 50000 }, savedTo: { customerId: 'C1' }, createdAt: '2026-12-15T03:00:00Z' },
    { id: '3', category: 'rival_quote', status: 'read', rival: { dealer: 'C' }, savedTo: {}, customerName: 'วิภา สุขใจ', createdAt: '2026-12-19T03:00:00Z' },
    { id: '4', category: 'rival_quote', status: 'saved', rival: { dealer: 'Old' }, savedTo: { customerId: 'C2' }, createdAt: '2026-08-01T03:00:00Z' },
  ]
  it('latest saved one for the customer, by id or name, within 60 days', () => {
    expect(rivalForCustomer(docs, { customerId: 'C1', today: '2026-12-20' }).id).toBe('2')
    expect(rivalForCustomer(docs, { name: 'คุณวิภา สุขใจ', today: '2026-12-20' }).id).toBe('1')
    expect(rivalForCustomer(docs, { customerId: 'C2', today: '2026-12-20' })).toBeNull()
    expect(rivalForCustomer(docs, { name: 'วิ', today: '2026-12-20' })).toBeNull()
  })
})

describe('v1.0.2515 lead list', async () => {
  const { parseDocReply, defaultSavePlan, leadRowsFromDoc, leadLineCommand } = await import('./docReader.js')
  const { planLeadImport } = await import('./leadImport.js')
  const r = parseDocReply(JSON.stringify({ category: 'lead_list', title: 'ใบลงทะเบียนบูธ', leads: [{ name: 'คุณมานี ดีใจ', phone: '081-111-2222', model: 'S07' }, { name: 'ชูใจ', lineId: 'chujai' }, { name: 'ไม่มีเบอร์' }, { name: 'สมศรี', phone: '0899998888' }] }))
  it('keeps only rows with a contact', () => {
    expect(r.leads.map(x => x.name)).toEqual(['มานี ดีใจ', 'ชูใจ', 'สมศรี'])
    expect(defaultSavePlan(r)).toEqual({ programs: false, knowledge: false, customer: false, leads: true })
  })
  it('rows go through the import planner (dedupe against existing)', () => {
    const plan = planLeadImport(leadRowsFromDoc(r, 'บูธ'), [{ id: 'x', firstName: 'สมศรี', phone: '0899998888' }], { assignedTo: 'บี' })
    expect(plan.creates.map(c => c.firstName)).toEqual(['มานี', 'ชูใจ'])
    expect(plan.creates[0]).toMatchObject({ lastName: 'ดีใจ', phone: '0811112222', interestedModel: 'S07', assignedTo: 'บี' })
    expect(plan.duplicates.length).toBe(1)
  })
  it('LINE command per lead', () => {
    expect(leadLineCommand(r.leads[0])).toBe('ลีดใหม่ มานี ดีใจ 0811112222 S07')
    expect(leadLineCommand(r.leads[1])).toBe('ลีดใหม่ ชูใจ @chujai')
    expect(leadLineCommand({ name: 'x' })).toBe('')
  })
})

describe('rivalQuotePrefill (v1.0.2517)', () => {
  it('matched customer first, model from rival quote, no discount added', async () => {
    const { rivalQuotePrefill } = await import('./docReader.js')
    const res = { rival: { brand: 'BYD', model: 'Sealion 6', discount: 80000 }, customer: { name: 'วิภา', phone: '0812345678' } }
    const p = rivalQuotePrefill(res, { id: 'C1', firstName: 'วิภา', lastName: 'สุขใจ', phone: '0899999999' })
    expect(p).toMatchObject({ customerId: 'C1', customerName: 'วิภา สุขใจ', phone: '0899999999', interestedModel: 'BYD Sealion 6' })
    expect(p.discount).toBeUndefined()
    expect(rivalQuotePrefill(res, null)).toMatchObject({ customerId: '', customerName: 'วิภา', phone: '0812345678' })
  })
})

describe('price list → catalog diff (v1.0.2518)', () => {
  const V = [
    { id: 'a1', brand: 'Deepal', model: 'S05', variant: 'BEV LITE', price: 799000 },
    { id: 'a2', brand: 'Deepal', model: 'S05', variant: 'BEV PLUS', price: 899000 },
    { id: 'b1', brand: 'Deepal', model: 'S07', variant: 'REEV', price: 1199000 },
  ]
  it('parseDocReply keeps price rows only for price_list', async () => {
    const { parseDocReply } = await import('./docReader.js')
    const r = parseDocReply(JSON.stringify({ category: 'price_list', prices: [{ brand: 'DEEPAL', model: 'S05', variant: 'BEV Lite', price: '779,000' }, { model: 'S05', price: 2500 }] }))
    expect(r.prices).toEqual([{ brand: 'DEEPAL', model: 'S05', variant: 'BEV Lite', price: 779000 }])
    expect(parseDocReply(JSON.stringify({ category: 'campaign', prices: [{ model: 'S05', price: 779000 }] })).prices).toEqual([])
  })
  it('strict match: variant must match exactly; ambiguous → unknown', async () => {
    const { priceListDiff, matchPriceRow } = await import('./docReader.js')
    expect(matchPriceRow({ brand: 'DEEPAL', model: 'S05', variant: 'BEV Lite' }, V).id).toBe('a1')
    expect(matchPriceRow({ brand: 'DEEPAL', model: 'S05', variant: '' }, V)).toBe(null)
    expect(matchPriceRow({ brand: 'DEEPAL', model: 'S07', variant: '' }, V).id).toBe('b1')
    const d = priceListDiff([
      { brand: 'DEEPAL', model: 'S05', variant: 'BEV Lite', price: 779000 },
      { brand: 'DEEPAL', model: 'S05', variant: 'BEV PLUS', price: 899000 },
      { brand: 'DEEPAL', model: 'S07', variant: 'REEV', price: 19900 * 60 / 0.1 }, // อ่านเพี้ยน
      { brand: 'DEEPAL', model: 'G318', variant: '', price: 1500000 },
    ], V)
    expect(d.changes).toEqual([{ id: 'a1', name: 'Deepal S05 BEV LITE', brand: 'Deepal', model: 'S05', variant: 'BEV LITE', oldPrice: 799000, newPrice: 779000, diff: -20000 }])
    expect(d.same).toBe(1)
    expect(d.unknown.length).toBe(2)
  })
})

describe('quotes hit by price change (v1.0.2519)', () => {
  it('open quotes of the changed variant only; lines for down/up', async () => {
    const { quotesHitByPrice, quotesHitLine } = await import('./docReader.js')
    const ch = [{ id: 'a1', name: 'Deepal S05 BEV LITE', brand: 'Deepal', model: 'S05', variant: 'BEV LITE', diff: -20000 }, { id: 'b1', name: 'Deepal S07 REEV', brand: 'Deepal', model: 'S07', variant: 'REEV', diff: 10000 }]
    const qs = [
      { id: 'q1', status: 'sent', brand: 'Deepal', model: 'S05', variant: 'BEV Lite', customerName: 'วิภา', salesperson: 'บี', validUntil: '2026-12-31' },
      { id: 'q2', status: 'sent', model: 'S05', variant: 'BEV PLUS', customerName: 'สมชาย', validUntil: '2026-12-31' },
      { id: 'q3', status: 'accepted', model: 'S05', variant: 'BEV LITE', customerName: 'มานี' },
      { id: 'q4', status: 'sent', model: 'S05', variant: 'BEV LITE', customerName: 'ชูใจ', validUntil: '2026-12-01' },
      { id: 'q5', status: 'draft', vehicleId: 'b1', customerName: 'ปิติ', validUntil: '2027-01-05' },
    ]
    const h = quotesHitByPrice(qs, ch, '2026-12-20')
    expect(h.map(x => x.id)).toEqual(['q1', 'q5'])
    const t = quotesHitLine(h)
    expect(t).toContain('🎉 ราคาลด — ลูกค้า 1 คน')
    expect(t).toContain('ถูกลง 20,000 บาท')
    expect(t).toContain('- วิภา · Deepal S05 BEV LITE · บี · ถึง 31/12/2569')
    expect(t).toContain('⏰ ราคาขึ้น — ลูกค้า 1 คน')
    expect(quotesHitLine([])).toBe('')
  })
})

describe('rivalGapText (v1.0.2523)', () => {
  it('net price compare, discount-only fallback, skip different model', async () => {
    const { rivalGapText } = await import('./docReader.js')
    expect(rivalGapText({ price: 1199000, discount: 50000 }, { price: 1199000, discount: 30000 })).toBe('⚠️ ราคาสุทธิใบนี้ 1,169,000 แพงกว่าร้านอื่น (1,149,000) อยู่ 20,000 บาท — ใส่แคมเปญ/ของแถม หรือขอส่วนลดเพิ่มจากผู้จัดการ')
    expect(rivalGapText({ price: 1199000, discount: 50000 }, { price: 1199000, discount: 60000 })).toBe('✅ ราคาสุทธิใบนี้ 1,139,000 ถูกกว่าร้านอื่น 10,000 บาท')
    expect(rivalGapText({ price: 1199000, discount: 50000 }, { price: 699000, discount: 0 })).toBe('')
    expect(rivalGapText({ discount: 50000 }, { price: 1199000, discount: 30000 })).toBe('⚠️ ส่วนลดใบนี้ 30,000 น้อยกว่าร้านอื่น 20,000 บาท')
    expect(rivalGapText({}, { price: 1 })).toBe('')
  })
})

describe('rivalGapAmount (v1.0.2525)', () => {
  it('positive only when ours is dearer', async () => {
    const { rivalGapAmount } = await import('./docReader.js')
    expect(rivalGapAmount({ price: 1199000, discount: 50000 }, { price: 1199000, discount: 30000 })).toBe(20000)
    expect(rivalGapAmount({ price: 1199000, discount: 50000 }, { price: 1199000, discount: 60000 })).toBe(0)
    expect(rivalGapAmount({ discount: 50000 }, { discount: 10000 })).toBe(40000)
    expect(rivalGapAmount({ price: 699000 }, { price: 1199000 })).toBe(0)
  })
})

describe('rivalSummary (v1.0.2526)', () => {
  it('dealers, models with avg discount, won/lost/open', async () => {
    const { rivalSummary } = await import('./docReader.js')
    const R = (dealer, model, discount) => ({ dealer, brand: 'DEEPAL', model, discount })
    const docs = [
      { id: '1', category: 'rival_quote', rival: R('X', 'S07', 50000), savedTo: { customerId: 'C1' }, createdAt: '2026-12-01T03:00:00Z' },
      { id: '2', category: 'rival_quote', rival: R('X', 'S07', 30000), savedTo: { customerId: 'C2' }, createdAt: '2026-12-02T03:00:00Z' },
      { id: '3', category: 'rival_quote', rival: R('Y', 'S05', 0), customerName: 'ใครสักคน', createdAt: '2026-12-03T03:00:00Z' },
      { id: '4', category: 'rival_quote', rival: R('X', 'S07', 40000), savedTo: { customerId: 'C1' }, createdAt: '2026-12-05T03:00:00Z' },
      { id: '5', category: 'rival_quote', rival: R('Z', 'S07', 1), createdAt: '2026-01-01T03:00:00Z' },
    ]
    const custs = [{ id: 'C1', firstName: 'ก', bookingDate: '2026-12-10' }, { id: 'C2', firstName: 'ข', isLost: true }]
    const s = rivalSummary(docs, custs, { today: '2026-12-20' })
    expect(s).toMatchObject({ docs: 4, customers: 3, won: 1, lost: 1, open: 1 })
    expect(s.dealers[0]).toEqual({ name: 'X', n: 3 })
    expect(s.models[0]).toEqual({ name: 'DEEPAL S07', n: 3, avgDiscount: 40000 })
    expect(rivalSummary([], [], { today: '2026-12-20' })).toBe(null)
  })
})

describe('quotesHitByRate (v1.0.2529)', () => {
  it('open quotes where the new finance rate is lower for the same term', async () => {
    const { quotesHitByRate, quotesHitRateLine } = await import('./docReader.js')
    const { normalizeProgram } = await import('./salesPrograms.js')
    const progs = [normalizeProgram({ id: 'p1', type: 'finance', title: 'เรท ธ.ค.', brand: 'DEEPAL', models: ['S07'], financeCo: 'KBank', dateFrom: '2026-12-01', dateTo: '2026-12-31', rates: [{ down: 20, months: 60, rate: 1.99 }, { down: 25, months: 72, rate: 2.49 }] })]
    const qs = [
      { id: 'q1', status: 'sent', brand: 'DEEPAL', model: 'S07', term: 60, rate: 2.99, finalPrice: 1200000, downPayment: 240000, customerName: 'วิภา', salesperson: 'บี', validUntil: '2026-12-31' },
      { id: 'q2', status: 'sent', brand: 'DEEPAL', model: 'S07', term: 60, rate: 1.5, finalPrice: 1200000, downPayment: 240000, customerName: 'ถูกกว่าแล้ว' },
      { id: 'q3', status: 'sent', brand: 'DEEPAL', model: 'S07', term: 72, rate: 2.99, finalPrice: 1200000, downPayment: 120000, customerName: 'ดาวน์ไม่ถึง' },
      { id: 'q4', status: 'accepted', brand: 'DEEPAL', model: 'S07', term: 60, rate: 2.99, finalPrice: 1200000, downPayment: 240000 },
      { id: 'q5', status: 'sent', brand: 'DEEPAL', model: 'S05', term: 60, rate: 2.99, finalPrice: 900000, downPayment: 180000 },
    ]
    const h = quotesHitByRate(qs, progs, '2026-12-20')
    expect(h.map(x => x.id)).toEqual(['q1'])
    expect(h[0]).toMatchObject({ oldRate: 2.99, newRate: 1.99, financeCo: 'KBank', term: 60 })
    expect(h[0].save).toBe(Math.round(960000 * (1 + 0.0299 * 5) / 60) - Math.round(960000 * (1 + 0.0199 * 5) / 60))
    expect(quotesHitRateLine(h)).toContain('- วิภา · DEEPAL S07 · 2.99% → 1.99% (KBank) · ถูกลง ~800/เดือน · บี')
  })
})

describe('finance result letters (v1.0.2532)', async () => {
  const { parseDocReply, finResultPlan, finResultDone, finResultLine, defaultSavePlan, hintFromName, docReaderPrompt } = await import('./docReader.js')
  const c = { id: 'C1', firstName: 'วิภา', lastName: 'สุขใจ', phone: '0812345678' }
  const apps = [
    { id: 'A', custName: 'วิภา สุขใจ', customerId: 'C1', bank: 'SCB', status: 'submitted', submittedDate: '2026-12-15', note: 'ยื่นพร้อมสลิป' },
    { id: 'B', custName: 'วิภา สุขใจ', customerId: 'C1', bank: 'KBank Leasing', status: 'pending', submittedDate: '2026-12-10' },
    { id: 'X', custName: 'สมชาย ใจดี', customerId: 'C2', bank: 'กสิกร', status: 'submitted', submittedDate: '2026-12-18' },
  ]
  it('parses finance block, person doc, no knowledge', () => {
    const r = parseDocReply(JSON.stringify({ category: 'finance_result', title: 'แจ้งผล', summary: 'บัตร 1234567890123', finance: { result: 'APPROVED', bank: 'กสิกร', loanAmount: '650,000', monthly: 12450, months: 72 }, customer: { name: 'คุณวิภา สุขใจ' } }))
    expect(r.finance).toMatchObject({ result: 'approved', loanAmount: 650000, monthly: 12450, months: 72 })
    expect(r.customer.name).toBe('วิภา สุขใจ')
    expect(r.summary).not.toContain('1234567890123')
    expect(defaultSavePlan(r)).toMatchObject({ customer: true, knowledge: false })
    expect(parseDocReply(JSON.stringify({ category: 'finance_result', finance: { result: 'อะไรไม่รู้' } })).finance.result).toBe('pending')
    expect(hintFromName('ผลอนุมัติ วิภา.pdf')).toContain('ผลพิจารณาไฟแนนซ์')
    expect(docReaderPrompt({})).toContain('finance_result')
  })
  it('plan picks the same-bank app and keeps old values for undo', () => {
    const p = finResultPlan({ result: 'approved', bank: 'กสิกร', loanAmount: 650000, monthly: 12450, months: 72, rate: 2.49 }, c, apps, { today: '2026-12-21' })
    expect(p.app.id).toBe('B')
    expect(p.data).toMatchObject({ status: 'approved', approvedDate: '2026-12-21', loanAmount: 650000, monthlyPayment: 12450, tenure: 72, rate: 2.49 })
    expect(p.before).toMatchObject({ status: 'pending', approvedDate: null })
    const d = finResultDone(p, c)
    expect(d.line).toBe('🏦 ใบยื่นไฟแนนซ์ วิภา สุขใจ (KBank Leasing) → ✅ อนุมัติ')
    expect(d.copy).toContain('ค่างวด ฿12,450/เดือน × 72 งวด')
  })
  it('rejected / conditional / unknown bank / pending', () => {
    const rj = finResultPlan({ result: 'rejected', bank: 'SCB', reason: 'ติดบูโร', loanAmount: 1 }, c, apps, { today: '2026-12-21' })
    expect(rj.app.id).toBe('A')
    expect(rj.data.loanAmount).toBeUndefined()
    expect(rj.data.note).toContain('ยื่นพร้อมสลิป\nไม่ผ่านเพราะ: ติดบูโร')
    expect(finResultDone(rj, c).copy).toContain('ยังไม่ผ่าน')
    const cd = finResultPlan({ result: 'conditional', bank: 'SCB', conditions: 'เพิ่มผู้ค้ำ 1 คน' }, c, apps, { today: '2026-12-21' })
    expect(cd.data.status).toBe('pending')
    expect(finResultDone(cd, c)).toMatchObject({ copy: '' })
    expect(finResultPlan({ result: 'approved', bank: 'ทิสโก้' }, c, apps, {}).app).toBeNull()
    expect(finResultPlan({ result: 'approved', bank: '' }, c, apps, {}).app.id).toBe('A')
    expect(finResultPlan({ result: 'pending' }, c, apps, {})).toBeNull()
    expect(finResultLine({ result: 'rejected', bank: 'SCB', reason: 'ติดบูโร' })).toBe('🏦 ผลไฟแนนซ์ SCB: ⛔ ไม่ผ่าน\nเหตุผล: ติดบูโร')
  })
})

describe('payment slips (v1.0.2533)', async () => {
  const { parseDocReply, slipBookingPlan, slipDoneLine, slipLine, defaultSavePlan, customerNoteText } = await import('./docReader.js')
  const c = { id: 'C1', firstName: 'วิภา', lastName: 'สุขใจ', phone: '0812345678' }
  const bks = [
    { id: 'B1', custName: 'วิภา สุขใจ', bookingNo: 'BK-001', status: 'จอง', bookingDeposit: 5000, down: 150000 },
    { id: 'B2', custName: 'คุณวิภา สุขใจ', bookingNo: 'BK-002', status: 'จอง', bookingDeposit: 10000, down: 0, paymentVerifyStatus: 'ยืนยันแล้ว' },
    { id: 'B3', custName: 'วิภา สุขใจ', bookingNo: 'BK-003', status: 'ถอนจอง', bookingDeposit: 5000 },
    { id: 'X', custName: 'สมชาย ใจดี', phone: '0899999999', bookingNo: 'BK-9', status: 'จอง', bookingDeposit: 5000 },
  ]
  it('parses slip, BE year, ref last 4, no knowledge', () => {
    const r = parseDocReply(JSON.stringify({ category: 'payment_slip', title: 'สลิป', summary: 'โอน 5,000', slip: { amount: '5,000.00', paidAt: '2569-12-20 14:05', bank: 'กสิกร', ref: '0123456789ABCD', toName: 'บจก. ทดสอบ' }, customer: { name: 'น.ส.วิภา สุขใจ' } }))
    expect(r.slip).toMatchObject({ amount: 5000, paidAt: '2026-12-20T14:05', ref: 'ABCD' })
    expect(r.customer.name).toBe('วิภา สุขใจ')
    expect(defaultSavePlan(r)).toMatchObject({ customer: true, knowledge: false })
    expect(slipLine(r.slip)).toBe('💸 สลิปโอน 5,000 บาท · 20/12/2569 14:05 · กสิกร → บจก. ทดสอบ · อ้างอิง …ABCD')
    expect(customerNoteText(r)).toContain('💸 สลิปโอน 5,000 บาท')
  })
  it('matches the open booking whose deposit/down equals the slip', () => {
    const p = slipBookingPlan({ amount: 5000, paidAt: '2026-12-20T14:05', bank: 'กสิกร', ref: 'ABCD' }, c, bks, { today: '2026-12-21' })
    expect(p.booking.id).toBe('B1')
    expect(p.data).toMatchObject({ paymentVerifyStatus: 'รอการเงินยืนยัน', paymentVerifyRequestedAt: '2026-12-21', paymentSlip: { amount: 5000, ref: 'ABCD', via: 'ai-doc' } })
    expect(p.before).toEqual({ paymentVerifyStatus: null, paymentVerifyRequestedAt: null, paymentSlip: null })
    expect(slipDoneLine(p, 'วิภา สุขใจ')).toBe('💸 แจ้งการเงินตรวจยอดโอนแล้ว — ใบจอง BK-001 วิภา สุขใจ (ตรงกับเงินจอง)')
    expect(slipBookingPlan({ amount: 150000 }, c, bks).match).toBe('ตรงกับเงินดาวน์')
    expect(slipBookingPlan({ amount: 7000 }, c, bks).match).toContain('⚠️ ไม่ตรงกับเงินจอง 5,000 / ดาวน์ 150,000')
  })
  it('no open booking / already verified / many', () => {
    expect(slipBookingPlan({ amount: 5000 }, { id: 'Z', firstName: 'ไม่มี' }, bks).booking).toBeNull()
    expect(slipBookingPlan({ amount: 10000 }, c, bks.filter(b => b.id === 'B2')).verified).toBe(true)
    const two = [...bks, { id: 'B4', custName: 'วิภา สุขใจ', bookingNo: 'BK-004', status: 'จอง', bookingDeposit: 8000 }]
    expect(slipBookingPlan({ amount: 1 }, c, two)).toMatchObject({ booking: null, many: true })
    expect(slipBookingPlan({ amount: 8000 }, c, two).booking.id).toBe('B4')
    expect(slipBookingPlan({ amount: 5000 }, { id: 'C9', firstName: 'อื่น', phone: '0899999999' }, bks).booking.id).toBe('X')
  })
})

describe('finance result follow-up (v1.0.2534)', async () => {
  const { finResultPlan, finResultFollowup } = await import('./docReader.js')
  const c = { id: 'C1', firstName: 'วิภา', lastName: 'สุขใจ', phone: '0812345678', assignedTo: 'บี' }
  const apps = [{ id: 'B', custName: 'วิภา สุขใจ', customerId: 'C1', bank: 'KBank', status: 'pending', submittedDate: '2026-12-10', vehicle: 'DEEPAL S07' }]
  it('approved / rejected / conditional → today call for the seller', () => {
    const ok = finResultFollowup(finResultPlan({ result: 'approved', bank: 'KBank' }, c, apps, { today: '2026-12-21' }), c, { today: '2026-12-21' })
    expect(ok).toMatchObject({ customerId: 'C1', salesperson: 'บี', dueDate: '2026-12-21', status: 'pending', vehicleModel: 'DEEPAL S07', finResult: 'approved' })
    expect(ok.note).toBe('🏦 ไฟแนนซ์ KBank อนุมัติแล้ว — โทรแจ้งข่าวดี นัดวันเซ็นสัญญา + ทำใบจอง')
    expect(finResultFollowup(finResultPlan({ result: 'rejected', bank: 'KBank' }, c, apps, { today: '2026-12-21' }), c, { today: '2026-12-21' }).note).toContain('ไม่ผ่าน')
    const cd = finResultFollowup(finResultPlan({ result: 'conditional', bank: 'KBank', conditions: 'เพิ่มผู้ค้ำ 1 คน' }, c, apps, { today: '2026-12-21' }), c, { today: '2026-12-21' })
    expect(cd.note).toBe('🏦 ไฟแนนซ์ KBank ขอเพิ่ม: เพิ่มผู้ค้ำ 1 คน — แจ้งลูกค้าเตรียม')
    expect(finResultFollowup(null, c, { today: '2026-12-21' })).toBeNull()
  })
})

describe('insurance policies (v1.0.2536)', async () => {
  const { parseDocReply, insurancePlan, insuranceLine, defaultSavePlan } = await import('./docReader.js')
  const c = { id: 'C1', firstName: 'วิภา', lastName: 'สุขใจ', phone: '0812345678', assignedTo: 'บี' }
  it('parses policy (BE dates, type words)', () => {
    const r = parseDocReply(JSON.stringify({ category: 'insurance_policy', title: 'กรมธรรม์', insurance: { insurer: 'วิริยะ', policyNo: 'V-123', type: 'ชั้น 2+', premium: '12,500', startDate: '2569-01-15', expiryDate: '2570-01-15', plate: '1กข 1234', province: 'กรุงเทพมหานคร', year: 2565 }, customer: { name: 'วิภา สุขใจ' } }))
    expect(r.insurance).toMatchObject({ type: 'class2plus', premium: 12500, startDate: '2026-01-15', expiryDate: '2027-01-15', year: 2022 })
    expect(defaultSavePlan(r)).toMatchObject({ customer: true, knowledge: false })
    expect(insuranceLine(r.insurance, '2026-12-21')).toBe('🛡️ ประกันชั้น 2+ วิริยะ · 1กข 1234 กรุงเทพมหานคร · เบี้ย 12,500 · หมด 15/01/2570 (อีก 25 วัน — ชวนต่อได้เลย)')
    expect(parseDocReply(JSON.stringify({ category: 'insurance_policy', insurance: { type: 'พ.ร.บ.' } })).insurance.type).toBe('compulsory')
  })
  it('create / renew existing / same / no expiry', () => {
    const v = { insurer: 'วิริยะ', policyNo: 'V-124', type: 'class1', premium: 18000, startDate: '2026-12-01', expiryDate: '2027-12-01', plate: '1กข 1234', province: 'กรุงเทพมหานคร' }
    const p = insurancePlan(v, c, [], { by: 'ซี' })
    expect(p.create).toMatchObject({ customerId: 'C1', customerName: 'วิภา สุขใจ', vehiclePlate: '1กข 1234 กรุงเทพมหานคร', type: 'class1', expiryDate: '2027-12-01', salesperson: 'บี', status: 'renewed' })
    const old = [{ id: 'I1', vehiclePlate: '1กข-1234 กทม', type: 'class1', expiryDate: '2026-12-01', premium: 17000 }]
    const r = insurancePlan(v, c, old)
    expect(r).toMatchObject({ id: 'I1', patch: { expiryDate: '2027-12-01', premium: 18000, customerId: 'C1' }, before: { expiryDate: '2026-12-01', premium: 17000 } })
    expect(insurancePlan(v, c, [{ id: 'I2', policyNo: 'v124', expiryDate: '2027-12-01' }]).same).toBe(true)
    expect(insurancePlan({ ...v, expiryDate: '' }, c, [])).toBeNull()
  })
})

describe('customerDocsHad (v1.0.2539)', async () => {
  const { customerDocsHad } = await import('./docReader.js')
  it('saved docs of this customer, newest first, one per kind', () => {
    const docs = [
      { category: 'customer_doc', title: 'บัตรประชาชน', status: 'saved', savedTo: { customerId: 'c1' }, createdAt: '2026-12-19T03:00:00Z' },
      { category: 'customer_doc', title: 'บัตรประชาชน', status: 'saved', savedTo: { customerId: 'c1' }, createdAt: '2026-12-18T03:00:00Z' },
      { category: 'payment_slip', title: 'สลิป', status: 'saved', savedTo: { customerId: 'c1' }, createdAt: '2026-12-20T03:00:00Z' },
      { category: 'customer_doc', title: 'สลิปเงินเดือน', status: 'read', savedTo: {}, createdAt: '2026-12-20T03:00:00Z' },
      { category: 'customer_doc', title: 'อื่น', status: 'saved', savedTo: { customerId: 'c2' }, createdAt: '2026-12-20T03:00:00Z' },
    ]
    expect(customerDocsHad(docs, 'c1')).toEqual([{ icon: '💸', what: 'สลิปโอนเงิน (เงินจอง/ดาวน์)', date: '20/12/2569' }, { icon: '🪪', what: 'บัตรประชาชน', date: '19/12/2569' }])
    expect(customerDocsHad(docs, '')).toEqual([])
  })
})

describe('chat screenshots (v1.0.2541)', async () => {
  const { parseDocReply, chatLines, chatCustomerPatch, defaultSavePlan } = await import('./docReader.js')
  it('parses chat, lines, patch fills only empty fields and raises heat', () => {
    const r = parseDocReply(JSON.stringify({ category: 'chat_capture', title: 'แชตลูกค้า', chat: { model: 'DEEPAL S07', color: 'ขาว', budget: '1,100,000', downPct: 20, when: 'ต้นเดือนหน้า', interest: 'HOT', questions: 'ดาวน์ต่ำสุดเท่าไหร่', objections: ['กลัวค่างวดสูง'], nextStep: 'ส่งตารางผ่อนดาวน์ 15%', reply: 'สวัสดีครับ ...ครับ' }, customer: { name: 'Wipa' } }))
    expect(r.chat).toMatchObject({ budget: 1100000, interest: 'hot', questions: ['ดาวน์ต่ำสุดเท่าไหร่'] })
    expect(defaultSavePlan(r)).toMatchObject({ customer: true, knowledge: false })
    expect(chatLines(r.chat)).toEqual(['💬 ลูกค้าอยากได้: 🚗 DEEPAL S07 · 🎨 ขาว · 💰 งบ 1,100,000 · ดาวน์ 20% · 🗓️ ต้นเดือนหน้า · 🔥 Hot', '❓ ยังไม่ได้ตอบ: ดาวน์ต่ำสุดเท่าไหร่', '⚠️ กังวล: กลัวค่างวดสูง', '👉 ส่งตารางผ่อนดาวน์ 15%'])
    expect(chatCustomerPatch(r.chat, { interestedModel: 'S05', temperature: 'warm' })).toEqual({ interestedColor: 'ขาว', budget: 1100000, temperature: 'hot' })
    expect(chatCustomerPatch({ ...r.chat, interest: 'cold' }, { temperature: 'hot', interestedModel: 'x', interestedColor: 'y', budget: 1 })).toEqual({})
  })
})

describe('docHistMatch (v1.0.2628)', () => {
  const h = { title: 'ใบอนุมัติไฟแนนซ์', summary: 'ธนาคารอนุมัติ', keyPoints: ['ดอกเบี้ย 2.59%'], fileName: 'scan.pdf', savedTo: { customerName: 'สมชาย ใจดี' }, customer: { phone: '081-234-5678' }, rival: { dealer: 'โชว์รูม ก', model: 'Atto 3' } }
  it('empty query matches all', () => { expect(docHistMatch(h, '')).toBe(true) })
  it('all words must match', () => {
    expect(docHistMatch(h, 'สมชาย ไฟแนนซ์')).toBe(true)
    expect(docHistMatch(h, 'สมชาย ประกัน')).toBe(false)
    expect(docHistMatch(h, 'atto')).toBe(true)
  })
  it('phone digits match with or without dashes', () => {
    expect(docHistMatch(h, '0812345678')).toBe(true)
    expect(docHistMatch(h, '2345678')).toBe(true)
  })
})

describe('mergeImageGroups (v1.0.2629)', () => {
  const k = f => f.kind
  const img = n => ({ name: `p${n}.jpg`, kind: 'image' })
  it('off → each file alone', () => { expect(mergeImageGroups([img(1), img(2)], false, k).length).toBe(2) })
  it('on → images together, others alone', () => {
    const g = mergeImageGroups([img(1), { name: 'a.pdf', kind: 'pdf' }, img(2), img(3)], true, k)
    expect(g.map(x => x.files.length)).toEqual([1, 3])
    expect(g[1].files.map(f => f.name)).toEqual(['p1.jpg', 'p2.jpg', 'p3.jpg'])
  })
  it('one image stays single', () => { expect(mergeImageGroups([img(1)], true, k)).toEqual([{ files: [img(1)] }]) })
  it('splits evenly above max', () => { expect(mergeImageGroups(Array.from({ length: 8 }, (_, i) => img(i)), true, k, 6).map(x => x.files.length)).toEqual([4, 4]) })
  it('mergedName', () => {
    expect(mergedName([img(1), img(2), img(3)])).toBe('p1.jpg + อีก 2 รูป (รวม 3 หน้า)')
    expect(mergedName([img(1)])).toBe('p1.jpg')
  })
})

describe('receipt → expense claim (v1.0.2631)', () => {
  it('parseDocReply keeps receipt fields', () => {
    const r = parseDocReply(JSON.stringify({ category: 'receipt', title: 'ใบเสร็จน้ำมัน', receipt: { vendor: 'PTT', amount: '1,200.50', date: '2569-12-20', cat: 'Fuel', what: 'เติมน้ำมันรถโชว์', vat: true } }))
    expect(r.receipt).toEqual({ vendor: 'PTT', amount: 1200.5, date: '2026-12-20', cat: 'fuel', what: 'เติมน้ำมันรถโชว์', vat: true })
  })
  it('unknown cat → other; non-receipt has none', () => {
    expect(parseDocReply(JSON.stringify({ category: 'receipt', receipt: { amount: 50, cat: 'xyz' } })).receipt.cat).toBe('other')
    expect(parseDocReply(JSON.stringify({ category: 'knowledge' })).receipt).toBe(null)
  })
  it('receiptClaim builds pending claim; future date → today; no amount → null', () => {
    const c = receiptClaim({ vendor: 'PTT', amount: 1200, date: '2027-01-05', cat: 'fuel', what: 'น้ำมัน' }, { staff: 'วิภา', today: '2026-12-21' })
    expect(c).toMatchObject({ staffName: 'วิภา', cat: 'fuel', amount: 1200, date: '2026-12-21', status: 'pending', desc: 'น้ำมัน (PTT)', receipt: true })
    expect(receiptClaim({ amount: 0 }, { today: '2026-12-21' })).toBe(null)
  })
  it('receiptClaimDup finds same person/amount/date, ignores cancelled', () => {
    const c = { staffName: 'วิภา', amount: 1200, date: '2026-12-20' }
    expect(receiptClaimDup(c, [{ staffName: 'วิภา', amount: 1200, date: '2026-12-20', status: 'cancelled' }])).toBe(null)
    expect(receiptClaimDup(c, [{ id: 'x', staffName: 'วิภา', amount: 1200, date: '2026-12-20', status: 'pending' }]).id).toBe('x')
  })
  it('receiptLine', () => { expect(receiptLine({ vendor: 'PTT', what: 'น้ำมัน', amount: 1200, date: '2026-12-20', vat: true })).toBe('🧾 PTT · น้ำมัน · 1,200 บาท · 20/12/2569 · ใบกำกับภาษีเต็มรูป') })
})

describe('truncated AI reply (v1.0.2633)', () => {
  const full = { category: 'lead_list', title: 'ใบลงทะเบียนบูธ', summary: 'รายชื่อ', leads: [{ name: 'ก ข', phone: '0811111111' }, { name: 'ค ง', phone: '0822222222' }, { name: 'จ ฉ', phone: '0833333333' }] }
  const txt = JSON.stringify(full)
  it('repairJson keeps complete items before the cut', () => {
    const cut = txt.slice(0, txt.indexOf('0833') + 2)
    const r = repairJson(cut)
    expect(r.title).toBe('ใบลงทะเบียนบูธ')
    expect(r.leads.slice(0, 2).map(x => x.phone)).toEqual(['0811111111', '0822222222'])
    expect(r.leads[2]?.phone).toBeUndefined()
  })
  it('cut inside a string with escaped quote', () => {
    expect(repairJson('{"category":"knowledge","title":"a \\"b\\" c","summary":"ยาวมากก')).toEqual({ category: 'knowledge', title: 'a "b" c' })
  })
  it('parseDocReply marks partial; full reply not partial', () => {
    const r = parseDocReply('```json\n' + txt.slice(0, txt.length - 40))
    expect(r.category).toBe('lead_list')
    expect(r.partial).toBe(true)
    expect(parseDocReply(txt).partial).toBeUndefined()
  })
  it('garbage → null', () => { expect(repairJson('no json')).toBe(null) })
})

describe('stock_list (v1.0.2637)', () => {
  const r = parseDocReply(JSON.stringify({ category: 'stock_list', title: 'ใบแจ้งรถเข้า', cars: [
    { brand: 'DEEPAL', model: 'S07', variant: 'Pro', color: 'Pearl White', vin: 'lvv-123456789abcdef', eta: '2569-12-28' },
    { brand: 'DEEPAL', model: 'S07', color: 'Black', vin: 'LVV0000000000AAAA', arrived: true },
    { brand: 'DEEPAL', model: 'L07', color: 'Grey', vin: 'LVV0000000000BBBB' },
    { brand: 'DEEPAL', model: 'S07', color: 'Black', vin: 'LVV0000000000AAAA' },
  ] }))
  it('parse: VIN cleaned, BE→CE, dupes dropped, no KB', () => {
    expect(r.cars.length).toBe(3)
    expect(r.cars[0]).toMatchObject({ vin: 'LVV123456789ABCDE', eta: '2026-12-28', arrived: false })
    expect(defaultSavePlan(r)).toMatchObject({ knowledge: false, stock: true })
  })
  it('plan: first-come booking per model+color, known VINs skipped from fresh', () => {
    const bookings = [
      { id: 'b2', custName: 'ข', model: 'S07', colorOut: 'ขาว', status: 'ยอดจองคงค้าง', bookingDate: '2026-12-10', salesName: 'วิภา' },
      { id: 'b1', custName: 'ก', model: 'DEEPAL S07', colorOut: 'ขาวมุก', status: 'ยอดจองคงค้าง', bookingDate: '2026-12-01', salesName: 'บี', bookingNo: 'BK1' },
      { id: 'b3', custName: 'ค', model: 'S07', colorOut: 'ดำ', status: 'ส่งมอบแล้ว', bookingDate: '2026-11-01' },
    ]
    const p = stockListPlan(r.cars, { bookings, vehicles: [{ vin: 'LVV0000000000BBBB' }] })
    expect(p.matches.map(m => m.booking.id)).toEqual(['b1'])
    expect(p.fresh.length).toBe(2)
    expect(p.known).toBe(1)
    const lines = stockListLines(p, r.cars).join('\n')
    expect(lines).toContain('🔑 ตรงกับลูกค้าที่จองรอรถ 1 คน')
    expect(lines).toContain('ก (เซลส์ บี) ← DEEPAL S07 Pro · สีPearl White · ตัวถัง …9ABCDE · ถึง 28/12/2569')
    expect(stockMatchNotice(p.matches[0]).body).toContain('ใบจอง BK1')
  })
  it('receivingRows', () => {
    const rows = receivingRows(r.cars.slice(0, 2), { today: '2026-12-21' })
    expect(rows[0]).toMatchObject({ status: 'transit', eta: '2026-12-28', pdiStatus: 'pending', source: 'ai-doc', year: 2026 })
    expect(rows[1]).toMatchObject({ status: 'arrived', arrivedDate: '2026-12-21' })
  })
})

describe('docOwnerNotice (v1.0.2638)', () => {
  const r = { category: 'payment_slip', title: 'สลิปเงินจอง', summary: 'โอน 20,000 บาท' }
  it('tells the assigned seller when someone else saves', () => {
    const n = docOwnerNotice(r, { id: 'c1', firstName: 'มานี', lastName: 'ใจดี', assignedTo: 'วิภา' }, 'แอดมินฝน', { lines: ['💸 แจ้งการเงินแล้ว <a data-go="/x">เปิด</a>', '🪪 บันทึกในแฟ้ม มานี'] })
    expect(n.names).toEqual(['วิภา'])
    expect(n.title).toBe('📥 แอดมินฝน บันทึกสลิปโอนเงิน (เงินจอง/ดาวน์)ของ มานี ใจดี')
    expect(n.body).toBe('สลิปเงินจอง\nโอน 20,000 บาท\n💸 แจ้งการเงินแล้ว เปิด')
  })
  it('same seller or no owner → null', () => {
    expect(docOwnerNotice(r, { assignedTo: 'คุณวิภา' }, 'วิภา')).toBe(null)
    expect(docOwnerNotice(r, {}, 'วิภา')).toBe(null)
  })
})

describe('chatFollowup (v1.0.2639)', () => {
  const c = { id: 'c1', firstName: 'มานี', lastName: 'ใจดี', phone: '081', assignedTo: 'วิภา' }
  const v = { model: 'S07', questions: ['ดาวน์ต่ำสุดเท่าไหร่'], nextStep: 'ส่งตารางค่างวด' }
  it('creates today follow-up for open questions', () => {
    expect(chatFollowup(v, c, { today: '2026-12-21' })).toMatchObject({ customerId: 'c1', salesperson: 'วิภา', dueDate: '2026-12-21', type: 'line', note: '💬 ตอบคำถามลูกค้า: ดาวน์ต่ำสุดเท่าไหร่ · ส่งตารางค่างวด' })
  })
  it('skips when nothing to do or an open follow-up exists', () => {
    expect(chatFollowup({ model: 'S07' }, c, { today: '2026-12-21' })).toBe(null)
    expect(chatFollowup(v, c, { today: '2026-12-21', followups: [{ customerId: 'c1', status: 'pending', dueDate: '2026-12-22' }] })).toBe(null)
    expect(chatFollowup(v, c, { today: '2026-12-21', followups: [{ customerId: 'c1', status: 'pending', dueDate: '2026-12-30' }] })).not.toBe(null)
  })
})

describe('birthDate from ID card (v1.0.2640)', () => {
  const y = new Date().getFullYear()
  it('keeps adult birth dates (BE → CE), drops implausible', () => {
    expect(parseDocReply(JSON.stringify({ category: 'customer_doc', customer: { name: 'มานี', birthDate: `${y - 30 + 543}-05-17` } })).customer.birthDate).toBe(`${y - 30}-05-17`)
    expect(parseDocReply(JSON.stringify({ category: 'customer_doc', customer: { name: 'มานี', birthDate: `${y - 2}-05-17` } })).customer.birthDate).toBe('')
    expect(parseDocReply(JSON.stringify({ category: 'customer_doc', customer: { name: 'มานี' } })).customer.birthDate).toBe('')
  })
})

import { parseTarget, targetPlan, targetLines } from './docReader.js'
describe('v1.0.2643 sales_target', () => {
  it('parses months, BE year, total split', () => {
    const r = parseDocReply(JSON.stringify({ category: 'sales_target', title: 'เป้า', target: { year: 2570, months: [{ month: 1, units: 12, amount: 12000000 }, { month: 2, units: '15' }, { month: 13, units: 9 }], kind: 'retail', byModel: [{ model: 'S07', units: 5 }] } }))
    expect(r.category).toBe('sales_target')
    expect(r.target.year).toBe(2027)
    expect(r.target.units.slice(0, 3)).toEqual([12, 15, 0])
    expect(r.target.amounts[0]).toBe(12000000)
    expect(defaultSavePlan(r)).toMatchObject({ target: true, knowledge: false })
    expect(parseTarget({ year: 2027, total: 125 }).units).toEqual([10, 10, 10, 10, 10, 10, 10, 11, 11, 11, 11, 11])
    expect(parseTarget({ year: 2027 })).toBe(null)
    expect(parseTarget({ months: [{ month: 3, units: 4 }] }, '2027-01-01').year).toBe(2027)
  })
  it('plan keeps months the doc does not give, lists changes', () => {
    const t = parseTarget({ year: 2027, months: [{ month: 1, units: 12 }, { month: 2, units: 10 }] })
    const p = targetPlan(t, { units: [10, 10, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9], targets: Array(12).fill(5) })
    expect(p.units.slice(0, 3)).toEqual([12, 10, 9])
    expect(p.changed).toEqual([{ m: 1, old: 10, now: 12 }])
    expect(p.targets[0]).toBe(5)
    expect(targetLines(t, p).join('\n')).toContain('ม.ค. 10→12')
    const fresh = targetPlan(t, null)
    expect(fresh.had).toBe(false)
    expect(targetLines(t, fresh).join('\n')).toContain('ยังไม่ได้ตั้งเป้า')
    expect(targetLines(t, targetPlan(t, { units: p.units })).join('\n')).toContain('ตรงกับเป้า')
  })
})

import { isOurShop, ownQuoteRecord, ownQuoteLine } from './docReader.js'
describe('v1.0.2645 own_quote', () => {
  const shop = 'บริษัท เอส.เค. ออโต้ กรุ๊ป จำกัด'
  it('rival_quote from our own shop becomes own_quote in quote field', () => {
    const r = parseDocReply(JSON.stringify({ category: 'rival_quote', rival: { dealer: 'เอส.เค. ออโต้ กรุ๊ป (บางบัวทอง)', brand: 'DEEPAL', model: 'S07', price: 1199000, discount: 50000, sales: 'วิภา' }, customer: { name: 'มานี ใจดี' } }), { shop })
    expect(r.category).toBe('own_quote')
    expect(r.rival).toBe(null)
    expect(r.quote.price).toBe(1199000)
    expect(defaultSavePlan(r).knowledge).toBe(false)
    expect(customerNoteText(r)).toContain('📄 ใบเสนอของเรา')
    const other = parseDocReply(JSON.stringify({ category: 'rival_quote', rival: { dealer: 'DEEPAL รามอินทรา', model: 'S07', price: 1 } }), { shop })
    expect(other.category).toBe('rival_quote')
    expect(isOurShop('', shop)).toBe(false)
    expect(isOurShop('DEEPAL รามอินทรา', 'DEEPAL')).toBe(false)
    expect(isOurShop('DEEPAL รามอินทรา', 'DEEPAL บางบัวทอง')).toBe(false)
    expect(isOurShop('DEEPAL บางบัวทอง', 'DEEPAL บางบัวทอง')).toBe(true)
  })
  it('ownQuoteRecord builds a sent quotation and skips duplicates', () => {
    const c = { id: 'c1', firstName: 'มานี', lastName: 'ใจดี', phone: '0811111111', assignedTo: 'วิภา' }
    const v = { brand: 'DEEPAL', model: 'S07', price: 1199000, discount: 50000, downPct: 20, months: 60, rate: 2.49, validTo: '' }
    const r = ownQuoteRecord(v, c, { today: '2026-12-21' }).record
    expect(r).toMatchObject({ customerId: 'c1', status: 'sent', basePrice: 1199000, finalPrice: 1149000, term: 60, salesperson: 'วิภา', validUntil: '2027-01-20', via: 'ai-doc' })
    expect(r.downPayment).toBe(229800)
    expect(ownQuoteRecord(v, c, { today: '2026-12-21', quotes: [{ customerId: 'c1', model: 'S07', basePrice: 1199000, createdDate: '2026-12-18' }] }).dup).toBeTruthy()
    expect(ownQuoteRecord({ ...v, price: 0 }, c, { today: '2026-12-21' })).toBe(null)
    expect(ownQuoteLine(v)).toMatch(/^📄 ใบเสนอของเรา · DEEPAL S07/)
  })
})

import { tradeInPlan as tradeInPlan2647 } from './docReader.js'
describe('v1.0.2647 trade-in appraisal price', () => {
  const tradeInPlan = tradeInPlan2647
  it('appraisal sheet fills offer on open appraisal, creates offered when none', () => {
    const r = parseDocReply(JSON.stringify({ category: 'trade_in', car: { brand: 'Honda', model: 'City', year: 2018, offer: '320,000', market: 350000, loanLeft: 80000, grade: 'b' }, customer: { name: 'มานี ใจดี' } }))
    expect(r.car).toMatchObject({ offer: 320000, market: 350000, loanLeft: 80000, grade: 'B' })
    const c = { id: 'c1', firstName: 'มานี', lastName: 'ใจดี' }
    const p1 = tradeInPlan(r.car, c, [{ id: 't1', customerId: 'c1', oldCar: 'Honda City', status: 'appraisal', offerPrice: 0 }], { today: '2026-12-21' })
    expect(p1).toMatchObject({ id: 't1', offered: true, patch: { offerPrice: 320000, marketPrice: 350000, outstandingLoan: 80000, status: 'offered', grade: 'B' } })
    const p2 = tradeInPlan(r.car, c, [{ id: 't1', customerId: 'c1', oldCar: 'Honda City', status: 'offered', offerPrice: 300000 }], { today: '2026-12-21' })
    expect(p2?.patch?.offerPrice).toBeUndefined()
    const p3 = tradeInPlan(r.car, c, [], { today: '2026-12-21' })
    expect(p3.create).toMatchObject({ offerPrice: 320000, status: 'offered', grade: 'B' })
  })
})

import { affordForDoc } from './docReader.js'
describe('v1.0.2648 affordForDoc', () => {
  it('uses latest quote, else interested model, only for income docs', () => {
    const r = { category: 'customer_doc', customer: { income: 35000 } }
    const c = { id: 'c1', interestedModel: 'DEEPAL S07' }
    const qs = [{ customerId: 'c1', finalPrice: 1149000, downPayment: 229800, term: 60, rate: 2.49, vehicleLabel: 'DEEPAL S07', createdDate: '2026-12-20' }]
    expect(affordForDoc(r, c, qs, { today: '2026-12-21' })).toContain('สูงไป')
    expect(affordForDoc(r, c, [], { today: '2026-12-21' })).toContain('รุ่นที่สนใจ')
    expect(affordForDoc({ category: 'customer_doc', customer: {} }, c, qs, { today: '2026-12-21' })).toBe('')
    expect(affordForDoc(r, { id: 'c2' }, qs, { today: '2026-12-21' })).toContain('ผ่อนไหวราว 14,000')
  })
})

import { customerPromoText } from './docReader.js'
describe('v1.0.2650 customerPromoText', () => {
  it('customer-facing only, nothing internal', () => {
    const t = customerPromoText([{ type: 'brand', brand: 'DEEPAL', models: 'S07', amount: 30000, dateTo: '2026-12-31' }, { type: 'margin', amount: 9999 }, { type: 'sales', amount: 7777 }, { type: 'finance', financeCo: 'กสิกร', rates: [{ down: 25, months: 48, rate: 0 }] }], { today: '2026-12-21' })
    expect(t).toContain('ส่วนลด 30,000 บาท')
    expect(t).toContain('ดอกเบี้ย 0% 48 งวด')
    expect(t).toContain('ถึง 31/12/2569')
    expect(t).not.toMatch(/9,999|7,777/)
    expect(customerPromoText([{ type: 'margin', amount: 1 }])).toBe('')
    expect(customerPromoText([{ type: 'brand', amount: 1, dateTo: '2026-01-01' }], { today: '2026-12-21' })).toBe('')
  })
})

import { officeImages, officeTextThin } from './docReader.js'
describe('v1.0.2653 images embedded in Word/PowerPoint', () => {
  it('pulls big images in order, skips logos', async () => {
    const big = 'x'.repeat(20000)
    const z = makeZip({ 'ppt/slides/slide1.xml': '<p:sld/>', 'ppt/media/image2.png': big, 'ppt/media/image10.jpeg': big, 'ppt/media/image1.png': 'tiny', 'ppt/media/image3.emf': big })
    const imgs = await officeImages(z, 'pptx')
    expect(imgs.map(x => [x.name, x.mimeType, x.bytes.length])).toEqual([['image2.png', 'image/png', 20000], ['image10.jpeg', 'image/jpeg', 20000]])
    expect((await officeImages(z, 'word')).length).toBe(0)
    expect(officeTextThin('--- สไลด์ 1 ---\n\n--- สไลด์ 2 ---')).toBe(true)
    expect(officeTextThin('ก'.repeat(2000))).toBe(false)
  })
})

import { zipDocFiles, isZipFile } from './docReader.js'
describe('v1.0.2654 zip of documents', () => {
  it('expands readable files only', async () => {
    const z = makeZip({ 'งาน/rate.csv': 'a,b\n1,2', 'งาน/run.exe': 'x', '__MACOSX/._rate.csv': 'x', 'งาน/': '', 'note.txt': 'สวัสดี' })
    const r = await zipDocFiles(z)
    expect(r.files.map(x => x.name)).toEqual(['rate.csv', 'note.txt'])
    expect(new TextDecoder().decode(r.files[1].bytes)).toBe('สวัสดี')
    expect(isZipFile({ name: 'เอกสาร.ZIP' })).toBe(true)
    expect(isZipFile({ name: 'a.pdf', type: 'application/pdf' })).toBe(false)
  })
})

import { chunkText } from './docReader.js'
describe('v1.0.2656 chunkText', () => {
  it('splits long tables keeping sheet + header row', () => {
    const rows = ['=== ชีต: ราคา (900 แถว) ===', 'รุ่น | ราคา', ...Array.from({ length: 900 }, (_, i) => `รุ่น${i} | ${i * 1000}`)].join('\n')
    const p = chunkText(rows, 4000)
    expect(p.length).toBeGreaterThan(2)
    expect(p.every(x => x.length <= 4100)).toBe(true)
    expect(p[1].split('\n').slice(0, 2)).toEqual(['=== ชีต: ราคา (900 แถว) ===', 'รุ่น | ราคา'])
    expect(chunkText('สั้น')).toEqual(['สั้น'])
    expect(chunkText(rows, 4000, 2).length).toBe(2)
  })
})

describe('docNewCustomer (v1.0.2905)', () => {
  const res = { category: 'chat_capture', customer: { name: 'คุณสมใจ ใหม่มาก', phone: '+66 89-555-1234', income: 45000 }, chat: { model: 'S05', interest: 'hot' } }
  it('ชื่อ+มือถือครบ และไม่มีใครคล้ายในระบบ → เพิ่มลูกค้าใหม่ให้', () => {
    expect(docNewCustomer(res, { candidates: [] })).toMatchObject({ name: 'สมใจ ใหม่มาก', phone: '0895551234', model: 'S05', hot: true, followups: true, extra: { monthlyIncome: 45000 } })
    expect(docNewCustomer({ ...res, category: 'rival_quote', chat: null, models: ['Atto 3'] }, null).model).toBe('')
  })
  it('มีคนคล้าย / เบอร์ไม่ครบ / ไม่มีชื่อ / ไม่ใช่เอกสารลูกค้า → ไม่เพิ่มเอง', () => {
    expect(docNewCustomer(res, { candidates: [{ id: 'a' }] })).toBe(null)
    expect(docNewCustomer({ ...res, customer: { name: 'สมใจ', phone: '08955' } }, null)).toBe(null)
    expect(docNewCustomer({ ...res, customer: { name: '', phone: '0895551234' } }, null)).toBe(null)
    expect(docNewCustomer({ ...res, category: 'lead_list' }, null)).toBe(null)
  })
})

describe('v1.0.2905: ค่างวดในแชต / นัดลองขับจากใบ / เลขถังจากตารางส่งมอบ', () => {
  it('chatMoney: ผ่อนไหวต่อเดือน ไม่ใช่งบซื้อรถ', () => {
    expect(chatMoney(12000, 0)).toEqual({ budget: 0, monthly: 12000 })
    expect(chatMoney(900000, 15000)).toEqual({ budget: 900000, monthly: 15000 })
    expect(chatMoney(0, 0)).toEqual({ budget: 0 })
  })
  it('tdFormDrive: ครบ = ลงนัด · ขาดเวลา/เวลาชน = ไม่ลงเอง', () => {
    const c = { id: 'c1', firstName: 'สมใจ', lastName: 'ใหม่', phone: '0895551234', assignedTo: 'บี' }, td = { date: '2026-12-24', time: '14:00', model: 'S05', signed: true }, o = { today: '2026-12-23', staff: 'ซี' }
    expect(tdFormDrive(td, c, [], o)).toMatchObject({ customerId: 'c1', staff: 'บี', status: 'scheduled', formSigned: true, time: '14:00' })
    expect(tdFormDrive({ ...td, time: '' }, c, [], o)).toBe(null)
    expect(tdFormDrive(td, c, [{ date: '2026-12-24', time: '14:00', status: 'scheduled' }], o)).toBe(null)
    expect(tdFormDrive({ ...td, date: '2020-12-24' }, c, [], o)).toBe(null)
  })
  it('planVinFills: เติมเฉพาะใบที่ยังว่าง และเลขยังไม่มีใครใช้', () => {
    const vin = 'LVTDB7654321AAA01', b = { id: 'b1', custName: 'สมใจ ใหม่', status: 'จอง' }
    const dp = deliveryPlanCheck([{ custName: 'สมใจ ใหม่', vin, date: '2026-12-29' }], [b])
    expect(planVinFills(dp, [b])).toEqual([{ b, fill: { vin } }])
    expect(planVinFills(dp, [b, { id: 'b2', vin, status: 'จอง' }])).toEqual([])
  })
})
