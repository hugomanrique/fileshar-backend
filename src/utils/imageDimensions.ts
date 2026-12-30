import fs from 'fs'

export interface ImageDimensions {
  width: number
  height: number
}

const SOF_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
])

export function parseImageDimensionsFromBuffer(buf: Buffer): ImageDimensions | null {
  if (buf.length < 24) return null

  // PNG: 89 50 4E 47 0D 0A 1A 0A + IHDR chunk
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    const width = buf.readUInt32BE(16)
    const height = buf.readUInt32BE(20)
    if (width > 0 && height > 0) {
      return { width, height }
    }
    return null
  }

  // JPEG: FF D8
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2
    while (offset + 4 < buf.length) {
      if (buf[offset] !== 0xff) {
        offset += 1
        continue
      }
      // Skip any extra 0xFF fill bytes
      while (offset < buf.length && buf[offset] === 0xff) {
        offset += 1
      }
      if (offset >= buf.length) break

      const marker = buf[offset]
      offset += 1

      // Standalone markers without length
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue
      }
      if (marker === 0xd9 || marker === 0xda) {
        break
      }

      if (offset + 2 > buf.length) break
      const segmentLength = buf.readUInt16BE(offset)
      if (segmentLength < 2) break

      if (SOF_MARKERS.has(marker)) {
        if (offset + 7 <= buf.length) {
          const height = buf.readUInt16BE(offset + 3)
          const width = buf.readUInt16BE(offset + 5)
          if (width > 0 && height > 0) {
            return { width, height }
          }
        }
        return null
      }

      offset += segmentLength
    }
    return null
  }

  // WEBP: RIFF....WEBP
  if (
    buf.length >= 30 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    const chunkType = buf.toString('ascii', 12, 16)
    if (chunkType === 'VP8 ') {
      if (buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
        const width = buf.readUInt16LE(26) & 0x3fff
        const height = buf.readUInt16LE(28) & 0x3fff
        if (width > 0 && height > 0) return { width, height }
      }
    } else if (chunkType === 'VP8L') {
      if (buf[20] === 0x2f) {
        const bits = buf.readUInt32LE(21)
        const width = (bits & 0x3fff) + 1
        const height = ((bits >> 14) & 0x3fff) + 1
        if (width > 0 && height > 0) return { width, height }
      }
    } else if (chunkType === 'VP8X') {
      const width = (buf[24] | (buf[25] << 8) | (buf[26] << 16)) + 1
      const height = (buf[27] | (buf[28] << 8) | (buf[29] << 16)) + 1
      if (width > 0 && height > 0) return { width, height }
    }
    return null
  }

  return null
}

export async function getImageFileDimensions(filePath: string): Promise<ImageDimensions | null> {
  const buf = await fs.promises.readFile(filePath)
  return parseImageDimensionsFromBuffer(buf)
}
