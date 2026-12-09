import exifr from 'exifr'

export type MetadataRisk = 'high' | 'medium'
export type MetadataCategory = 'gps' | 'device' | 'serial' | 'software' | 'timestamp' | 'other'

export const SUPPORTED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024 // 25 MB
export const MAX_IMAGE_PIXELS = 64_000_000 // ~8000x8000 safe canvas cap

export type ImageErrorCode =
  | 'UNSUPPORTED_TYPE'
  | 'EMPTY_FILE'
  | 'FILE_TOO_LARGE'
  | 'CORRUPT_IMAGE'
  | 'IMAGE_TOO_LARGE'
  | 'CANVAS_UNAVAILABLE'

export class ImageScrubError extends Error {
  readonly code: ImageErrorCode

  constructor(code: ImageErrorCode, message: string) {
    super(message)
    this.name = 'ImageScrubError'
    this.code = code
  }
}

export interface MetadataField {
  key: string
  label: string
  value: string
  risk: MetadataRisk
  category: MetadataCategory
}

export interface GpsCoordinates {
  latitude: number
  longitude: number
}

export interface ImageMetadataReport {
  hasMetadata: boolean
  hasGps: boolean
  gpsCoordinates: GpsCoordinates | null
  fields: MetadataField[]
  rawCount: number
}

/** Normalized 0..1 box coordinates relative to natural image dimensions. */
export interface BlackoutBox {
  id: string
  x: number
  y: number
  width: number
  height: number
}

export interface PixelRect {
  x: number
  y: number
  width: number
  height: number
}

export interface StripImageOptions {
  outputMimeType?: 'image/jpeg' | 'image/png'
  quality?: number
}

export interface StripImageResult {
  cleanBlob: Blob
  mimeType: 'image/jpeg' | 'image/png'
  width: number
  height: number
  originalTagCount: number
  remainingTagCount: number
  verifiedClean: boolean
  originalSize: number
  cleanSize: number
  beforeReport: ImageMetadataReport
  afterReport: ImageMetadataReport
}

const UNSUPPORTED_EXT_RE = /\.(?:pdf|txt|svg|html?|json|csv|xml|zip|docx?|xlsx?|exe|sh|js|ts)$/i

const FIELD_META: Record<
  string,
  { label: string; risk: MetadataRisk; category: MetadataCategory }
> = {
  latitude: { label: 'GPS Latitude', risk: 'high', category: 'gps' },
  longitude: { label: 'GPS Longitude', risk: 'high', category: 'gps' },
  GPSLatitude: { label: 'GPS Latitude (DMS)', risk: 'high', category: 'gps' },
  GPSLongitude: { label: 'GPS Longitude (DMS)', risk: 'high', category: 'gps' },
  GPSAltitude: { label: 'GPS Altitude', risk: 'high', category: 'gps' },
  GPSDateStamp: { label: 'GPS Date Stamp', risk: 'high', category: 'gps' },
  GPSTimeStamp: { label: 'GPS Time Stamp', risk: 'high', category: 'gps' },
  Make: { label: 'Camera Make', risk: 'medium', category: 'device' },
  Model: { label: 'Camera Model', risk: 'medium', category: 'device' },
  LensMake: { label: 'Lens Make', risk: 'medium', category: 'device' },
  LensModel: { label: 'Lens Model', risk: 'medium', category: 'device' },
  BodySerialNumber: { label: 'Camera Serial Number', risk: 'medium', category: 'serial' },
  LensSerialNumber: { label: 'Lens Serial Number', risk: 'medium', category: 'serial' },
  SerialNumber: { label: 'Device Serial Number', risk: 'medium', category: 'serial' },
  CameraOwnerName: { label: 'Camera Owner', risk: 'medium', category: 'serial' },
  OwnerName: { label: 'Device Owner', risk: 'medium', category: 'serial' },
  Artist: { label: 'Author / Artist', risk: 'medium', category: 'serial' },
  HostComputer: { label: 'Host Computer', risk: 'medium', category: 'device' },
  Software: { label: 'Software', risk: 'medium', category: 'software' },
  DateTimeOriginal: { label: 'Captured At', risk: 'medium', category: 'timestamp' },
  CreateDate: { label: 'Created At', risk: 'medium', category: 'timestamp' },
  ModifyDate: { label: 'Modified At', risk: 'medium', category: 'timestamp' },
  DateTime: { label: 'File Timestamp', risk: 'medium', category: 'timestamp' },
  Copyright: { label: 'Copyright', risk: 'medium', category: 'other' },
  UserComment: { label: 'User Comment', risk: 'medium', category: 'other' },
  ImageDescription: { label: 'Image Description', risk: 'medium', category: 'other' },
}

