// (v1.0.3284) ข้อความส่งกลุ่ม: นับจำนวน SMS จริง (ไทย 70 ตัวต่อ 1 SMS ไม่ใช่ 160) และกันส่งทั้งที่ยังมีช่อง [ชื่อ] ค้างอยู่
export function smsParts(text = '') {
  const n = [...text].reduce((a, c) => a + (c.length), 0), plain = /^[\x20-\x7E\n\r]*$/.test(text), [one, many] = plain ? [160, 153] : [70, 67]
  return { chars: n, parts: !n ? 0 : n <= one ? 1 : Math.ceil(n / many), one }
}
/** ช่องที่ลืมเติม เช่น [ชื่อ] {{รุ่น}} — ส่งกลุ่มไม่มีการแทนค่าให้ ลูกค้าจะเห็นวงเล็บตรง ๆ */
export const unfilled = text => [...new Set(String(text || '').match(/\[[^\]\n]{1,30}\]|\{\{?[^}\n]{1,30}\}\}?/g) || [])]
export const unfilledMsg = text => { const u = unfilled(text); return u.length ? `ยังมีช่องที่ไม่ได้เติม: ${u.join(' ')}` : '' }
