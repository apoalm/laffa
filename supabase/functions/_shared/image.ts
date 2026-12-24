export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp'

const JPEG = [0xff, 0xd8, 0xff]
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const RIFF = [0x52, 0x49, 0x46, 0x46]
const WEBP = [0x57, 0x45, 0x42, 0x50]

/** Reads the type from the content. The name and the type that a client sends prove nothing. */
export function detectImageType(bytes: Uint8Array): ImageType | null {
  const has = (signature: number[], offset = 0) =>
    signature.every((byte, index) => bytes[offset + index] === byte)

  if (has(JPEG)) return 'image/jpeg'
  if (has(PNG)) return 'image/png'
  // A RIFF file names its format after the four bytes of its size.
  if (has(RIFF) && has(WEBP, 8)) return 'image/webp'
  return null
}
