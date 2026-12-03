/**
 * Compresión de imágenes en el navegador antes de subirlas.
 *
 * Se usa en el libro para que las firmas no carguen fotos de varios MB. El
 * archivo se redimensiona a `maxDimension` en su lado mayor y se convierte a
 * WebP (con respaldo JPEG). Si algo falla o el resultado pesa más, se sube el
 * archivo original.
 */

const MAX_DIMENSION = 1600
const QUALITY = 0.85
const SKIP_BELOW_BYTES = 400 * 1024

function blobToFile(blob: Blob, original: File): File {
  const base = original.name.replace(/\.[^.]+$/, '') || 'imagen'
  const extension = blob.type === 'image/webp' ? 'webp' : 'jpg'
  return new File([blob], `${base}.${extension}`, {
    type: blob.type,
    lastModified: Date.now(),
  })
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

export async function compressImage(
  file: File,
  maxDimension = MAX_DIMENSION,
  quality = QUALITY,
): Promise<File> {
  // GIF y SVG conservan su formato: rasterizarlos perdería la animación o la
  // nitidez. El backend igual solo acepta JPEG, PNG y WebP.
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.type === 'image/svg+xml') {
    return file
  }
  if (typeof document === 'undefined') return file

  let bitmap: ImageBitmap | null = null
  try {
    bitmap = await createImageBitmap(file)
    const largest = Math.max(bitmap.width, bitmap.height)
    const scale = Math.min(1, maxDimension / largest)

    // Una imagen ya chica y liviana no gana nada al recomprimirse.
    if (scale >= 1 && file.size <= SKIP_BELOW_BYTES) return file

    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return file
    context.drawImage(bitmap, 0, 0, width, height)

    let blob = await canvasToBlob(canvas, 'image/webp', quality)
    if (!blob || blob.type !== 'image/webp') {
      blob = await canvasToBlob(canvas, 'image/jpeg', quality)
    }
    if (!blob) return file
    if (blob.size >= file.size) return file

    return blobToFile(blob, file)
  } catch {
    return file
  } finally {
    bitmap?.close()
  }
}
