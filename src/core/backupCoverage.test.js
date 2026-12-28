import { describe, it, expect, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

vi.mock('./firebase.js', () => ({ db: {} }))
vi.mock('firebase/firestore', () => new Proxy({ Timestamp: class {} }, { get: (t, k) => t[k] ?? (k === 'then' ? undefined : () => ({})), has: () => true }))
const { ALL_COLLECTIONS, BACKUP_EXCLUDED_COLLECTIONS } = await import('./backup.js')

const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : /\.js$/.test(e.name) && !/\.test\.js$/.test(e.name) ? [path.join(d, e.name)] : [])
const CALL = /\b(?:listDocs|listLive|listAllDocs|watchDocs|createDoc|updateDocData|setDocData|softDelete|readDoc|collection|doc)\(\s*(?:db\s*,\s*)?'([a-z][a-z0-9_]+)'/g
const SKIP = new Set(['meta']) // เอกสารระบบตอนเปิดใช้ครั้งแรก

describe('ไฟล์สำรองครบทุกข้อมูล (v1.0.3273)', () => {
  it('ทุกชุดข้อมูลที่แอปอ่านหรือเขียน อยู่ในรายการสำรอง หรือยกเว้นไว้ชัดเจน', () => {
    const known = new Set([...ALL_COLLECTIONS, ...BACKUP_EXCLUDED_COLLECTIONS, ...SKIP]), miss = {}
    for (const f of walk(path.resolve('src'))) for (const m of fs.readFileSync(f, 'utf8').matchAll(CALL)) if (!known.has(m[1])) miss[m[1]] = path.basename(f)
    expect(miss).toEqual({})
  })
  it('ไม่มีชื่อซ้ำ', () => expect(new Set(ALL_COLLECTIONS).size).toBe(ALL_COLLECTIONS.length))
})
