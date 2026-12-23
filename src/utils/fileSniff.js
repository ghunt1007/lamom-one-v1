// (v1.0.2765) ดูเนื้อไฟล์จริงแทนการเชื่อนามสกุล — ไฟล์ที่เซฟจาก LINE/iPhone มักไม่มีนามสกุลหรือนามสกุลผิด
import { zipEntries } from './docReader.js'

const EMPTY = 'ไฟล์ว่างเปล่า (0 KB) — ดาวน์โหลด/เซฟไฟล์ใหม่แล้วโยนอีกครั้ง'
const LOCKED_OFFICE = '🔒 ไฟล์นี้ล็อกรหัส — เปิดใน Excel/Word ด้วยรหัส แล้วบันทึกเป็น PDF หรือบันทึกใหม่แบบไม่ใส่รหัส แล้วโยนอีกครั้ง'
const PLAIN_ZIP = 'ไฟล์นี้เป็น zip — เปลี่ยนชื่อให้ลงท้าย .zip แล้วโยนใหม่ ระบบจะแตกให้เอง'
const ENC_NAME = [...'EncryptedPackage'].flatMap(c => [c.charCodeAt(0), 0])

function hasBytes(u8, pat) {
  for (let i = u8.indexOf(pat[0]); i >= 0 && i + pat.length <= u8.length; i = u8.indexOf(pat[0], i + 1)) {
    if (pat.every((x, k) => u8[i + k] === x)) return true
  }
  return false
}

/** ชนิดจริงของไฟล์จากเนื้อไฟล์ → { kind, heic?, problem? } · ดูไม่ออก = เชื่อชนิดเดิม */
export function realKind(kind, buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  if (!u8.length) return { kind, problem: EMPTY }
  const s = String.fromCharCode(...u8.subarray(0, 16))
  if (s.startsWith('%PDF-')) return { kind: 'pdf' }
  if (s.startsWith('\xff\xd8\xff') || s.startsWith('\x89PNG') || s.startsWith('GIF8') || (s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP')) return { kind: 'image', heic: false }
  if (s.startsWith('II*\0') || s.startsWith('MM\0*')) return { kind: 'tiff' } // (v1.0.2889)
  if (s.slice(4, 8) === 'ftyp' && /^(hei[cxms]|hev[cx]|mif1|msf1)$/.test(s.slice(8, 12))) return { kind: 'image', heic: true }
  if (s.startsWith('\xd0\xcf\x11\xe0')) {
    if (hasBytes(u8, ENC_NAME)) return { kind, problem: LOCKED_OFFICE }
    return { kind: { excel: 'xls', word: 'doc' }[kind] || kind }
  }
  if (s.startsWith('PK\x03\x04') && ['unknown', 'excel', 'word', 'pptx', 'odf', 'iwork'].includes(kind)) {
    let names = []
    try { names = zipEntries(u8).names } catch { return { kind } }
    const k = names.some(n => n.startsWith('xl/')) ? 'excel' : names.some(n => n.startsWith('word/')) ? 'word' : names.some(n => n.startsWith('ppt/')) ? 'pptx' : names.includes('content.xml') ? 'odf' : names.some(n => /^Index\/.*\.iwa$|^Index\.zip$/.test(n)) ? 'iwork' : ''
    if (k) return { kind: k }
    if (kind === 'unknown') return { kind, problem: PLAIN_ZIP }
  }
  return { kind }
}
