import { describe, it, expect } from 'vitest'
import { parseEml, decodeWords, isEmlFile } from './emlReader.js'

const b64 = s => Buffer.from(s, 'utf-8').toString('base64')
const big = Buffer.alloc(20000, 7).toString('base64')
const pdf = Buffer.from('%PDF-1.4 hello').toString('base64')
const eml = [
  'From: "=?UTF-8?B?' + b64('ฝ่ายขาย แบรนด์') + '?=" <sales@example.com>',
  'Subject: =?UTF-8?B?' + b64('แคมเปญเดือนมกราคม') + '?=',
  'Date: Mon, 22 Dec 2026 08:00:00 +0700',
  'MIME-Version: 1.0',
  'Content-Type: multipart/mixed; boundary="AAA"',
  '',
  '--AAA',
  'Content-Type: multipart/alternative; boundary="BBB"',
  '',
  '--BBB',
  'Content-Type: text/html; charset="UTF-8"',
  'Content-Transfer-Encoding: quoted-printable',
  '',
  '<p>=E0=B8=94=E0=B8=B2=E0=B8=A7=E0=B8=99=E0=B9=8C 0%</p><table><tr><td>S07</td><td>50,000</td></tr></table>',
  '--BBB--',
  '--AAA',
  'Content-Type: image/png; name="logo.png"',
  'Content-Disposition: inline; filename="logo.png"',
  'Content-Transfer-Encoding: base64',
  '',
  Buffer.alloc(500, 1).toString('base64'),
  '--AAA',
  'Content-Type: application/pdf; name="=?UTF-8?B?' + b64('โปร.pdf') + '?="',
  'Content-Disposition: attachment; filename*=UTF-8\'\'%E0%B9%82%E0%B8%9B%E0%B8%A3.pdf',
  'Content-Transfer-Encoding: base64',
  '',
  pdf,
  '--AAA',
  'Content-Type: image/jpeg; name="poster.jpg"',
  'Content-Disposition: attachment; filename="poster.jpg"',
  'Content-Transfer-Encoding: base64',
  '',
  big.match(/.{1,76}/g).join('\r\n'),
  '--AAA--',
].join('\r\n')

describe('v1.0.2702 .eml', () => {
  it('detects', () => { expect(isEmlFile({ name: 'a.EML' })).toBe(true); expect(isEmlFile({ name: 'a.pdf' })).toBe(false) })
  it('decodes words', () => { expect(decodeWords('=?UTF-8?B?' + b64('ทดสอบ') + '?=')).toBe('ทดสอบ'); expect(decodeWords('=?windows-874?Q?=B7=B4?=')).toBe('ทด') })
  it('parses body + attachments, skips logo', () => {
    const r = parseEml(new TextEncoder().encode(eml))
    expect(r.subject).toBe('แคมเปญเดือนมกราคม')
    expect(r.from).toContain('ฝ่ายขาย แบรนด์')
    expect(r.text).toContain('ดาวน์ 0%'); expect(r.text).toContain('S07\t50,000')
    expect(r.files.map(f => f.name)).toEqual(['โปร.pdf', 'poster.jpg'])
    expect(new TextDecoder().decode(r.files[0].bytes)).toBe('%PDF-1.4 hello')
    expect(r.files[1].bytes.length).toBe(20000)
    expect(r.skipped).toBe(1)
  })
  it('plain single-part tis-620', () => {
    const raw = 'Subject: x\r\nContent-Type: text/plain; charset=tis-620\r\nContent-Transfer-Encoding: 8bit\r\n\r\n'
    const u8 = new Uint8Array([...Buffer.from(raw, 'latin1'), 0xb7, 0xb4, 0xca, 0xcd, 0xba])
    expect(parseEml(u8).text).toContain('ทดสอบ')
  })
})

describe('v1.0.2702 LINE .eml input', () => {
  it('text + inline image', async () => {
    const { docInput, lineDocInfo } = await import('../../workers/lineDoc.js')
    const info = lineDocInfo({ type: 'file', fileName: 'โปร.eml', fileSize: 100 })
    expect(info.kind).toBe('eml')
    const r = await docInput(info, new TextEncoder().encode(eml))
    expect(r.text).toContain('ดาวน์ 0%')
    expect(r.inlines.map(x => x.mimeType)).toEqual(['application/pdf', 'image/jpeg'])
  })
})
