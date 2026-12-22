// (v1.0.2764) 🔒 PDF ล็อกรหัส (สเตทเมนต์ธนาคาร / กรมธรรม์ / e-Tax) → ใส่รหัสครั้งเดียว เปิดในเครื่องนี้ แล้วส่งให้ AI อ่าน
//   รหัสอยู่ในหน่วยความจำของหน้านี้เท่านั้น ไม่บันทึก ไม่ส่งไปไหน · pdf.js โหลดเฉพาะตอนเจอไฟล์ล็อก
export const LOCK_MAX_IMAGES = 8
export const LOCK_MAX_PAGES = 60

export { isEncryptedPdf } from './pdfEncrypted.js'

// รหัสที่คนพิมพ์มักมีขีด/ช่องว่าง (12/05/2530, 12-05-2530) → ลองแบบตัดออกและสลับ พ.ศ./ค.ศ. ให้ด้วย
export function passwordGuesses(input = '') {
  const raw = String(input), out = [raw, raw.trim()]
  const d = raw.replace(/[\s/.-]/g, '')
  out.push(d)
  const m = d.match(/^(\d{2})(\d{2})(\d{4})$/)
  if (m) {
    const y = Number(m[3]), alt = y > 2400 ? y - 543 : y > 1900 && y < 2100 ? y + 543 : 0
    if (alt) out.push(`${m[1]}${m[2]}${alt}`)
  }
  return [...new Set(out)].filter(Boolean)
}

async function loadPdfjs() {
  const [lib, w] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.min.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker')])
  // worker แยกต่อไฟล์ — ใช้ร่วมกันแล้วรหัสผิดครั้งเดียว pdf.js จะปิด worker ของไฟล์อื่นไปด้วย
  const port = new w.default(), worker = new lib.PDFWorker({ port })
  return { getDocument: o => lib.getDocument({ ...o, worker }), close: () => { worker.destroy(); port.terminate() } }
}

/** เปิดไฟล์ด้วยรหัสที่ลองได้ทีละตัว — คืน { doc, password } หรือ null ถ้ายังไม่มีรหัสไหนถูก */
export async function openLocked(lib, bytes, passwords = []) {
  for (const password of ['', ...passwords]) {
    const task = lib.getDocument({ data: bytes.slice(), password: password || undefined, isEvalSupported: false })
    try { return { doc: await task.promise, password } } catch (e) {
      await task.destroy?.()?.catch?.(() => {})
      if (e?.name !== 'PasswordException') throw e
    }
  }
  return null
}

/**
 * known = รหัสที่เคยใช้ได้ในรอบนี้ (ไฟล์ถัดไปของลูกค้าคนเดิมไม่ต้องถามซ้ำ) · ask(wrong) → รหัสที่พิมพ์ หรือ null = ยกเลิก
 * คืน { text, files, pages, cut } — ตัวหนังสือทุกหน้า + ภาพหน้าแรกๆ
 */
export async function readLockedPdf(buf, { known = new Set(), ask, maxBytes = 7 * 1024 * 1024, lib = null, render = renderPage } = {}) {
  const pdfjs = lib || await loadPdfjs()
  const bytes = new Uint8Array(buf)
  try { return await readWith(pdfjs, bytes, { known, ask, maxBytes, render }) } finally { pdfjs.close?.() }
}
async function readWith(pdfjs, bytes, { known, ask, maxBytes, render }) {
  let hit = await openLocked(pdfjs, bytes, [...known])
  for (let i = 0; !hit && i < 5; i++) {
    const typed = await ask(i > 0)
    if (typed == null) throw new Error('PDF นี้ล็อกรหัส — กด 🔄 ลองอีกครั้ง แล้วใส่รหัส (มักเป็นวันเกิด วันเดือนปี หรือเลขท้ายบัตรประชาชน)')
    hit = await openLocked(pdfjs, bytes, passwordGuesses(typed))
  }
  if (!hit) throw new Error('รหัส PDF ไม่ถูกต้อง — ถามรหัสจากลูกค้าอีกครั้ง แล้วกด 🔄 ลองอีกครั้ง')
  if (hit.password) known.add(hit.password)
  const { doc } = hit
  try {
    const n = Math.min(doc.numPages, LOCK_MAX_PAGES), texts = [], files = []
    let size = 0
    for (let i = 1; i <= n; i++) {
      const page = await doc.getPage(i)
      const t = lineText((await page.getTextContent()).items)
      if (t) texts.push(`--- หน้า ${i} ---\n${t}`)
      if (files.length < LOCK_MAX_IMAGES) {
        const data = await render(page)
        if (data && size + data.length * 0.75 <= maxBytes) { files.push({ mimeType: 'image/jpeg', data }); size += data.length * 0.75 }
      }
      page.cleanup?.()
    }
    return { text: texts.join('\n'), files, pages: doc.numPages, cut: doc.numPages > n || (!texts.length && doc.numPages > files.length) }
  } finally { await doc.destroy?.() }
}

// ตัวหนังสือเรียงเป็นบรรทัดตามตำแหน่งบนหน้า (ตารางเดินบัญชีจะได้ไม่ปนกัน)
export function lineText(items = []) {
  const rows = []
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue
    const y = it.transform?.[5] ?? 0, x = it.transform?.[4] ?? 0
    const row = rows.find(r => Math.abs(r.y - y) < 3)
    if (row) row.cells.push([x, it.str]); else rows.push({ y, cells: [[x, it.str]] })
  }
  return rows.sort((a, b) => b.y - a.y).map(r => r.cells.sort((a, b) => a[0] - b[0]).map(c => c[1].trim()).join('  ')).join('\n')
}

async function renderPage(page) {
  const base = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: Math.min(3, 1500 / base.width) })
  const c = document.createElement('canvas')
  c.width = Math.round(viewport.width); c.height = Math.round(viewport.height)
  await page.render({ canvasContext: c.getContext('2d'), viewport }).promise
  const url = c.toDataURL('image/jpeg', 0.8)
  c.width = c.height = 0
  return url.split(',')[1] || ''
}
