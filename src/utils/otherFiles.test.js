import { describe, it, expect } from 'vitest'
import { gunzipSync, deflateRawSync } from 'zlib'
import { odfText, vcfText, iworkPreview } from './otherFiles.js'
import { parseEml, isEmlFile } from './emlReader.js'
import { fileKind } from './docReader.js'
import { realKind } from './fileSniff.js'

// zip เล็กๆ (ไม่ตรวจ crc)
function zip(files) {
  const parts = [], cd = []; let off = 0
  for (const [n, v] of Object.entries(files)) {
    const nb = Buffer.from(n), raw = Buffer.from(v), d = deflateRawSync(raw), h = Buffer.alloc(30), c = Buffer.alloc(46)
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(nb.length, 26)
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(0x800, 8); c.writeUInt16LE(8, 10); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(nb.length, 28); c.writeUInt32LE(off, 42)
    parts.push(h, nb, d); cd.push(c, nb); off += 30 + nb.length + d.length
  }
  const cdb = Buffer.concat(cd), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(files).length, 8); e.writeUInt16LE(Object.keys(files).length, 10); e.writeUInt32LE(cdb.length, 12); e.writeUInt32LE(off, 16)
  return new Uint8Array(Buffer.concat([...parts, cdb, e]))
}
// อีเมล Outlook ที่สร้างไว้ทดสอบ (หัวเรื่อง/เนื้อความไทย + แนบ 3 ไฟล์ รูปเล็ก 1)
const MSG = 'H4sIAAAAAAACA+2Z604TQRiGn9JyKvbjVEQaDyvYkGBbu8uhhBgjoRBPPwj6w38NlhWakLahxdR/XoQ34CV4JXoJeiGyOtutqRVkV0BSM08z285kZ9+Z99vdab75/Gn0y4ePia908IAwR84gfW1tIaCnVRlp1lU5chyn1exouopvjuOo+IWBCNALbsxV2wAwCESBIeAKEAMEGG7eAu55Y8C491uX7izhtvj1HRPLzvhrz/6PskWFCnUM1ilT54C3BOEqvaHWuyTks8/oj8O7SGtNec4e88xT5wmLBGWMHle/x1t7/Pbz5ClQoMYhr6hRZxeTDFkKZMkyT879Ntk48Tpznn44gL7y6Y4P/Rx53/qRAPrKq71T9dcwWfWt3xtAX4312in6pquc9a3fF0BfjfVlm36VAypUsTmgTgmbGgXeuPUaJSqUvXH9TtbT7w+gr8412vS3qVNnmyJ7J+gWmGnzo/lpcp+Qq6/ezwME5yT/m/e+6RXrVP8HA87//bgfff/PXzSAvvIp4Wv+6771W/jRV17dPGP8zY74i7c+X1b8YwH8V7FKhc43/kH8b/13PYv/Vof/iuFL9H8kgP8jbe+Ky/Bfrf9xzo+g+udNN+snN/MbaTOzYFTKdkOj0Wg0Go1Go9FoNBqNRqPRXDj/MneYs5ass/S/LknJyy1ZlSmZkiF5JgYRWZZxmZS4zElaEvKn/lvYFLEpuXn3HVYwaBAjSt7Ny9tuywsOsUlhYGFhkHd7qZrKjS9huFnyFTdb3Twa3P2Zv465Ow7Hc0MeiSXTMicLMiUPJSo5eSRp8Tv/tEzJstwWUyZkQVYlKY9lVgymJS1xGRBT4mKw5I4j5e0dGCTEkklR4+qXWYlLUrLSnEOKxbbdvYtnTRLy6xwyVNnhtc/+21Spsk+Johuv5q7JPd/XCGl8c5x/+1TYpYKKWpndwPHffFqzi5Xyzt/ePxNiyYxY0i8ZGuxTo4Gme/gOeGZI+QAqAAA='

describe('ไฟล์ชนิดอื่นๆ', () => {
  it('อีเมล Outlook .msg: เนื้อความ + ไฟล์แนบแยกถูกไฟล์ ข้ามโลโก้', () => {
    const m = parseEml(new Uint8Array(gunzipSync(Buffer.from(MSG, 'base64'))))
    expect(m.subject).toBe('ผลไฟแนนซ์ คุณทดสอบ'); expect(m.from).toBe('ฝ่ายสินเชื่อ'); expect(m.text).toContain('ยอดจัด 600,000'); expect(m.date).toContain('22 Dec 2026')
    expect(m.files.map(f => f.name)).toEqual(['ใบอนุมัติ.pdf', 'ตาราง.xlsx']); expect(m.skipped).toBe(1)
    expect(Buffer.from(m.files[0].bytes).toString().slice(0, 12)).toBe('%PDF-1.4 one'); expect(Buffer.from(m.files[1].bytes).toString()).toBe('PKsecond')
    expect(isEmlFile({ name: 'A.MSG' })).toBe(true); expect(fileKind({ name: 'a.msg' })).toBe('eml')
  })
  it('LibreOffice: ตารางและข้อความตามลำดับ', async () => {
    const x = '<office:body><office:text><text:h>ประกาศ</text:h><text:p>ลด <text:span>20,000</text:span> &amp; ฟิล์ม</text:p><table:table table:name="T1"><table:table-row><table:table-cell><text:p>รุ่น</text:p></table:table-cell><table:table-cell table:number-columns-repeated="2"/><table:table-cell><text:p>ลด</text:p></table:table-cell></table:table-row></table:table><text:p>ถึง 31/12</text:p></office:text></office:body>'
    const u8 = zip({ mimetype: 'x', 'content.xml': x })
    expect(await odfText(u8)).toBe('ประกาศ\nลด 20,000 & ฟิล์ม\n=== T1 ===\nรุ่น |  |  | ลด\nถึง 31/12')
    expect(realKind('unknown', u8).kind).toBe('odf')
  })
  it('Pages/Numbers ใช้ภาพตัวอย่าง · ไม่มีภาพบอกวิธีแก้', async () => {
    const u8 = zip({ 'Index/Document.iwa': 'x', 'preview.jpg': 'JPG' })
    expect(realKind('unknown', u8).kind).toBe('iwork'); expect((await iworkPreview(u8)).type).toBe('image/jpeg')
    await expect(iworkPreview(zip({ 'Index/Document.iwa': 'x' }))).rejects.toThrow('PDF')
  })
  it('รายชื่อ .vcf (iPhone + Android เก่า)', () => {
    const q = [...Buffer.from('มานี')].map(b => '=' + b.toString(16).toUpperCase()).join('')
    const t = vcfText(`BEGIN:VCARD\r\nVERSION:3.0\r\nFN:สมชาย ทดสอบ\r\nitem1.TEL;type=CELL:089-000-0001\r\nORG:ร้านทดสอบ;\r\nEND:VCARD\r\nBEGIN:VCARD\r\nVERSION:2.1\r\nN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:;${q};;;\r\nTEL;CELL:0890000002\r\nEND:VCARD`)
    expect(t).toContain('1. ชื่อ: สมชาย ทดสอบ · โทร: 089-000-0001 · บริษัท: ร้านทดสอบ'); expect(t).toContain('2. ชื่อ: มานี · โทร: 0890000002')
  })
})
