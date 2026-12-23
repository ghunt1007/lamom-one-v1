// (v1.0.2788) 📧 อีเมลที่บันทึกจาก Outlook (.msg) → เนื้อความ + ไฟล์แนบ (รูปแบบผลลัพธ์เดียวกับ parseEml)
import { readCfb, htmlToText } from './oldOffice.js'

const utf16 = u8 => new TextDecoder('utf-16le').decode(u8).replace(/\0+$/, '')
// ข้อความแบบเก่า (ไม่ใช่ unicode): ลอง UTF-8 ก่อน ถ้าเพี้ยน = ภาษาไทย windows-874
const ansi = u8 => { const t = new TextDecoder('utf-8').decode(u8); return (t.includes('\uFFFD') ? new TextDecoder('windows-874').decode(u8) : t).replace(/\0+$/, '') }

export function parseMsg(u8) {
  const list = readCfb(u8).walk()
  const text = (dir, id) => { const f = t => list.find(x => x.path.toLowerCase() === `${dir}__substg1.0_${id}${t}`.toLowerCase()); const u = f('001F'); if (u) return utf16(u.read()); const a = f('001E'); return a ? ansi(a.read()) : '' }
  const bin = (dir, id) => list.find(x => x.path.toLowerCase() === `${dir}__substg1.0_${id}0102`.toLowerCase())?.read() || null
  const subject = text('', '0037').trim(), from = (text('', '0C1A') || text('', '0042')).trim()
  const date = (text('', '007D').match(/^Date:\s*(.+)$/im) || [])[1]?.trim() || ''
  const htmlBin = bin('', '1013')
  const body = (text('', '1000').trim() || htmlToText(htmlBin ? ansi(htmlBin) : text('', '1013'))).replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim()
  const files = []; let skipped = 0
  for (const dir of [...new Set(list.map(x => (x.path.match(/^__attach_version1\.0_#[0-9a-f]+\//i) || [])[0]).filter(Boolean))]) {
    const bytes = bin(dir, '3701'), name = (text(dir, '3707') || text(dir, '3704') || 'ไฟล์แนบ').trim(), type = text(dir, '370E').trim()
    if (!bytes?.length) { skipped++; continue } // อีเมลซ้อนอีเมล/ลิงก์ OneDrive
    if ((/^image\//i.test(type) || /\.(png|jpe?g|gif|bmp)$/i.test(name)) && bytes.length < 15000) { skipped++; continue } // โลโก้ในลายเซ็น
    files.push({ name, type, bytes: bytes.slice() })
  }
  const head = [subject && `หัวเรื่อง: ${subject}`, from && `จาก: ${from}`, date && `วันที่ส่ง: ${date}`, files.length ? `ไฟล์แนบ: ${files.map(f => f.name).join(', ')}` : ''].filter(Boolean).join('\n')
  return { subject, from, date, text: `${head}\n\n${body}`.trim(), files, skipped }
}