const SKIP_DISPLAY_KEYS = new Set([
  'GPSLatitudeRef',
  'GPSLongitudeRef',
  'GPSAltitudeRef',
  'GPSVersionID',
  'ExifVersion',
  'FlashpixVersion',
])

function hasSupportedImageMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false
  // JPEG: FF D8 FF
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  const isPng =
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  // WebP: RIFF....WEBP
  const isWebp =
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  return isJpeg || isPng || isWebp
}

async function readHeadBytes(source: Blob | ArrayBuffer | Uint8Array): Promise<Uint8Array> {
  if (source instanceof Uint8Array) return source.subarray(0, 16)
  if (source instanceof ArrayBuffer) return new Uint8Array(source, 0, Math.min(16, source.byteLength))
  const buf = await source.slice(0, 16).arrayBuffer()
  return new Uint8Array(buf)
}

export async function validateImageInput(
  source: File | Blob | ArrayBuffer | Uint8Array,
): Promise<void> {
  const byteLength =
    source instanceof Uint8Array || source instanceof ArrayBuffer
      ? source.byteLength
      : source.size

  if (byteLength === 0) {
    throw new ImageScrubError('EMPTY_FILE', 'This file is empty (0 bytes) and cannot be scrubbed.')
  }

  if (byteLength > MAX_IMAGE_BYTES) {
    const mb = (byteLength / (1024 * 1024)).toFixed(1)
    throw new ImageScrubError(
      'FILE_TOO_LARGE',
      `Image is ${mb} MB, which exceeds the 25 MB safe in-browser limit. Resize the image before scrubbing.`,
    )
  }

  if (source instanceof Blob) {
    const mime = source.type.toLowerCase().trim()
    const fileName = 'name' in source && typeof source.name === 'string' ? source.name : ''

    if (mime && !SUPPORTED_IMAGE_MIME_TYPES.includes(mime as (typeof SUPPORTED_IMAGE_MIME_TYPES)[number])) {
      throw new ImageScrubError(
        'UNSUPPORTED_TYPE',
        `Unsupported file type (${mime}). ScrubSafe only scrubs JPEG, PNG, and WebP images.`,
      )
    }
    if (!mime && fileName && UNSUPPORTED_EXT_RE.test(fileName)) {
      throw new ImageScrubError(
        'UNSUPPORTED_TYPE',
        `Unsupported file "${fileName}". ScrubSafe only scrubs JPEG, PNG, and WebP images.`,
      )
    }
  }

  const head = await readHeadBytes(source)
  if (!hasSupportedImageMagicBytes(head)) {
    throw new ImageScrubError(
      'CORRUPT_IMAGE',
      'This file is corrupted or is not a valid JPEG, PNG, or WebP image.',
    )
  }
}

