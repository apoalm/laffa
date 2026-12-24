import { describe, expect, it } from 'vitest'

import { detectImageType } from './image.ts'

const bytes = (...parts: (string | number[])[]) =>
  Uint8Array.from(parts.flatMap((part) => (typeof part === 'string' ? [...Buffer.from(part, 'latin1')] : part)))

describe('detectImageType', () => {
  it('reads the type from the first bytes', () => {
    expect(detectImageType(bytes([0xff, 0xd8, 0xff, 0xe0], 'JFIF'))).toBe('image/jpeg')
    expect(detectImageType(bytes([0x89], 'PNG\r\n', [0x1a], '\n'))).toBe('image/png')
    expect(detectImageType(bytes('RIFF', [1, 2, 3, 4], 'WEBPVP8 '))).toBe('image/webp')
  })

  it('refuses everything else, whatever its name says', () => {
    expect(detectImageType(bytes('%PDF-1.7'))).toBeNull()
    expect(detectImageType(bytes('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull()
    expect(detectImageType(bytes('RIFF', [1, 2, 3, 4], 'WAVEfmt '))).toBeNull()
    expect(detectImageType(bytes('GIF89a'))).toBeNull()
    expect(detectImageType(bytes([0xff, 0xd8]))).toBeNull()
    expect(detectImageType(new Uint8Array())).toBeNull()
  })
})
