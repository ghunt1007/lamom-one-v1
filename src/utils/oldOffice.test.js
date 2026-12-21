// (v1.0.2626) อ่าน .xls / .doc แบบเก่า (ไฟล์ตัวอย่างสร้างจาก LibreOffice ไม่มีข้อมูลลูกค้าจริง)
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { isCfb, readCfb, xlsSheets, docText } from './oldOffice.js'

const xls = readFileSync(new URL('./__fixtures__/price.xls', import.meta.url))
const doc = readFileSync(new URL('./__fixtures__/memo.doc', import.meta.url))

describe('old Office files', () => {
  it('detects compound files', () => {
    expect(isCfb(xls)).toBe(true); expect(isCfb(new Uint8Array(600))).toBe(false)
    expect(readCfb(xls).streams).toContain('Workbook'); expect(readCfb(doc).streams).toContain('WordDocument')
  })
  it('reads Thai text, numbers, dates and formula results from .xls', () => {
    const s = xlsSheets(xls)
    expect(s[0].name).toBe('price')
    expect(s[0].rows).toEqual([
      ['รุ่น', 'ราคา', 'ดาวน์ %', 'วันที่มีผล'],
      ['DEEPAL S07 Pro', '1199000', '15', '2026-12-01'],
      ['AION V Luxury', '1099900.5', '20', '2026-12-15'],
      ['รวม', '2298900.5'],
    ])
  })
  it('reads Thai paragraphs and tables from .doc', () => {
    const t = docText(doc)
    expect(t).toContain('ประกาศแคมเปญเดือนธันวาคม')
    expect(t).toContain('ส่วนลดเงินสด 50,000 บาท สำหรับ DEEPAL S07 ถึง 31/12/2569')
    expect(t).toContain('รุ่น\tดอกเบี้ย\nS07\t0.99%')
    expect(t).toContain('Hello English line')
  })
  it('wrong file type gives a Thai error', () => {
    expect(() => xlsSheets(doc)).toThrow(/Excel/)
    expect(() => docText(xls)).toThrow(/Word/)
    expect(() => readCfb(new Uint8Array(100))).toThrow(/Office/)
  })
})

import { legacyOfficeText } from './docReader.js'
import { docInput } from '../../workers/lineDoc.js'
describe('legacyOfficeText (v1.0.2626)', () => {
  const enc = s => new TextEncoder().encode(s)
  it('real .xls / .doc', async () => {
    expect(await legacyOfficeText('xls', xls)).toContain('DEEPAL S07 Pro | 1199000 | 15 | 2026-12-01')
    expect(await legacyOfficeText('doc', doc)).toContain('ส่วนลดเงินสด 50,000 บาท')
  })
  it('.xls that is really HTML, .doc that is really RTF', async () => {
    expect(await legacyOfficeText('xls', enc('<html><body><table><tr><td>รุ่น</td><td>ราคา</td></tr><tr><td>S07</td><td>1,199,000</td></tr></table></body></html>'))).toBe('รุ่น\tราคา\nS07\t1,199,000')
    const rtf = '{\\rtf1\\ansi\\ansicpg874{\\fonttbl{\\f0 Tahoma;}}\\f0 \\\'a4\\\'d8\\\'b3 S07\\par \\u3626?\\u3656?\\u3623?\\u3609?\\u3621?\\u3604?\\cell 5%\\par}'
    expect(await legacyOfficeText('doc', enc(rtf))).toBe('คุณ S07\nส่วนลด\t5%')
  })
  it('broken file → Thai hint', async () => {
    const bad = new Uint8Array(xls); bad.fill(0, 512)
    await expect(legacyOfficeText('xls', bad)).rejects.toThrow(/บันทึกเป็น/)
  })
  it('LINE docInput reads .xls', async () => {
    expect((await docInput({ kind: 'xls' }, xls)).text).toContain('AION V Luxury')
  })
})

import { xlsRowsToImport } from './importExport.js'
describe('Excel import accepts old .xls (v1.0.2627)', () => {
  it('first row = headers', () => {
    const r = xlsRowsToImport(xlsSheets(xls)[0])
    expect(r.headers).toEqual(['รุ่น', 'ราคา', 'ดาวน์ %', 'วันที่มีผล'])
    expect(r.rows[0]).toEqual({ 'รุ่น': 'DEEPAL S07 Pro', 'ราคา': '1199000', 'ดาวน์ %': '15', 'วันที่มีผล': '2026-12-01' })
    expect(r.total).toBe(3)
  })
})
