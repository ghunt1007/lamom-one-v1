import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { fileKind } from '../utils/docReader.js'

// (v1.0.2790) แชร์ไฟล์จาก LINE/แกลเลอรี/อีเมลบนมือถือเข้าแอป ต้องรับไฟล์ทุกชนิดที่หน้าโยนเอกสารอ่านได้
describe('แชร์ไฟล์เข้าแอปจากมือถือ', () => {
  const f = JSON.parse(readFileSync('public/manifest.json', 'utf8')).share_target.params.files[0]
  it('ทุกนามสกุลที่เปิดรับ อ่านได้จริง', () => {
    for (const x of f.accept.filter(a => a.startsWith('.') && a !== '.zip')) expect(fileKind({ name: 'a' + x }), x).not.toBe('unknown')
  })
  it('มีชนิดไฟล์ที่ทีมใช้บ่อยครบ และไม่รับ text/plain (ข้อความล้วนต้องไปหน้าเพิ่มลีด)', () => {
    for (const x of ['image/*', 'application/pdf', 'video/*', 'audio/*', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/zip', '.eml', '.msg', '.vcf']) expect(f.accept).toContain(x)
    expect(f.accept).not.toContain('text/plain')
  })
})
