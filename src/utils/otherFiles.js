// (v1.0.2788) ไฟล์ชนิดอื่นที่ทีมได้รับบ้าง: LibreOffice (.odt/.ods/.odp) · Pages/Numbers/Keynote จาก iPhone-Mac · รายชื่อติดต่อ .vcf
import { zipEntries } from './docReader.js'

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const unxml = s => s.replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(Number(d))).replace(/&(\w+);/g, (m, k) => ENT[k] ?? m)
const inline = x => unxml(x.replace(/<office:annotation[\s\S]*?<\/office:annotation>/g, '').replace(/<text:s(?:\s+text:c="(\d+)")?\s*\/>/g, (m, n) => ' '.repeat(Math.min(Number(n) || 1, 20))).replace(/<text:tab\s*\/>/g, '\t').replace(/<text:line-break\s*\/>/g, '\n').replace(/<\/text:(?:p|h)>(?=[\s\S]*<text:(?:p|h)[\s>])/g, ' ').replace(/<[^>]+>/g, '')).trim()

export async function odfText(buf, max = 60000) {
  const z = zipEntries(buf), xml = await z.read('content.xml')
  if (!xml) throw new Error('ไฟล์เสียหรือเปิดไม่ได้ — ส่งออกเป็น PDF แล้วโยนใหม่')
  if (/<manifest:encryption-data/.test(await z.read('META-INF/manifest.xml'))) throw new Error('🔒 ไฟล์นี้ล็อกรหัส — บันทึกใหม่แบบไม่ใส่รหัส แล้วโยนอีกครั้ง')
  const row = r => {
    const cells = []
    for (const m of r.matchAll(/<table:(?:covered-)?table-cell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:(?:covered-)?table-cell>)/g)) {
      const n = Math.min(Number((m[1].match(/number-columns-repeated="(\d+)"/) || [])[1]) || 1, 40), t = inline(m[2] || '')
      for (let i = 0; i < n; i++) cells.push(t)
    }
    while (cells.length && !cells[cells.length - 1]) cells.pop()
    return cells.join(' | ')
  }
  const table = (name, body) => [`=== ${name || 'ตาราง'} ===`, ...[...body.matchAll(/<table:table-row\b[^>]*>([\s\S]*?)<\/table:table-row>/g)].map(m => row(m[1])).filter(Boolean)].join('\n')
  const body = (xml.match(/<office:body>([\s\S]*)<\/office:body>/) || ['', xml])[1]
  const out = body.replace(/<table:table\b([^>]*)>([\s\S]*?)<\/table:table>/g, (m, a, b) => `<text:p>${table(unxml((a.match(/table:name="([^"]*)"/) || [])[1] || ''), b).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<text:line-break/>')}</text:p>`)
  const text = [...out.matchAll(/<text:(p|h)\b[^>]*?(?:\/>|>([\s\S]*?)<\/text:\1>)/g)].map(m => inline(m[2] || '')).filter(Boolean).join('\n')
  return text.slice(0, max)
}

/** Pages/Numbers/Keynote: เนื้อไฟล์เป็นรูปแบบเฉพาะของ Apple → ใช้ภาพตัวอย่างหน้าแรกที่อยู่ในไฟล์ */
export async function iworkPreview(buf) {
  const z = zipEntries(buf)
  const pdf = z.names.find(n => /^QuickLook\/Preview\.pdf$/i.test(n)), jpg = z.names.find(n => /^preview\.jpg$/i.test(n)) || z.names.find(n => /^QuickLook\/Thumbnail\.jpg$/i.test(n))
  const bytes = pdf || jpg ? await z.readBytes(pdf || jpg) : null
  if (!bytes?.length) throw new Error('ไฟล์ Pages/Numbers/Keynote นี้ไม่มีภาพตัวอย่าง — กดแชร์ > ส่งออกเป็น PDF แล้วโยนใหม่')
  return { bytes, type: pdf ? 'application/pdf' : 'image/jpeg' }
}

/** .vcf → ข้อความรายชื่อ (มือถือ Android รุ่นเก่าเข้ารหัสไทยแบบ quoted-printable) */
export function vcfText(raw = '') {
  const s = String(raw).replace(/=\r?\n(?=[^\r\n]*=[0-9A-F]{2})/gi, '').replace(/\r?\n[ \t]/g, '')
  const qp = v => { try { return decodeURIComponent(v.replace(/%/g, '%25').replace(/=([0-9A-F]{2})/gi, '%$1')) } catch { return v } }
  const cards = s.split(/BEGIN:VCARD/i).slice(1).map(c => {
    const get = k => [...c.matchAll(new RegExp(`^(?:item\\d+\\.)?${k}((?:;[^:\\r\\n]*)?):(.*)$`, 'gim'))].map(m => (/quoted-printable/i.test(m[1]) ? qp(m[2]) : m[2]).replace(/\\([,;])/g, '$1').replace(/\\n/gi, ' ').trim()).filter(Boolean)
    const name = get('FN')[0] || (get('N')[0] || '').split(';').filter(Boolean).reverse().join(' ')
    return [name && `ชื่อ: ${name}`, get('TEL').length && `โทร: ${[...new Set(get('TEL').map(t => t.replace(/^tel:/i, '')))].join(', ')}`, get('ORG')[0] && `บริษัท: ${get('ORG')[0].replace(/;/g, ' ').trim()}`, get('TITLE')[0] && `ตำแหน่ง: ${get('TITLE')[0]}`, get('EMAIL')[0] && `อีเมล: ${get('EMAIL')[0]}`, get('NOTE')[0] && `หมายเหตุ: ${get('NOTE')[0]}`].filter(Boolean).join(' · ')
  }).filter(Boolean)
  return cards.length ? `รายชื่อติดต่อจากโทรศัพท์ (นามบัตร) ${cards.length} คน\n${cards.map((c, i) => `${i + 1}. ${c}`).join('\n')}` : ''
}
