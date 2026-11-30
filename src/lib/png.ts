/**
 * Utilidades para exportar PNG con una resolución física declarada.
 *
 * El canvas del navegador genera PNG sin el chunk `pHYs`, así que el archivo
 * no indica a qué tamaño imprimirlo. Insertamos ese chunk para que una imagen
 * de 1011 × 638 px se interprete como 85.6 × 53.98 mm a 300 DPI.
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (let index = 0; index < bytes.length; index += 1) {
    crc = CRC_TABLE[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length)
  const view = new DataView(chunk.buffer)
  view.setUint32(0, data.length)
  for (let index = 0; index < 4; index += 1) {
    chunk[4 + index] = type.charCodeAt(index)
  }
  chunk.set(data, 8)
  view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)))
  return chunk
}

/** Convierte un canvas en PNG y declara su resolución física en DPI. */
export async function canvasToPng(canvas: HTMLCanvasElement, dpi = 300): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/png')
  })
  if (!blob) throw new Error('No pudimos generar el PNG.')

  const bytes = new Uint8Array(await blob.arrayBuffer())
  const signature = [137, 80, 78, 71, 13, 10, 26, 10]
  if (signature.some((value, index) => bytes[index] !== value)) {
    return blob
  }

  // El IHDR es siempre el primer chunk: 8 bytes de firma + 12 de cabecera + 13
  // bytes de datos. Insertamos pHYs justo después.
  const ihdrEnd = 8 + 12 + 13
  if (bytes.length < ihdrEnd) return blob

  const pixelsPerMeter = Math.round(dpi / 0.0254)
  const physData = new Uint8Array(9)
  const physView = new DataView(physData.buffer)
  physView.setUint32(0, pixelsPerMeter)
  physView.setUint32(4, pixelsPerMeter)
  physData[8] = 1 // unidad: metro

  const physChunk = pngChunk('pHYs', physData)
  const output = new Uint8Array(bytes.length + physChunk.length)
  output.set(bytes.subarray(0, ihdrEnd), 0)
  output.set(physChunk, ihdrEnd)
  output.set(bytes.subarray(ihdrEnd), ihdrEnd + physChunk.length)

  return new Blob([output], { type: 'image/png' })
}
