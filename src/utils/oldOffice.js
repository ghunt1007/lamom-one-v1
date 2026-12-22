// (v1.0.2626) อ่านไฟล์ Office แบบเก่า (.xls Excel 97–2003 / .doc Word 97–2003) เป็นข้อความ — ไม่ต้องติดตั้งอะไรเพิ่ม
// ไฟล์พวกนี้เป็น "Compound File" (CFB) ข้างในมีหลายสตรีม: Excel อยู่ในสตรีม Workbook (BIFF8), Word อยู่ใน WordDocument + 0Table/1Table
// ฟังก์ชันล้วน รับ ArrayBuffer/Uint8Array ใช้ได้ทั้งในเว็บและ worker (LINE) · อ่านเฉพาะตัวหนังสือ/ตัวเลข ไม่สนรูปแบบ
const SIG = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
const END = 0xfffffffe, FREE = 0xffffffff

const u8a = b => b instanceof Uint8Array ? b : new Uint8Array(b)
export const isCfb = buf => { const b = u8a(buf); return b.length >= 512 && SIG.every((x, i) => b[i] === x) }

/** เปิดไฟล์ CFB → { streams: [ชื่อ], get(name) → Uint8Array|null } */
export function readCfb(buf) {
  const b = u8a(buf)
  if (!isCfb(b)) throw new Error('ไม่ใช่ไฟล์ Office แบบเก่า')
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const u16 = o => dv.getUint16(o, true), u32 = o => dv.getUint32(o, true)
  const ss = 1 << u16(0x1e), mss = 1 << u16(0x20)
  const nFat = u32(0x2c), dir0 = u32(0x30), cutoff = u32(0x38), mfat0 = u32(0x3c), nMfat = u32(0x40), difat0 = u32(0x44), nDifat = u32(0x48)
  const per = ss / 4
  const sec = n => (n + 1) * ss
  // DIFAT → รายการเซกเตอร์ของ FAT
  const fatSecs = []
  for (let i = 0; i < 109 && fatSecs.length < nFat; i++) { const v = u32(0x4c + i * 4); if (v !== FREE) fatSecs.push(v) }
  for (let d = difat0, k = 0; d !== END && d !== FREE && k < nDifat && fatSecs.length < nFat; k++) {
    const o = sec(d)
    if (o + ss > b.length) break
    for (let i = 0; i < per - 1 && fatSecs.length < nFat; i++) { const v = u32(o + i * 4); if (v !== FREE) fatSecs.push(v) }
    d = u32(o + (per - 1) * 4)
  }
  const fat = new Uint32Array(fatSecs.length * per)
  fatSecs.forEach((s, i) => { const o = sec(s); for (let j = 0; j < per && o + j * 4 + 4 <= b.length; j++) fat[i * per + j] = u32(o + j * 4) })
  const chain = (start, table, max) => { const out = []; const seen = new Set(); for (let s = start; s !== END && s !== FREE && s < table.length && !seen.has(s) && out.length < max; s = table[s]) { seen.add(s); out.push(s) } return out }
  const readBig = (start, size) => {
    const secs = chain(start, fat, Math.ceil(size / ss) + 1)
    const out = new Uint8Array(secs.length * ss)
    secs.forEach((s, i) => { const o = sec(s); out.set(b.subarray(o, Math.min(o + ss, b.length)), i * ss) })
    return out.subarray(0, Math.min(size, out.length))
  }
  // ไดเรกทอรี
  const dirBytes = readBig(dir0, chain(dir0, fat, 1e5).length * ss)
  const ents = [], slots = []
  for (let o = 0; o + 128 <= dirBytes.length; o += 128) {
    const ddv = new DataView(dirBytes.buffer, dirBytes.byteOffset + o, 128)
    const nl = ddv.getUint16(0x40, true), type = ddv.getUint8(0x42)
    slots.push(null)
    if (!type || nl < 2) continue
    let name = ''
    for (let i = 0; i < nl / 2 - 1; i++) name += String.fromCharCode(ddv.getUint16(i * 2, true))
    const e = { name, type, start: ddv.getUint32(0x74, true), size: ddv.getUint32(0x78, true), left: ddv.getUint32(0x44, true), right: ddv.getUint32(0x48, true), child: ddv.getUint32(0x4c, true) }
    ents.push(e); slots[slots.length - 1] = e
  }
  const root = ents.find(e => e.type === 5)
  let mini = null, mfat = null
  const miniStream = () => {
    if (mini) return
    mini = root ? readBig(root.start, root.size) : new Uint8Array(0)
    const ms = chain(mfat0, fat, nMfat || 1e5)
    mfat = new Uint32Array(ms.length * per)
    ms.forEach((s, i) => { const o = sec(s); for (let j = 0; j < per && o + j * 4 + 4 <= b.length; j++) mfat[i * per + j] = u32(o + j * 4) })
  }
  const get = name => readEnt(ents.find(x => x.type === 2 && x.name.toLowerCase() === String(name).toLowerCase()))
  function readEnt(e) {
    if (!e) return null
    if (e.size >= cutoff) return readBig(e.start, e.size)
    miniStream()
    const secs = chain(e.start, mfat, Math.ceil(e.size / mss) + 1)
    const out = new Uint8Array(secs.length * mss)
    secs.forEach((s, i) => out.set(mini.subarray(s * mss, s * mss + mss), i * mss))
    return out.subarray(0, Math.min(e.size, out.length))
  }
  // (v1.0.2788) อ่านแบบแยกโฟลเดอร์ (อีเมล .msg มีชื่อ stream ซ้ำกันในแต่ละไฟล์แนบ) → [{ path, read }]
  const walk = () => {
    const out = [], seen = new Set()
    const go = (i, dir) => { const e = slots[i]; if (!e || seen.has(i)) return; seen.add(i); go(e.left, dir); if (e.type === 2) out.push({ path: dir + e.name, read: () => readEnt(e) }); else go(e.child, `${dir}${e.name}/`); go(e.right, dir) }
    if (root) go(root.child, '')
    return out
  }
  return { walk, streams: ents.filter(e => e.type === 2).map(e => e.name), get }
}

