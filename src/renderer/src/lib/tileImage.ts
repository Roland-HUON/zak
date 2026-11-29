/** Side of the own images kept: sharp on a tile, even on a Retina screen. */
const IMAGE_SIZE = 128

/** A picked file as a PNG data: URL of at most IMAGE_SIZE px (null: not an image). */
export async function tileImage(file: File): Promise<string | null> {
  if (!file.type.startsWith('image/')) return null
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, IMAGE_SIZE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

/** Image types offered by « Mon image… ». */
export const TILE_IMAGE_TYPES = 'image/png,image/jpeg,image/webp,image/gif'
