import { describe, it, expect } from 'vitest'
import { fileKind, unsupportedReason } from './docReader.js'
import { realKind } from './fileSniff.js'
import { fitSize } from './tiffPages.js'
import { lineDocInfo, lineDocProblem } from '../../workers/lineDoc.js'
describe('v1.0.2889 ไฟล์สแกน TIFF + บอกวิธีแก้ตรงชนิดไฟล์', () => {
  it('รู้จัก TIFF', () => {
    expect(fileKind({ name: 'a.TIF' })).toBe('tiff'); expect(fileKind({ name: 'x', type: 'image/tiff' })).toBe('tiff'); expect(fileKind({ name: 'a.jfif' })).toBe('image'); expect(fileKind({ name: 'a.jpg' })).toBe('image')
    expect(realKind('unknown', new Uint8Array([0x49, 0x49, 0x2a, 0, 8, 0]))).toEqual({ kind: 'tiff' }); expect(realKind('image', new Uint8Array([0x4d, 0x4d, 0, 0x2a, 0, 0]))).toEqual({ kind: 'tiff' })
    expect(fitSize(4000, 2000, 2000)).toEqual([2000, 1000]); expect(fitSize(100, 50, 2000)).toEqual([100, 50])
  })
  it('ข้อความบอกวิธีแก้', () => {
    expect(unsupportedReason('unknown', 'งาน.gsheet')).toContain('ลิงก์'); expect(unsupportedReason('unknown', 'a.rar')).toContain('.zip'); expect(unsupportedReason('unknown', 'a.xlsb')).toContain('.xlsx'); expect(unsupportedReason('unknown')).toContain('ใช้ได้'); expect(unsupportedReason('tiff')).toBe('')
    expect(lineDocProblem(lineDocInfo({ type: 'file', fileName: 'scan.tiff', fileSize: 10 }))).toContain('ในแอป')
  })
})
