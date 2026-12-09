import piexif from 'piexifjs'

export interface TextSample {
  id: string
  name: string
  riskBadge: 'high' | 'medium' | 'safe'
  summary: string
  content: string
}

function buildStressUnicodeSample(): string {
  const repeatedLine =
    '2026-12-09T12:00:00Z [INFO] 🔒 worker=alpha-01 status=ok payload=café-naïve-日本語 👨‍👩‍👧‍👦 trace=ok\n'
  const padding = repeatedLine.repeat(2_200) // > 210 KB to verify safe 200 KB cap without UI freeze
  return [
    '🚨 Stress test log (100% synthetic) — café 日本語 👨‍👩‍👧‍👦',
    'Leak 1: AKIAFAKE00DEMO123456',
    'Leak 2 (repeated): AKIAFAKE00DEMO123456',
    'Contact: 🔒 demo.stress@example.test ✅',
    padding,
    'TAIL_SECRET_PAST_200KB: AKIAFAKE99BEYOND200K',
  ].join('\n')
}

/**
 * 100% synthetic/fictional test presets — zero real credentials, PII, or coordinates.
 */
export const SYNTHETIC_TEXT_SAMPLES: readonly TextSample[] = [
  {
    id: 'bug-report-secrets',
    name: 'Bug Report with Leaked Secrets',
    riskBadge: 'high',
    summary: 'High risk — fake AWS key, fake JWT, fake DB URI, and fake email',
    content: [
      '## Checkout Worker Timeout (Synthetic Demo Report)',
      'Reported by: Alex Demo <alex.demo@example.test>',
      '',
      'Environment excerpt:',
      'AWS_ACCESS_KEY_ID=AKIAFAKE00DEMO123456',
      'DATABASE_URL=postgres://demo_svc:FakePass99!@db.example.invalid:5432/demo_orders',
      'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJzeW50aGV0aWNfdXNlciIsImRlbW8iOnRydWV9.FakeSig000000000000000000000000000000000000',
    ].join('\n'),
  },
  {
    id: 'ambiguous-ticket',
    name: 'Ambiguous Support Ticket',
    riskBadge: 'medium',
    summary: 'Uncertain — non-Luhn 16-digit order ID, private IP 192.168.1.5, short code',
    content: [
      'Support ticket #DEMO-402 (Synthetic — review uncertain flags):',
      'Order tracking ID: 9812 3456 7890 1234',
      'Local test router: 192.168.1.5',
      'reset_token=K7mP9xQ2vL4n',
    ].join('\n'),
  },
  {
    id: 'safe-public-note',
    name: 'Already Safe Public Note',
    riskBadge: 'safe',
    summary: 'Clean — 0 risks, verifies no alarmist false positives',
    content: [
      'Public Release Note — v1.4.0',
      '- Added keyboard shortcuts and high-contrast focus states.',
      '- Confirmed zero outbound network traffic during local file inspection.',
      '- Release date: 2026-12-09 (build v1.4.0.2, loopback 127.0.0.1).',
    ].join('\n'),
  },
  {
    id: 'stress-unicode',
    name: 'Malformed / Stress Input',
    riskBadge: 'medium',
    summary: 'Edge case — >200 KB repeated log + Unicode/emoji + repeated secret',
    content: buildStressUnicodeSample(),
  },
]

// Valid minimal 1x1 baseline JPEG for deterministic Node/Vitest generation
const MINIMAL_JPEG_BASE64 =
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/2wBDAQMDAwQDBAgEBAgQCwkLEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdAB//2Q=='

const MINIMAL_JPEG_DATA_URL = `data:image/jpeg;base64,${MINIMAL_JPEG_BASE64}`

export const SYNTHETIC_EXIF_SPEC = {
  make: 'SyntheticCam',
  model: 'DemoPhone X1',
  software: 'ScrubSafe Synthetic Studio 1.0',
  dateTimeOriginal: '2026:12:09 12:00:00',
  latitude: 0.0,
  longitude: 0.0,
} as const