// ── Excel 97–2003 (BIFF8) ──
const BUILTIN_DATE = new Set([14, 15, 16, 17, 22, 45, 46, 47, 27, 28, 29, 30, 31, 36, 50, 51, 52, 53, 54, 55, 56, 57, 58])
const isDateFmt = s => { const t = String(s || '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''); return /[dy]/i.test(t) || /m{1,4}[^a-z]*[dy]|[dy][^a-z]*m/i.test(t) }
const serialDate = n => { if (!(n > 0 && n < 2958466)) return String(n); const d = new Date(Math.round((n - 25569) * 864e5)); const iso = d.toISOString(); return iso.slice(11, 16) === '00:00' ? iso.slice(0, 10) : iso.slice(0, 16).replace('T', ' ') }
function rkNum(rk) {
  let v
  if (rk & 2) v = rk >> 2
  else { const dv = new DataView(new ArrayBuffer(8)); dv.setUint32(4, rk & 0xfffffffc, true); dv.setUint32(0, 0, true); v = dv.getFloat64(0, true) }
  return rk & 1 ? v / 100 : v
}
const numText = n => Number.isInteger(n) ? String(n) : String(Math.round(n * 1e6) / 1e6)

/** BIFF8 workbook bytes → [{ name, rows: [[ค่า,...]] }] */
export function xlsSheets(buf) {
  const cfb = readCfb(buf)
  const wb = cfb.get('Workbook') || cfb.get('Book')
  if (!wb) throw new Error('ไม่พบข้อมูล Excel ในไฟล์นี้')
  const dv = new DataView(wb.buffer, wb.byteOffset, wb.byteLength)
  const recs = []
  for (let o = 0; o + 4 <= wb.length;) {
    const type = dv.getUint16(o, true), len = dv.getUint16(o + 2, true)
    recs.push({ type, o: o + 4, len: Math.min(len, wb.length - o - 4) })
    o += 4 + len
  }
  if (recs.some(r => r.type === 0x002f)) throw new Error('ไฟล์ Excel นี้ตั้งรหัสผ่านไว้ — เปิดไฟล์แล้วเอารหัสออกก่อน หรือถ่ายรูปหน้าจอโยนเข้ามาแทน')
  if (recs.length && recs[0].type === 0x0809 && dv.getUint16(recs[0].o, true) !== 0x0600) throw new Error('ไฟล์ Excel รุ่นเก่ามาก (ก่อน 97) — เปิดใน Excel แล้ว "บันทึกเป็น" .xlsx ก่อน')
  // สตริงใน record + CONTINUE ต่อๆ กัน
  const reader = (i0) => {
    let ri = i0, p = recs[i0].o
    const endOf = () => recs[ri].o + recs[ri].len
    const next = () => { ri++; if (ri >= recs.length || recs[ri].type !== 0x003c) throw new Error('eof'); p = recs[ri].o }
    const ensure = () => { while (p >= endOf()) next() }
    const r = {
      u8() { ensure(); return wb[p++] },
      u16() { const a = r.u8(); return a | (r.u8() << 8) },
      u32() { return (r.u16() | (r.u16() << 16)) >>> 0 },
      skip(n) { while (n > 0) { ensure(); const k = Math.min(n, endOf() - p); p += k; n -= k } },
      chars(n, high) {
        let s = ''
        while (n > 0) {
          if (p >= endOf()) { next(); high = wb[p++] & 1 }
          const k = Math.min(n, Math.floor((endOf() - p) / (high ? 2 : 1)))
          if (k <= 0) { p = endOf(); continue }
          for (let i = 0; i < k; i++) { s += String.fromCharCode(high ? wb[p] | (wb[p + 1] << 8) : wb[p]); p += high ? 2 : 1 }
          n -= k
        }
        return s
      },
      str(cchBytes = 2) {
        const n = cchBytes === 1 ? r.u8() : r.u16(), f = r.u8()
        const rich = f & 8 ? r.u16() : 0, ext = f & 4 ? r.u32() : 0
        const s = r.chars(n, f & 1)
        if (rich) r.skip(rich * 4)
        if (ext) r.skip(ext)
        return s
      },
    }
    return r
  }
  const sst = []
  const fmts = new Map(), xfFmt = []
  const sheetNames = []
  for (let i = 0; i < recs.length; i++) {
    const { type, o } = recs[i]
    try {
      if (type === 0x00fc) { const r = reader(i); r.u32(); const n = r.u32(); for (let k = 0; k < n; k++) sst.push(r.str()) }
      else if (type === 0x041e) { const r = reader(i); const id = r.u16(); fmts.set(id, r.str()) }
      else if (type === 0x00e0) xfFmt.push(dv.getUint16(o + 2, true))
      else if (type === 0x0085) { const r = reader(i); r.u32(); r.u16(); sheetNames.push(r.str(1)) }
    } catch { /* สตริงเสีย ข้ามไป */ }
  }
  const isDateXf = xf => { const f = xfFmt[xf]; return f != null && (BUILTIN_DATE.has(f) || (fmts.has(f) && isDateFmt(fmts.get(f)))) }
  const num = (xf, n) => isDateXf(xf) ? serialDate(n) : numText(n)
  const sheets = []
  let cur = null, depth = 0, pendingStr = null
  for (let i = 0; i < recs.length; i++) {
    const { type, o, len } = recs[i]
    if (type === 0x0809) { depth++; const dt = dv.getUint16(o + 2, true); if (dt === 0x0010) { cur = { name: sheetNames[sheets.length] || `ชีต ${sheets.length + 1}`, cells: new Map() }; sheets.push(cur) } continue }
    if (type === 0x000a) { depth--; if (depth <= 0) cur = null; continue }
    if (!cur) continue
    const put = (row, col, v) => { if (v === '' || v == null) return; if (!cur.cells.has(row)) cur.cells.set(row, []); cur.cells.get(row)[col] = v }
    try {
      if (type === 0x00fd && len >= 10) put(dv.getUint16(o, true), dv.getUint16(o + 2, true), sst[dv.getUint32(o + 6, true)] ?? '')
      else if (type === 0x0203 && len >= 14) put(dv.getUint16(o, true), dv.getUint16(o + 2, true), num(dv.getUint16(o + 4, true), dv.getFloat64(o + 6, true)))
      else if (type === 0x027e && len >= 10) put(dv.getUint16(o, true), dv.getUint16(o + 2, true), num(dv.getUint16(o + 4, true), rkNum(dv.getUint32(o + 6, true))))
      else if (type === 0x00bd && len >= 6) {
        const row = dv.getUint16(o, true), c0 = dv.getUint16(o + 2, true), n = (len - 6) / 6
        for (let k = 0; k < n; k++) put(row, c0 + k, num(dv.getUint16(o + 4 + k * 6, true), rkNum(dv.getUint32(o + 6 + k * 6, true))))
      } else if (type === 0x0204) { const r = reader(i); const row = r.u16(), col = r.u16(); r.u16(); put(row, col, r.str()) }
      else if (type === 0x0006 && len >= 14) {
        const row = dv.getUint16(o, true), col = dv.getUint16(o + 2, true), xf = dv.getUint16(o + 4, true)
        if (dv.getUint16(o + 12, true) === 0xffff) {
          const k = wb[o + 6]
          if (k === 0) pendingStr = { row, col }
          else if (k === 1) put(row, col, wb[o + 8] ? 'TRUE' : 'FALSE')
        } else put(row, col, num(xf, dv.getFloat64(o + 6, true)))
      } else if (type === 0x0207 && pendingStr) { const r = reader(i); put(pendingStr.row, pendingStr.col, r.str()); pendingStr = null }
      else if (type === 0x0205 && len >= 8 && wb[o + 7] === 0) put(dv.getUint16(o, true), dv.getUint16(o + 2, true), wb[o + 6] ? 'TRUE' : 'FALSE')
    } catch { /* เซลล์เสีย ข้าม */ }
  }
  return sheets.map(s => ({ name: s.name, rows: [...s.cells.keys()].sort((a, b) => a - b).map(k => Array.from(s.cells.get(k), v => v ?? '')) }))
}

// ── Word 97–2003 ──
/** .doc → ข้อความในเนื้อเอกสารหลัก (ตาราง = คั่นด้วยแท็บ) */
export function docText(buf) {
  const cfb = readCfb(buf)
  const wd = cfb.get('WordDocument')
  if (!wd || wd.length < 0x200) throw new Error('ไม่พบเนื้อหา Word ในไฟล์นี้')
  const dv = new DataView(wd.buffer, wd.byteOffset, wd.byteLength)
  if (dv.getUint16(0, true) !== 0xa5ec) throw new Error('ไฟล์ Word นี้อ่านไม่ได้ — เปิดใน Word แล้ว "บันทึกเป็น" .docx หรือ PDF ก่อน')
  const flags = dv.getUint16(0x0a, true)
  if (flags & 0x0100) throw new Error('ไฟล์ Word นี้ตั้งรหัสผ่านไว้ — เอารหัสออกก่อน หรือบันทึกเป็น PDF แล้วโยนเข้ามา')
  const tbl = cfb.get(flags & 0x0200 ? '1Table' : '0Table')
  if (!tbl) throw new Error('ไฟล์ Word ไม่ครบ (ไม่มีตาราง)')
  const csw = dv.getUint16(32, true)
  const lwAt = 34 + csw * 2
  const cslw = dv.getUint16(lwAt, true)
  const ccpText = dv.getInt32(lwAt + 2 + 3 * 4, true)
  const fcAt = lwAt + 2 + cslw * 4 + 2
  const fcClx = dv.getUint32(fcAt + 66 * 4, true), lcbClx = dv.getUint32(fcAt + 67 * 4, true)
  const tdv = new DataView(tbl.buffer, tbl.byteOffset, tbl.byteLength)
  let p = fcClx
  const end = Math.min(fcClx + lcbClx, tbl.length)
  while (p < end && tbl[p] === 0x01) p += 3 + tdv.getInt16(p + 1, true)
  if (tbl[p] !== 0x02) throw new Error('ไฟล์ Word นี้อ่านไม่ได้ — บันทึกเป็น .docx หรือ PDF แล้วโยนเข้ามาใหม่')
  const lcb = tdv.getUint32(p + 1, true)
  const plc = p + 5
  const n = (lcb - 4) / 12
  let out = ''
  const want = ccpText > 0 ? ccpText : Infinity
  for (let i = 0; i < n && out.length < want; i++) {
    const cp0 = tdv.getUint32(plc + i * 4, true), cp1 = tdv.getUint32(plc + (i + 1) * 4, true)
    const pcd = plc + (n + 1) * 4 + i * 8
    const fcRaw = tdv.getUint32(pcd + 2, true)
    const comp = (fcRaw & 0x40000000) !== 0
    const fc = comp ? (fcRaw & 0x3fffffff) / 2 : fcRaw
    const cnt = Math.min(cp1 - cp0, want - out.length)
    for (let k = 0; k < cnt; k++) {
      const at = fc + k * (comp ? 1 : 2)
      if (at + (comp ? 1 : 2) > wd.length) break
      out += String.fromCharCode(comp ? wd[at] : wd[at] | (wd[at + 1] << 8))
    }
  }
  return cleanDocText(out)
}

function cleanDocText(s) {
  // ฟิลด์: 0x13 คำสั่ง 0x14 ผลลัพธ์ 0x15 → เก็บเฉพาะผลลัพธ์
  let r = '', depth = 0, inCode = []
  for (const ch of s) {
    const c = ch.charCodeAt(0)
    if (c === 0x13) { depth++; inCode.push(true); continue }
    if (c === 0x14) { if (depth) inCode[depth - 1] = false; continue }
    if (c === 0x15) { if (depth) { depth--; inCode.pop() } continue }
    if (inCode.some(Boolean)) continue
    r += c === 0x0d || c === 0x0b || c === 0x0c ? '\n' : c === 0x07 ? '\t' : c === 0x1e ? '-' : c === 0xa0 ? ' ' : c < 0x09 || (c > 0x0d && c < 0x20) ? '' : ch
  }
  return r.replace(/\t\t/g, '\n').replace(/\t\n/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}

// ── ไฟล์ที่ชื่อ .xls/.doc แต่ข้างในเป็นอย่างอื่น (ระบบเว็บหลายเจ้าส่งออก HTML/RTF แต่ตั้งนามสกุล .xls/.doc) ──
const TIS = b => b >= 0xa1 && b <= 0xfb ? String.fromCharCode(b + 0xd60) : String.fromCharCode(b)
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
/** HTML (ตาราง) → ข้อความ: แถว = บรรทัด, ช่อง = แท็บ */
export function htmlToText(html = '') {
  return String(html)
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|h[1-6]|li|table)>/gi, '\n').replace(/<\/t[dh]>/gi, '\t')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()] ?? m)
    .replace(/[ \u00a0]+/g, ' ').replace(/\t+\n/g, '\n').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}
