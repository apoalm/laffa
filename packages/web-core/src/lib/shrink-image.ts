import { AppError } from '@laffa/shared'

const MAX_SIDE = 1600
// The database and the upload function have the same limit.
const MAX_BYTES = 5 * 1024 * 1024

function write(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))
}

/**
 * Makes a photo small enough for a slow connection. It always draws the photo again, small ones too:
 * the file of a camera also holds where the photo was taken, and that must not leave the phone.
 */
export async function shrinkImage(file: Blob): Promise<Blob> {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch((cause: unknown) => {
    // Such as a HEIC photo outside Safari.
    throw new AppError('file_type_not_supported', { cause })
  })
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(picture.width * scale))
    canvas.height = Math.max(1, Math.round(picture.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new AppError('file_type_not_supported')
    context.drawImage(picture, 0, 0, canvas.width, canvas.height)

    let small = await write(canvas, 'image/webp', 0.82)
    // Safari cannot write WebP, and gives a PNG that is larger than the photo was.
    if (small && small.type !== 'image/webp') {
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(picture, 0, 0, canvas.width, canvas.height)
      small = await write(canvas, 'image/jpeg', 0.85)
    }
    if (!small) throw new AppError('file_type_not_supported')
    if (small.size > MAX_BYTES) throw new AppError('file_too_large')
    return small
  } finally {
    picture.close()
  }
}