function renderSyntheticPhotoCanvasDataUrl(): string | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 760
  canvas.height = 460
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  // Archival forensic backdrop
  ctx.fillStyle = '#EAE7DD'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  // Specimen sheet simulating a document/receipt with clearly fictional data
  ctx.fillStyle = '#FCFBF7'
  ctx.fillRect(36, 32, 688, 396)
  ctx.strokeStyle = '#141412'
  ctx.lineWidth = 2
  ctx.strokeRect(36, 32, 688, 396)

  // Carbon ink header bar
  ctx.fillStyle = '#141412'
  ctx.fillRect(36, 32, 688, 72)
  ctx.fillStyle = '#FCFBF7'
  ctx.font = '600 20px monospace'
  ctx.fillText('SPECIMEN 01 // SYNTHETIC DEMO PHOTO', 62, 75)

  // Vermilion stamp on header right
  ctx.fillStyle = '#C43018'
  ctx.fillRect(546, 51, 152, 34)
  ctx.fillStyle = '#FCFBF7'
  ctx.font = '600 12px monospace'
  ctx.fillText('100% FICTIONAL', 568, 73)

  // Simulated sensitive lines for testing blackout boxes
  ctx.fillStyle = '#141412'
  ctx.font = '600 16px sans-serif'
  ctx.fillText('Drag solid blackout bars across the fictional fields below:', 62, 144)

  ctx.fillStyle = '#F4F2EB'
  ctx.fillRect(62, 164, 636, 156)
  ctx.strokeStyle = '#D4D0C5'
  ctx.lineWidth = 1.5
  ctx.strokeRect(62, 164, 636, 156)

  ctx.fillStyle = '#141412'
  ctx.font = '15px monospace'
  ctx.fillText('Name        : Alex Demo (Fictional)', 82, 200)
  ctx.fillText('Badge ID    : DEMO-0000-SAFE-9912', 82, 234)
  ctx.fillText('Home Street : 000 Null Island Way, Fictional City', 82, 268)
  ctx.fillText('Ticket Ref  : #SAFESPACE-DEMO-2026', 82, 302)

  // EXIF callout banner
  ctx.fillStyle = '#FCF0ED'
  ctx.fillRect(62, 342, 636, 60)
  ctx.strokeStyle = '#C43018'
  ctx.lineWidth = 1.5
  ctx.strokeRect(62, 342, 636, 60)
  ctx.fillStyle = '#C43018'
  ctx.font = '600 13px monospace'
  ctx.fillText(
    'EMBEDDED FAKE EXIF: GPS 0.0000, 0.0000 (NULL ISLAND) · SyntheticCam DemoPhone X1',
    80,
    369,
  )
  ctx.font = '12px monospace'
  ctx.fillText('DateTimeOriginal: 2026:12:09 12:00:00', 80, 391)

  return canvas.toDataURL('image/jpeg', 0.92)
}

function buildFakeExifBytes(): string {
  const exifObj = {
    '0th': {
      [piexif.ImageIFD.Make]: SYNTHETIC_EXIF_SPEC.make,
      [piexif.ImageIFD.Model]: SYNTHETIC_EXIF_SPEC.model,
      [piexif.ImageIFD.Software]: SYNTHETIC_EXIF_SPEC.software,
      [piexif.ImageIFD.DateTime]: SYNTHETIC_EXIF_SPEC.dateTimeOriginal,
    },
    Exif: {
      [piexif.ExifIFD.DateTimeOriginal]: SYNTHETIC_EXIF_SPEC.dateTimeOriginal,
    },
    GPS: {
      [piexif.GPSIFD.GPSLatitudeRef]: 'N',
      [piexif.GPSIFD.GPSLatitude]: piexif.GPSHelper.degToDmsRational(SYNTHETIC_EXIF_SPEC.latitude),
      [piexif.GPSIFD.GPSLongitudeRef]: 'E',
      [piexif.GPSIFD.GPSLongitude]: piexif.GPSHelper.degToDmsRational(
        SYNTHETIC_EXIF_SPEC.longitude,
      ),
    },
  }

  return piexif.dump(exifObj)
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

/** Generates a synthetic JPEG Data URL with 100% fictional EXIF + Null Island GPS metadata. */
export function createSyntheticExifPhotoDataUrl(): string {
  const baseDataUrl = renderSyntheticPhotoCanvasDataUrl() ?? MINIMAL_JPEG_DATA_URL
  return piexif.insert(buildFakeExifBytes(), baseDataUrl)
}

/** Generates a synthetic JPEG File with fictional EXIF + Null Island GPS for 1-click testing. */
export function createSyntheticExifPhoto(
  filename = 'synthetic-demo-photo-with-exif.jpg',
): File {
  const dataUrl = createSyntheticExifPhotoDataUrl()
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
  const bytes = base64ToUint8Array(base64)
  return new File([bytes.buffer as ArrayBuffer], filename, { type: 'image/jpeg' })
}

/** Strips EXIF segment from a JPEG data URL cleanly (useful for headless byte verification). */
export function stripJpegExifDataUrl(dataUrl: string): Uint8Array {
  const stripped = piexif.remove(dataUrl)
  const base64 = stripped.slice(stripped.indexOf(',') + 1)
  return base64ToUint8Array(base64)
}