/** RTF → ข้อความ (ภาษาไทยแบบ \'xx = TIS-620 หรือ \uNNNN) */
export function rtfToText(rtf = '') {
  const s = String(rtf)
  const SKIP = /^(fonttbl|colortbl|stylesheet|info|pict|object|header|footer|headerl|headerr|footerl|footerr|listtable|listoverridetable|rsidtbl|generator|themedata|colorschememapping|datastore|latentstyles|xmlnstbl|mmathPr|fldinst)$/
  let out = '', i = 0, uc = 1, skipN = 0
  const stack = []
  let skip = false
  while (i < s.length) {
    const ch = s[i]
    if (ch === '{') { stack.push({ skip, uc }); i++; if (s.startsWith('\\*', i)) skip = true; continue }
    if (ch === '}') { const st = stack.pop() || { skip: false, uc: 1 }; skip = st.skip; uc = st.uc; i++; continue }
    if (ch === '\\') {
      const nx = s[i + 1]
      if (nx === "'") { const b = parseInt(s.substr(i + 2, 2), 16); i += 4; if (skipN > 0) { skipN--; continue } if (!skip) out += TIS(b); continue }
      if (nx === '\\' || nx === '{' || nx === '}') { if (!skip) out += nx; i += 2; continue }
      if (nx === '~') { if (!skip) out += ' '; i += 2; continue }
      const m = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(s.slice(i, i + 40))
      if (!m) { i += 2; continue }
      i += m[0].length
      const w = m[1], n = m[2] != null ? +m[2] : null
      if (SKIP.test(w)) { skip = true; continue }
      if (skip) continue
      if (w === 'uc') uc = n ?? 1
      else if (w === 'u') { out += String.fromCharCode(n < 0 ? n + 65536 : n); skipN = uc }
      else if (w === 'par' || w === 'line' || w === 'row' || w === 'sect' || w === 'page') out += '\n'
      else if (w === 'tab' || w === 'cell') out += '\t'
      continue
    }
    if (ch === '\r' || ch === '\n') { i++; continue }
    if (skipN > 0) { skipN--; i++; continue }
    if (!skip) out += ch
    i++
  }
  return out.replace(/\t\n/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}
/** ข้อความดิบ (ไม่ใช่ CFB/zip) → ถอด utf-8 ถ้าผิดลอง TIS-620 */
export function bytesText(u8) {
  const t = new TextDecoder('utf-8', { fatal: false }).decode(u8)
  if (!t.includes('\ufffd')) return t
  let s = ''; for (const b of u8) s += TIS(b); return s
}
