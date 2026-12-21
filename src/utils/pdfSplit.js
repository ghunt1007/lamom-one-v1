// (v1.0.2627) PDF ใหญ่เกินที่ AI รับได้ (~7MB) → แบ่งเป็นช่วงหน้า แต่ละช่วงเล็กกว่าขีดจำกัด แล้วอ่านทีละช่วง
// ใช้ pdf-lib (โหลดเฉพาะตอนเจอ PDF ใหญ่) · คืน [{ bytes: Uint8Array, from, to, total }] เรียงตามหน้า
export const PDF_MAX_PARTS = 8

export async function splitPdf(buf, maxBytes, { maxParts = PDF_MAX_PARTS, lib } = {}) {
  const { PDFDocument } = lib || await import('pdf-lib')
  const src = await PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: false })
  const total = src.getPageCount()
  if (!total) throw new Error('PDF นี้ไม่มีหน้า')
  const size = buf.byteLength ?? buf.length
  const parts = []
  let start = 0
  // ประมาณจำนวนหน้าต่อช่วงจากขนาดเฉลี่ย แล้วลดลงครึ่งหนึ่งจนกว่าจะเล็กพอ
  let guess = Math.max(1, Math.floor((maxBytes * 0.85) / (size / total)))
  while (start < total && parts.length < maxParts) {
    let n = Math.min(guess, total - start)
    for (;;) {
      const out = await PDFDocument.create()
      const pages = await out.copyPages(src, Array.from({ length: n }, (_, i) => start + i))
      pages.forEach(p => out.addPage(p))
      const bytes = await out.save({ useObjectStreams: true })
      if (bytes.length <= maxBytes || n === 1) {
        parts.push({ bytes, from: start + 1, to: start + n, total, tooBig: bytes.length > maxBytes })
        start += n
        guess = n
        break
      }
      n = Math.max(1, Math.floor(n / 2))
    }
  }
  return { parts, total, rest: total - start }
}

/** ชื่อแสดงของช่วง: "โบรชัวร์.pdf (หน้า 1–12 จาก 40)" */
export const partName = (name, p) => `${name} (หน้า ${p.from === p.to ? p.from : `${p.from}–${p.to}`} จาก ${p.total})`
