// (v1.0.2702) 📧 ไฟล์อีเมล .eml (บันทึกจาก Gmail/Outlook "ดาวน์โหลดข้อความ" หรือลากอีเมลออกมา) → อ่านเนื้อความ + ไฟล์แนบ
// ฟังก์ชันล้วน ไม่ต้องติดตั้งอะไรเพิ่ม: แยก MIME เอง (multipart, base64, quoted-printable, หัวเรื่อง =?UTF-8?B?…?=)
// ภาษาไทย: utf-8 / tis-620 / windows-874 · รูปเล็กๆ ในลายเซ็น (โลโก้ < 15KB) ไม่เอา
import { htmlToText, isCfb } from './oldOffice.js'
import { parseMsg } from './msgReader.js'

export const isEmlFile = (f = {}) => /\.(eml|msg)$/i.test(String(f.name || '')) || /message\/rfc822/i.test(String(f.type || ''))

const latin1 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return s }
const toBytes = s => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u }
function decodeCharset(u8, cs = 'utf-8') {
  let c = String(cs || 'utf-8').toLowerCase().replace(/["']/g, '')
  if (/tis-?620|iso-8859-11|x-windows-874|cp874/.test(c)) c = 'windows-874'
  try { return new TextDecoder(c, { fatal: false }).decode(u8) } catch { return new TextDecoder('utf-8').decode(u8) }
}
function b64(s) {
  const clean = String(s).replace(/[^A-Za-z0-9+/=]/g, '')
  try { return toBytes(atob(clean)) } catch { return new Uint8Array(0) }
}
function qp(s) {
  const t = String(s).replace(/=\r?\n/g, '')
  const out = []
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '=' && /^[0-9A-F]{2}$/i.test(t.substr(i + 1, 2))) { out.push(parseInt(t.substr(i + 1, 2), 16)); i += 2 } else out.push(t.charCodeAt(i) & 255)
  }
  return new Uint8Array(out)
}
// หัวอีเมลแบบเข้ารหัส =?charset?B|Q?...?=
export function decodeWords(s = '') {
  return String(s).replace(/\?=\s+=\?/g, '?==?').replace(/=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g, (m, cs, enc, txt) => {
    const bytes = /b/i.test(enc) ? b64(txt) : qp(txt.replace(/_/g, ' '))
    return decodeCharset(bytes, cs)
  })
}
function splitHead(raw) {
  const i = raw.search(/\r?\n\r?\n/)
  const head = i < 0 ? raw : raw.slice(0, i), body = i < 0 ? '' : raw.slice(i).replace(/^\r?\n\r?\n/, '')
  const h = {}
  for (const line of head.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const m = line.match(/^([\w-]+):\s*(.*)$/)
    if (m) { const k = m[1].toLowerCase(); if (!(k in h)) h[k] = m[2] }
  }
  return { h, body }
}
const param = (v = '', k) => { const m = String(v).match(new RegExp(`${k}\\*?=\\s*(?:"([^"]*)"|([^;\\s]+))`, 'i')); return m ? (m[1] ?? m[2]) : '' }
function partBytes(h, body) {
  const enc = String(h['content-transfer-encoding'] || '').toLowerCase()
  return enc.includes('base64') ? b64(body) : enc.includes('quoted') ? qp(body) : toBytes(body)
}
function fileName(h) {
  let n = param(h['content-disposition'], 'filename') || param(h['content-type'], 'name')
  if (/^utf-8''/i.test(n)) { try { n = decodeURIComponent(n.replace(/^utf-8''/i, '')) } catch {} }
  return decodeWords(n).trim()
}

function walk(raw, acc, depth = 0) {
  if (depth > 6) return
  const { h, body } = splitHead(raw)
  const ct = String(h['content-type'] || 'text/plain').toLowerCase()
  if (ct.startsWith('multipart/')) {
    const bd = param(h['content-type'], 'boundary')
    if (!bd) return
    const parts = body.split(new RegExp(`\\r?\\n?--${bd.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:--)?[ \\t]*\\r?\\n?`))
    for (const p of parts) if (p.trim() && !/^--\s*$/.test(p)) walk(p, acc, depth + 1)
    return
  }
  if (ct.startsWith('message/rfc822')) { walk(latin1(partBytes(h, body)), acc, depth + 1); return }
  const name = fileName(h)
  const disp = String(h['content-disposition'] || '').toLowerCase()
  if (!name && ct.startsWith('text/') && !disp.startsWith('attachment')) {
    const text = decodeCharset(partBytes(h, body), param(h['content-type'], 'charset') || 'utf-8')
    if (ct.startsWith('text/html')) acc.html.push(text); else acc.plain.push(text)
    return
  }
  const bytes = partBytes(h, body)
  if (!bytes.length) return
  const isImg = ct.startsWith('image/') || /\.(jpe?g|png|gif|webp|heic)$/i.test(name)
  if (isImg && (bytes.length < 15 * 1024 || /^inline/.test(disp) && bytes.length < 40 * 1024)) { acc.skipped++; return } // โลโก้/ไอคอนในลายเซ็น
  acc.files.push({ name: name || `ไฟล์แนบ-${acc.files.length + 1}${isImg ? '.jpg' : ''}`, type: ct.split(';')[0].trim(), bytes })
}

/** .eml → { subject, from, date, text, files:[{name,type,bytes}], skipped } — text = หัวอีเมล + เนื้อความ (ไว้ให้ AI อ่านเหมือนไฟล์ข้อความ) */
export function parseEml(input) {
  if (typeof input !== 'string') { const u8 = input instanceof Uint8Array ? input : new Uint8Array(input); if (isCfb(u8)) return parseMsg(u8) } // (v1.0.2788) Outlook .msg
  const raw = typeof input === 'string' ? input : latin1(input instanceof Uint8Array ? input : new Uint8Array(input))
  const { h } = splitHead(raw)
  const acc = { plain: [], html: [], files: [], skipped: 0 }
  walk(raw, acc)
  const subject = decodeWords(h.subject || '').trim()
  const from = decodeWords(h.from || '').replace(/<[^>]*>/g, '').replace(/"/g, '').trim()
  const date = String(h.date || '').trim()
  const body = (acc.plain.join('\n\n').trim() || htmlToText(acc.html.join('\n'))).replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim()
  const text = [subject && `หัวเรื่อง: ${subject}`, from && `จาก: ${from}`, date && `วันที่ส่ง: ${date}`, acc.files.length ? `ไฟล์แนบ: ${acc.files.map(f => f.name).join(', ')}` : '', '', body].filter(x => x !== false && x != null).join('\n').trim()
  return { subject, from, date, text, files: acc.files, skipped: acc.skipped }
}
