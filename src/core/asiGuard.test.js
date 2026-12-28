// (v1.0.3276) กันหน้าพังแบบหน้าเคลมประกัน: "x = true" แล้วขึ้นบรรทัดใหม่ด้วย "[a, b] = …" โดยไม่มี ;
// JS อ่านเป็น x = true[a, b] = … หน้าโหลดไม่ขึ้นทั้งที่ build ผ่าน
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const files = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => {
  const p = path.join(d, e.name)
  return e.isDirectory() ? (e.name === 'node_modules' ? [] : files(p)) : /\.js$/.test(e.name) && !/changelog|\.test\.js$/i.test(e.name) ? [p] : []
})
export const badLines = src => {
  const L = src.split('\n')
  return L.map((b, i) => [b.trim(), (L[i - 1] || '').trim(), i + 1])
    .filter(([b, a]) => /^\[[\w\s,.$={}]*\]\s*=[^=>]/.test(b) && /[\w)\]'"`]$/.test(a) && !a.startsWith('//'))
    .map(([, , n]) => n)
}
describe('บรรทัดที่ขึ้นต้นด้วย [a, b] = ต้องมี ; นำหน้า', () => {
  it('ตัวจับใช้งานได้', () => {
    expect(badLines('x = true\n[a, b] = await f()')).toEqual([2])
    expect(badLines('x = true\n;[a, b] = await f()\nif (y) {\n[a] = z')).toEqual([])
  })
  it('ไม่มีในโค้ดจริง', () => {
    expect(['src', 'workers'].flatMap(files).flatMap(f => badLines(fs.readFileSync(f, 'utf8')).map(n => `${f}:${n}`))).toEqual([])
  })
})
