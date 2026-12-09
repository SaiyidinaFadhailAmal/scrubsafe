import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  boxToPixelRect,
  buildSafeFilename,
  clampBlackoutBox,
  ImageScrubError,
  inspectImageMetadata,
  MAX_IMAGE_BYTES,
  stripImageMetadata,
} from '../imageScrubber'
import {
  createSyntheticExifPhoto,
  createSyntheticExifPhotoDataUrl,
  stripJpegExifDataUrl,
  SYNTHETIC_EXIF_SPEC,
} from '../syntheticSamples'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('imageScrubber — synthetic EXIF photo & inspection', () => {
  it('generates a valid JPEG File starting with JPEG SOI magic bytes', async () => {
    const file = createSyntheticExifPhoto()
    expect(file).toBeInstanceOf(File)
    expect(file.type).toBe('image/jpeg')

    const bytes = new Uint8Array(await file.arrayBuffer())
    expect(bytes[0]).toBe(0xff)
    expect(bytes[1]).toBe(0xd8)
    expect(bytes[2]).toBe(0xff)
  })

  it('extracts Null Island GPS (0.0000, 0.0000) as high risk and camera/timestamp tags as medium risk', async () => {
    const file = createSyntheticExifPhoto()
    const report = await inspectImageMetadata(file)

    expect(report.hasMetadata).toBe(true)
    expect(report.hasGps).toBe(true)
    expect(report.gpsCoordinates).not.toBeNull()
    expect(report.gpsCoordinates!.latitude).toBeCloseTo(SYNTHETIC_EXIF_SPEC.latitude, 4)
    expect(report.gpsCoordinates!.longitude).toBeCloseTo(SYNTHETIC_EXIF_SPEC.longitude, 4)

    const latField = report.fields.find((f) => f.key === 'latitude')
    expect(latField?.risk).toBe('high')

    const makeField = report.fields.find((f) => f.key === 'Make')
    expect(makeField?.value).toBe('SyntheticCam')
    expect(makeField?.risk).toBe('medium')

    const modelField = report.fields.find((f) => f.key === 'Model')
    expect(modelField?.value).toBe('DemoPhone X1')
    expect(modelField?.risk).toBe('medium')

    const dateField = report.fields.find((f) => f.key === 'DateTimeOriginal')
    expect(dateField?.value).toBe('2026-12-09 12:00:00')
    expect(dateField?.risk).toBe('medium')
  })

  it('verifies zero remaining EXIF and GPS tags on stripped JPEG bytes', async () => {
    const dirtyDataUrl = createSyntheticExifPhotoDataUrl()
    const cleanBytes = stripJpegExifDataUrl(dirtyDataUrl)

    const after = await inspectImageMetadata(cleanBytes)
    expect(after.hasMetadata).toBe(false)
    expect(after.hasGps).toBe(false)
    expect(after.gpsCoordinates).toBeNull()
    expect(after.rawCount).toBe(0)
    expect(after.fields).toHaveLength(0)
  })
})

describe('imageScrubber — canvas stripping & post-strip re-verification', () => {
  it('draws blackout rectangles onto canvas, strips metadata, and auto-verifies remainingTagCount === 0', async () => {
    const dirtyFile = createSyntheticExifPhoto()
    const cleanBytes = stripJpegExifDataUrl(createSyntheticExifPhotoDataUrl())
    const cleanBlob = new Blob([cleanBytes.buffer as ArrayBuffer], { type: 'image/jpeg' })

    const drawImage = vi.fn()
    const fillRect = vi.fn()
    const mockCtx = { fillStyle: '', drawImage, fillRect }
    const closeBitmap = vi.fn()

    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 800, height: 600, close: closeBitmap })),
    )
    vi.stubGlobal('document', {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => mockCtx,
        toBlob: (cb: (b: Blob | null) => void) => cb(cleanBlob),
      }),
    })

    const result = await stripImageMetadata(dirtyFile, [
      { id: 'box-1', x: 0.1, y: 0.2, width: 0.5, height: 0.25 },
    ])

    expect(drawImage).toHaveBeenCalledTimes(1)
    expect(mockCtx.fillStyle).toBe('#000000')
    expect(fillRect).toHaveBeenCalledWith(80, 120, 400, 150)
    expect(closeBitmap).toHaveBeenCalledTimes(1)
    expect(result.originalTagCount).toBeGreaterThan(0)
    expect(result.remainingTagCount).toBe(0)
    expect(result.verifiedClean).toBe(true)
    expect(result.originalSize).toBe(dirtyFile.size)
    expect(result.cleanSize).toBe(cleanBlob.size)
  })

  it('honestly flags verifiedClean: false if exported bytes still retain EXIF metadata', async () => {
    const dirtyFile = createSyntheticExifPhoto()

    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 200, height: 200, close: vi.fn() })),
    )
    vi.stubGlobal('document', {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({ fillStyle: '', drawImage: vi.fn(), fillRect: vi.fn() }),
        // Simulate a buggy exporter returning unstripped bytes
        toBlob: (cb: (b: Blob | null) => void) => cb(dirtyFile),
      }),
    })

    const result = await stripImageMetadata(dirtyFile)
    expect(result.remainingTagCount).toBeGreaterThan(0)
    expect(result.verifiedClean).toBe(false)
  })
})