function formatValue(key: string, value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    // EXIF timestamps are naive camera wall-clock dates; avoid UTC conversion shift
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())} ${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`
  }
  if (typeof value === 'number') {
    if (key === 'latitude' || key === 'longitude') return value.toFixed(4)
    return Number.isInteger(value) ? String(value) : value.toFixed(2)
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === 'number' ? item.toFixed(2) : String(item)))
      .join(', ')
  }
  if (value instanceof Uint8Array) {
    const decoded = new TextDecoder('utf-8', { fatal: false })
      .decode(value)
      .replace(/^(?:ASCII|UNICODE|JIS)?\0+/i, '')
      .replace(/\0/g, '')
      .trim()
    return decoded || `[${value.byteLength} bytes]`
  }
  return String(value).replace(/\0/g, '').trim()
}

export async function inspectImageMetadata(
  source: File | Blob | ArrayBuffer | Uint8Array,
): Promise<ImageMetadataReport> {
  await validateImageInput(source)

  let parsed: Record<string, unknown> | undefined
  try {
    // Convert Blob/File to ArrayBuffer so exifr works identically in browsers and Node (no FileReader needed)
    const exifrInput = source instanceof Blob ? await source.arrayBuffer() : source
    parsed = (await exifr.parse(exifrInput, {
      gps: true,
      tiff: true,
      exif: true,
      iptc: true,
      xmp: true,
    })) as Record<string, unknown> | undefined
  } catch {
    throw new ImageScrubError(
      'CORRUPT_IMAGE',
      'Could not parse metadata because this image header appears corrupted.',
    )
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      hasMetadata: false,
      hasGps: false,
      gpsCoordinates: null,
      fields: [],
      rawCount: 0,
    }
  }

  const rawEntries = Object.entries(parsed).filter(([, val]) => val !== undefined && val !== null)
  const rawCount = rawEntries.length

  // Strict typeof check so Null Island coordinates (0, 0) are never treated as falsy
  const lat =
    typeof parsed.latitude === 'number' && Number.isFinite(parsed.latitude)
      ? parsed.latitude
      : null
  const lon =
    typeof parsed.longitude === 'number' && Number.isFinite(parsed.longitude)
      ? parsed.longitude
      : null
  const gpsCoordinates = lat !== null && lon !== null ? { latitude: lat, longitude: lon } : null
  const hasGps =
    gpsCoordinates !== null ||
    rawEntries.some(([key]) => key.toLowerCase().startsWith('gps'))

  const fields: MetadataField[] = []
  for (const [key, val] of rawEntries) {
    if (SKIP_DISPLAY_KEYS.has(key)) continue
    if (gpsCoordinates && (key === 'GPSLatitude' || key === 'GPSLongitude')) continue

    const formatted = formatValue(key, val)
    if (!formatted) continue

    const meta = FIELD_META[key]
    fields.push({
      key,
      label: meta?.label ?? key,
      value: formatted,
      risk: meta?.risk ?? (key.toLowerCase().includes('gps') ? 'high' : 'medium'),
      category: meta?.category ?? 'other',
    })
  }

  fields.sort((a, b) => {
    if (a.risk !== b.risk) return a.risk === 'high' ? -1 : 1
    return a.label.localeCompare(b.label)
  })

  return {
    hasMetadata: rawCount > 0,
    hasGps,
    gpsCoordinates,
    fields,
    rawCount,
  }
}

export function clampBlackoutBox(box: BlackoutBox): BlackoutBox {
  const x1 = Math.max(0, Math.min(1, box.x))
  const y1 = Math.max(0, Math.min(1, box.y))
  const x2 = Math.max(0, Math.min(1, box.x + box.width))
  const y2 = Math.max(0, Math.min(1, box.y + box.height))
  return {
    id: box.id,
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  }
}

export function boxToPixelRect(box: BlackoutBox, width: number, height: number): PixelRect {
  const clamped = clampBlackoutBox(box)
  return {
    x: Math.round(clamped.x * width),
    y: Math.round(clamped.y * height),
    width: Math.round(clamped.width * width),
    height: Math.round(clamped.height * height),
  }
}

export function buildSafeFilename(
  originalName: string,
  mimeType: 'image/jpeg' | 'image/png',
): string {
  const leaf = originalName.split(/[/\\]/).pop() ?? 'image'
  const base = leaf
    .replace(/\.[^.]+$/, '')
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  const ext = mimeType === 'image/png' ? 'png' : 'jpg'
  return `${base || 'image'}-scrubbed.${ext}`
}

async function decodeImageSource(
  blob: Blob,
): Promise<{
  width: number
  height: number
  draw: (ctx: CanvasRenderingContext2D) => void
  cleanup: () => void
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob)
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx) => ctx.drawImage(bitmap, 0, 0),
        cleanup: () => bitmap.close(),
      }
    } catch {
      throw new ImageScrubError(
        'CORRUPT_IMAGE',
        'Could not decode image pixels. The file may be corrupted or truncated.',
      )
    }
  }

  if (typeof Image === 'undefined') {
    throw new ImageScrubError(
      'CANVAS_UNAVAILABLE',
      'Browser image decoding is unavailable in this environment.',
    )
  }

  const url = URL.createObjectURL(blob)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () =>
        reject(
          new ImageScrubError(
            'CORRUPT_IMAGE',
            'Could not decode image pixels. The file may be corrupted or truncated.',
          ),
        )
      el.src = url
    })
    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      draw: (ctx) => ctx.drawImage(img, 0, 0),
      cleanup: () => URL.revokeObjectURL(url),
    }
  } catch (err) {
    URL.revokeObjectURL(url)
    throw err
  }
}

/**
 * Re-encodes pixels through an HTML5 Canvas to inherently strip EXIF/GPS/XMP/IPTC
 * metadata, burns solid #000000 blackout boxes into pixels, and automatically
 * re-scans the exported blob with exifr to verify remainingTagCount === 0.
 */
export async function stripImageMetadata(
  file: File | Blob,
  blackoutRects: readonly BlackoutBox[] = [],
  options: StripImageOptions = {},
): Promise<StripImageResult> {
  const beforeReport = await inspectImageMetadata(file)
  const mimeType: 'image/jpeg' | 'image/png' =
    options.outputMimeType ?? (file.type === 'image/png' ? 'image/png' : 'image/jpeg')
  const quality = options.quality ?? 0.92

  const decoded = await decodeImageSource(file)
  try {
    if (decoded.width <= 0 || decoded.height <= 0) {
      throw new ImageScrubError('CORRUPT_IMAGE', 'Image has invalid dimensions (0×0).')
    }
    if (decoded.width * decoded.height > MAX_IMAGE_PIXELS) {
      throw new ImageScrubError(
        'IMAGE_TOO_LARGE',
        `Image dimensions (${decoded.width}×${decoded.height}) exceed safe browser canvas limits.`,
      )
    }

    if (typeof document === 'undefined') {
      throw new ImageScrubError(
        'CANVAS_UNAVAILABLE',
        'HTML5 Canvas is unavailable in this environment.',
      )
    }

    const canvas = document.createElement('canvas')
    canvas.width = decoded.width
    canvas.height = decoded.height
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new ImageScrubError('CANVAS_UNAVAILABLE', 'Canvas 2D context is unavailable.')
    }

    decoded.draw(ctx)

    // Solid opaque black only — never reversible blur or pixelation
    ctx.fillStyle = '#000000'
    for (const box of blackoutRects) {
      const rect = boxToPixelRect(box, decoded.width, decoded.height)
      if (rect.width > 0 && rect.height > 0) {
        ctx.fillRect(rect.x, rect.y, rect.width, rect.height)
      }
    }

    const cleanBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) =>
          result
            ? resolve(result)
            : reject(new ImageScrubError('CANVAS_UNAVAILABLE', 'Failed to export scrubbed image.')),
        mimeType,
        mimeType === 'image/jpeg' ? quality : undefined,
      )
    })

    const afterReport = await inspectImageMetadata(cleanBlob)
    const remainingTagCount = afterReport.rawCount

    return {
      cleanBlob,
      mimeType,
      width: decoded.width,
      height: decoded.height,
      originalTagCount: beforeReport.rawCount,
      remainingTagCount,
      verifiedClean: remainingTagCount === 0,
      originalSize: file.size,
      cleanSize: cleanBlob.size,
      beforeReport,
      afterReport,
    }
  } finally {
    decoded.cleanup()
  }
}
