// (v1.0.2627) แบ่ง PDF ใหญ่เป็นช่วงหน้า
import { describe, it, expect } from 'vitest'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { splitPdf, partName } from './pdfSplit.js'

async function makePdf(pages, pad = 0) {
  const d = await PDFDocument.create()
  const font = await d.embedFont(StandardFonts.Helvetica)
  for (let i = 0; i < pages; i++) {
    const p = d.addPage([300, 300]); p.drawText(`Page ${i + 1} ` + 'x'.repeat(pad), { x: 10, y: 150, size: 6, font, maxWidth: 280, lineHeight: 7 })
  }
  return d.save({ useObjectStreams: false })
}

describe('splitPdf', () => {
  it('splits into parts under the limit, keeps page order', async () => {
    const buf = await makePdf(12, 3000)
    const { parts, total, rest } = await splitPdf(buf, Math.floor(buf.length / 3))
    expect(total).toBe(12); expect(rest).toBe(0)
    expect(parts.length).toBeGreaterThanOrEqual(3)
    expect(parts[0].from).toBe(1); expect(parts.at(-1).to).toBe(12)
    for (let i = 1; i < parts.length; i++) expect(parts[i].from).toBe(parts[i - 1].to + 1)
    for (const p of parts) { expect(p.bytes.length).toBeLessThanOrEqual(Math.floor(buf.length / 3)); expect((await PDFDocument.load(p.bytes)).getPageCount()).toBe(p.to - p.from + 1) }
  })
  it('stops at maxParts and reports the rest', async () => {
    const buf = await makePdf(10, 3000)
    const r = await splitPdf(buf, Math.floor(buf.length / 8), { maxParts: 2 })
    expect(r.parts.length).toBe(2); expect(r.rest).toBe(10 - r.parts[1].to)
  })
  it('part name', () => {
    expect(partName('โบรชัวร์.pdf', { from: 1, to: 12, total: 40 })).toBe('โบรชัวร์.pdf (หน้า 1–12 จาก 40)')
    expect(partName('a.pdf', { from: 5, to: 5, total: 9 })).toBe('a.pdf (หน้า 5 จาก 9)')
  })
})