describe('imageScrubber — error paths & validation', () => {
  it('rejects unsupported PDF files cleanly', async () => {
    const pdf = new File(['%PDF-1.7 dummy'], 'statement.pdf', { type: 'application/pdf' })
    await expect(stripImageMetadata(pdf)).rejects.toMatchObject({
      name: 'ImageScrubError',
      code: 'UNSUPPORTED_TYPE',
    })
  })

  it('rejects unsupported plain-text files cleanly', async () => {
    const txt = new File(['hello world'], 'notes.txt', { type: 'text/plain' })
    await expect(inspectImageMetadata(txt)).rejects.toMatchObject({
      code: 'UNSUPPORTED_TYPE',
    })
  })

  it('rejects SVG vector files cleanly', async () => {
    const svg = new File(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], 'icon.svg', {
      type: 'image/svg+xml',
    })
    await expect(stripImageMetadata(svg)).rejects.toMatchObject({
      code: 'UNSUPPORTED_TYPE',
    })
  })

  it('rejects corrupt non-image bytes disguised with an image/jpeg MIME type', async () => {
    const fakeJpg = new File(['not actually a jpeg binary payload'], 'fake.jpg', {
      type: 'image/jpeg',
    })
    await expect(stripImageMetadata(fakeJpg)).rejects.toMatchObject({
      code: 'CORRUPT_IMAGE',
    })
  })

  it('rejects empty 0-byte files cleanly', async () => {
    const empty = new File([], 'empty.jpg', { type: 'image/jpeg' })
    await expect(inspectImageMetadata(empty)).rejects.toBeInstanceOf(ImageScrubError)
    await expect(inspectImageMetadata(empty)).rejects.toMatchObject({
      code: 'EMPTY_FILE',
    })
  })

  it('rejects oversized files exceeding the 25 MB browser safety cap', async () => {
    const oversized = new Blob([new Uint8Array(MAX_IMAGE_BYTES + 1)], { type: 'image/jpeg' })
    await expect(stripImageMetadata(oversized)).rejects.toMatchObject({
      code: 'FILE_TOO_LARGE',
    })
  })

  it('clamps out-of-bounds blackout boxes, maps pixels, and sanitizes export filenames', () => {
    const clamped = clampBlackoutBox({ id: 'b1', x: -0.2, y: 0.25, width: 0.7, height: 1.5 })
    expect(clamped.x).toBe(0)
    expect(clamped.y).toBe(0.25)
    expect(clamped.width).toBeCloseTo(0.5, 6)
    expect(clamped.height).toBeCloseTo(0.75, 6)

    expect(boxToPixelRect(clamped, 1000, 800)).toEqual({
      x: 0,
      y: 200,
      width: 500,
      height: 600,
    })

    expect(buildSafeFilename('C:\\Photos\\my receipt (1).JPEG', 'image/jpeg')).toBe(
      'my-receipt-1-scrubbed.jpg',
    )
    expect(buildSafeFilename('screenshot.png', 'image/png')).toBe('screenshot-scrubbed.png')
    expect(buildSafeFilename('...', 'image/jpeg')).toBe('image-scrubbed.jpg')
  })
})
