import {
  AlertCircle,
  Crosshair,
  Download,
  ImagePlus,
  PlusSquare,
  ShieldCheck,
  Square,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type PointerEvent,
} from 'react'
import {
  buildSafeFilename,
  clampBlackoutBox,
  inspectImageMetadata,
  stripImageMetadata,
  type BlackoutBox,
  type ImageMetadataReport,
  type StripImageResult,
} from '../engine/imageScrubber'
import { createSyntheticExifPhoto } from '../engine/syntheticSamples'
import { RiskPill } from './RiskPill'

interface DragPoint {
  x: number
  y: number
}

function formatKb(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  return `${(bytes / 1024).toFixed(1)} KB`
}

export function ImageScrubberPanel() {
  const [sourceFile, setSourceFile] = useState<File | null>(null)
  const [beforeReport, setBeforeReport] = useState<ImageMetadataReport | null>(null)
  const [boxes, setBoxes] = useState<BlackoutBox[]>([])
  const [draftBox, setDraftBox] = useState<BlackoutBox | null>(null)
  const [scrubResult, setScrubResult] = useState<StripImageResult | null>(null)
  const [isDraggingFile, setIsDraggingFile] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const overlayRef = useRef<HTMLDivElement | null>(null)
  const dragStartRef = useRef<DragPoint | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const loadRequestIdRef = useRef(0)

  const previewUrl = useMemo(
    () => (sourceFile ? URL.createObjectURL(sourceFile) : null),
    [sourceFile],
  )

  useEffect(() => {
    if (!previewUrl) return
    return () => URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  async function loadFile(file: File) {
    const reqId = ++loadRequestIdRef.current
    setError(null)
    setBoxes([])
    setDraftBox(null)
    setScrubResult(null)
    try {
      const report = await inspectImageMetadata(file)
      if (reqId !== loadRequestIdRef.current) return
      setSourceFile(file)
      setBeforeReport(report)
    } catch (err) {
      if (reqId !== loadRequestIdRef.current) return
      setSourceFile(null)
      setBeforeReport(null)
      setError(
        err instanceof Error
          ? err.message
          : 'Could not read this file. Please choose a valid JPEG, PNG, or WebP image.',
      )
    }
  }

  function handleFileInput(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) void loadFile(file)
    e.target.value = ''
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setIsDraggingFile(false)
    const file = e.dataTransfer.files?.[0]
    if (file) void loadFile(file)
  }

  function handleLoadSample() {
    void loadFile(createSyntheticExifPhoto())
  }

  function getNormalizedPoint(e: PointerEvent<HTMLDivElement>): DragPoint | null {
    const rect = overlayRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0 || rect.height === 0) return null
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    }
  }

  function handlePointerDown(e: PointerEvent<HTMLDivElement>) {
    const point = getNormalizedPoint(e)
    if (!point) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragStartRef.current = point
    setDraftBox({ id: 'draft', x: point.x, y: point.y, width: 0, height: 0 })
  }

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    const start = dragStartRef.current
    if (!start) return
    const current = getNormalizedPoint(e)
    if (!current) return
    setDraftBox(
      clampBlackoutBox({
        id: 'draft',
        x: Math.min(start.x, current.x),
        y: Math.min(start.y, current.y),
        width: Math.abs(current.x - start.x),
        height: Math.abs(current.y - start.y),
      }),
    )
  }

  function finishDrag() {
    if (draftBox && draftBox.width >= 0.015 && draftBox.height >= 0.015) {
      setBoxes((prev) => [...prev, { ...draftBox, id: `box-${Date.now()}-${prev.length}` }])
      setScrubResult(null)
    }
    dragStartRef.current = null
    setDraftBox(null)
  }

  // Keyboard / single-pointer WCAG 2.2 fallback so blackout redaction never requires dragging alone
  function handleAddQuickBar() {
    setBoxes((prev) => {
      const yOffset = Math.min(0.78, 0.38 + (prev.length % 5) * 0.08)
      return [
        ...prev,
        { id: `box-${Date.now()}-${prev.length}`, x: 0.1, y: yOffset, width: 0.8, height: 0.075 },
      ]
    })
    setScrubResult(null)
  }

  function handleUndoBox() {
    setBoxes((prev) => prev.slice(0, -1))
    setScrubResult(null)
  }

  function handleClearBoxes() {
    setBoxes([])
    setScrubResult(null)
  }

  async function handleScrub() {
    if (!sourceFile) return
    setIsProcessing(true)
    setError(null)
    try {
      const result = await stripImageMetadata(sourceFile, boxes)
      setScrubResult(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image scrubbing failed.')
    } finally {
      setIsProcessing(false)
    }
  }

  function handleDownload() {
    if (!scrubResult || !sourceFile) return
    const url = URL.createObjectURL(scrubResult.cleanBlob)
    const link = document.createElement('a')
    link.href = url
    link.download = buildSafeFilename(sourceFile.name, scrubResult.mimeType)
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function handlePreviewDecodeError() {
    setSourceFile(null)
    setBeforeReport(null)
    setBoxes([])
    setDraftBox(null)
    setScrubResult(null)
    setError('Could not decode image pixels. The file appears corrupted or truncated.')
  }

  return (
    <section
      aria-label="Photo EXIF and Screenshot Blackout Studio"
      onDragOver={(e) => {
        e.preventDefault()
        setIsDraggingFile(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFile(false)
      }}
      onDrop={handleDrop}
      className="flex flex-1 flex-col"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileInput}
        className="sr-only"
        id="image-file-input"
      />

      {/* Error Strip */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-signal-red-rule bg-signal-red-tint px-4 py-3 text-xs text-signal-red sm:px-5"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <span className="font-mono font-semibold uppercase tracking-wider">
                FILE REJECTED //{' '}
              </span>
              <span className="font-medium">{error}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="rounded-xs border border-signal-red-rule bg-paper-elevated px-2.5 py-1 font-mono text-[11px] font-medium uppercase tracking-wider text-signal-red hover:border-signal-red"
          >
            Dismiss
          </button>
        </div>
      )}

      {!sourceFile ? (
        /* Full-Height Forensic Contact-Sheet Dropzone */
        <div className="drafting-mat flex flex-1 flex-col items-center justify-center p-6 sm:p-10">
          <div
            className={`relative w-full max-w-2xl border bg-paper-elevated p-8 transition-colors sm:p-10 ${
              isDraggingFile ? 'border-2 border-signal-red bg-signal-red-tint/40' : 'border-rule-strong'
            }`}
          >
            {/* Corner Photographic Registration Marks */}
            <span className="pointer-events-none absolute -top-px -left-px h-3.5 w-3.5 border-t-2 border-l-2 border-ink" aria-hidden="true" />
            <span className="pointer-events-none absolute -top-px -right-px h-3.5 w-3.5 border-t-2 border-r-2 border-ink" aria-hidden="true" />
            <span className="pointer-events-none absolute -bottom-px -left-px h-3.5 w-3.5 border-b-2 border-l-2 border-ink" aria-hidden="true" />
            <span className="pointer-events-none absolute -bottom-px -right-px h-3.5 w-3.5 border-b-2 border-r-2 border-ink" aria-hidden="true" />

            <div className="flex flex-col items-start gap-6">
              <div className="flex w-full items-center justify-between border-b border-rule pb-4">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
                  02 / PHOTO EXIF &amp; PIXEL BLACKOUT STUDIO
                </span>
                <RiskPill variant="safe" label="JPEG · PNG · WEBP" />
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                  {isDraggingFile
                    ? 'Release photo to inspect locally'
                    : 'Strip hidden GPS & burn permanent blackouts'}
                </h2>
                <p className="max-w-xl text-sm leading-relaxed text-ink-secondary">
                  Drop an image anywhere on this drafting mat to inspect embedded EXIF tags, draw opaque pixel blackouts over sensitive text or faces, and verify 0 tags remain before export.
                </p>
              </div>

              <div className="flex w-full flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleLoadSample}
                  className="inline-flex h-11 items-center gap-2 rounded-xs bg-ink px-5 text-xs font-semibold uppercase tracking-wider text-paper-elevated transition-opacity hover:opacity-90"
                >
                  <Crosshair className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Load Synthetic Photo (Fake GPS &amp; EXIF)</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-11 items-center gap-2 rounded-xs border border-ink bg-paper-elevated px-5 text-xs font-semibold uppercase tracking-wider text-ink transition-colors hover:bg-paper-hover"
                >
                  <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Browse Local Image</span>
                </button>
              </div>

              <div className="grid w-full grid-cols-1 gap-px border border-rule bg-rule sm:grid-cols-3">
                {[
                  {
                    step: '01',
                    title: 'EXIF & GPS Scan',
                    desc: 'Detects coordinates, device serials, camera model & timestamps.',
                  },
                  {
                    step: '02',
                    title: 'Opaque Blackout',
                    desc: 'Burns solid #000000 pixels — never reversible blur.',
                  },
                  {
                    step: '03',
                    title: 'Double-Verified',
                    desc: 'Re-parses exported bytes via exifr to confirm 0 tags.',
                  },
                ].map((item) => (
                  <div key={item.step} className="bg-paper p-3.5">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                      {item.step} // {item.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Loaded 2-Column Forensic Lightbox Studio */
        <div className="grid flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_410px] lg:divide-x lg:divide-rule">
          {/* Left: Lightbox & Blackout Canvas */}
          <div className="flex flex-col">
            {/* Top Specimen Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule bg-paper px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                  SPECIMEN
                </span>
                <code className="truncate font-mono text-xs font-medium text-ink">
                  {sourceFile.name}
                </code>
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-muted">
                  ({formatKb(sourceFile.size)})
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleLoadSample}
                  className="inline-flex h-8 items-center gap-1.5 rounded-xs border border-rule bg-paper-elevated px-2.5 font-mono text-[11px] font-medium uppercase tracking-wider text-ink-secondary transition-colors hover:border-ink hover:text-ink"
                >
                  <Crosshair className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Demo EXIF</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-xs border border-ink bg-paper-elevated px-2.5 font-mono text-[11px] font-medium uppercase tracking-wider text-ink transition-colors hover:bg-paper-hover"
                >
                  <ImagePlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Replace</span>
                </button>
              </div>
            </div>

            {/* Interactive Drafting Mat */}
            <div
              className={`drafting-mat relative flex min-h-[420px] flex-1 flex-col items-center justify-center p-5 sm:p-8 ${
                isDraggingFile ? 'ring-2 ring-inset ring-signal-red' : ''
              }`}
            >
              {previewUrl && (
                <div className="relative inline-block select-none touch-none border border-ink/30 bg-white">
                  <img
                    src={previewUrl}
                    alt={sourceFile.name}
                    draggable={false}
                    onError={handlePreviewDecodeError}
                    className="block max-h-[520px] max-w-full w-auto h-auto"
                  />
                  <div
                    ref={overlayRef}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={finishDrag}
                    onPointerCancel={finishDrag}
                    aria-label="Blackout drawing surface. Click and drag to draw permanent black redaction boxes."
                    className="absolute inset-0 cursor-crosshair"
                  >
                    {boxes.map((box) => (
                      <div
                        key={box.id}
                        style={{
                          left: `${box.x * 100}%`,
                          top: `${box.y * 100}%`,
                          width: `${box.width * 100}%`,
                          height: `${box.height * 100}%`,
                        }}
                        className="pointer-events-none absolute bg-black"
                      />
                    ))}
                    {draftBox && (
                      <div
                        style={{
                          left: `${draftBox.x * 100}%`,
                          top: `${draftBox.y * 100}%`,
                          width: `${draftBox.width * 100}%`,
                          height: `${draftBox.height * 100}%`,
                        }}
                        className="pointer-events-none absolute border border-signal-red bg-black/85"
                      />
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Docked Bottom Blackout Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule bg-paper-elevated px-4 py-2.5">
              <div className="flex items-center gap-2 font-mono text-[11px] text-ink-secondary">
                <Square className="h-3.5 w-3.5 fill-ink text-ink shrink-0" aria-hidden="true" />
                <span className="uppercase tracking-wider">
                  Blackout Brush ·{' '}
                  <strong className="tabular-nums text-ink">{boxes.length}</strong>{' '}
                  {boxes.length === 1 ? 'bar' : 'bars'} staged
                </span>
                <span className="hidden text-ink-muted sm:inline">
                  (Click &amp; drag directly on image)
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleAddQuickBar}
                  title="Keyboard-accessible alternative to dragging: places a blackout bar across the image"
                  className="inline-flex h-8 items-center gap-1.5 rounded-xs border border-rule bg-paper-elevated px-2.5 font-mono text-[11px] font-medium uppercase tracking-wider text-ink transition-colors hover:border-ink"
                >
                  <PlusSquare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Add Bar</span>
                </button>
                <button
                  type="button"
                  onClick={handleUndoBox}
                  disabled={boxes.length === 0}
                  className="inline-flex h-8 items-center gap-1.5 rounded-xs border border-rule bg-paper-elevated px-2.5 font-mono text-[11px] font-medium uppercase tracking-wider text-ink-secondary transition-colors hover:border-ink hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Undo2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Undo</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearBoxes}
                  disabled={boxes.length === 0}
                  className="inline-flex h-8 items-center gap-1.5 rounded-xs border border-rule bg-paper-elevated px-2.5 font-mono text-[11px] font-medium uppercase tracking-wider text-ink-secondary transition-colors hover:border-signal-red hover:text-signal-red disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Forensic Metadata Inspector Rail */}
          <aside aria-label="Image Metadata Inspector" className="flex flex-col bg-paper">
            <div className="flex h-10 items-center justify-between border-b border-rule px-4">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-secondary">
                Metadata Forensic Rail
              </span>
              {beforeReport && (
                <RiskPill
                  variant={
                    beforeReport.hasGps
                      ? 'high'
                      : beforeReport.hasMetadata
                        ? 'medium'
                        : 'safe'
                  }
                  label={
                    beforeReport.hasGps
                      ? 'GPS EXPOSED'
                      : beforeReport.hasMetadata
                        ? `${beforeReport.rawCount} TAGS`
                        : 'NO EXIF'
                  }
                />
              )}
            </div>

            {/* 2-Cell Exposure Telemetry */}
            {beforeReport && (
              <div className="grid grid-cols-2 divide-x divide-rule border-b border-rule bg-paper-elevated">
                <div className="px-4 py-3">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                    EXIF Tags Found
                  </p>
                  <p
                    className={`mt-0.5 font-mono text-2xl font-semibold tabular-nums leading-none ${
                      beforeReport.rawCount > 0 ? 'text-signal-amber' : 'text-stamp-green'
                    }`}
                  >
                    {beforeReport.rawCount}
                  </p>
                </div>
                <div className="px-4 py-3">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                    GPS Location
                  </p>
                  <p
                    className={`mt-1 font-mono text-sm font-semibold uppercase tracking-wider leading-none ${
                      beforeReport.hasGps ? 'text-signal-red' : 'text-stamp-green'
                    }`}
                  >
                    {beforeReport.hasGps ? 'EXPOSED' : 'NOT FOUND'}
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-1 flex-col gap-4 p-4">
              {/* High-Risk GPS Coordinate Dossier */}
              {beforeReport?.gpsCoordinates && (
                <div className="border border-signal-red-rule border-l-[3px] border-l-signal-red bg-signal-red-tint p-3.5 text-signal-red">
                  <div className="flex items-center gap-2">
                    <Crosshair className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-widest">
                      Hidden GPS Coordinates
                    </span>
                  </div>
                  <p className="mt-1.5 font-mono text-sm font-semibold tabular-nums text-ink">
                    LAT {beforeReport.gpsCoordinates.latitude.toFixed(4)}° · LNG{' '}
                    {beforeReport.gpsCoordinates.longitude.toFixed(4)}°
                  </p>
                  <p className="mt-1 text-[11px] text-signal-red">
                    Embedded location reveals where this photo was captured.
                  </p>
                </div>
              )}

              {/* Dense Monospace Metadata Key-Value Table */}
              {beforeReport && beforeReport.fields.length > 0 ? (
                <div className="border border-rule bg-paper-elevated">
                  <div className="flex items-center justify-between border-b border-rule bg-paper/60 px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                    <span>Field</span>
                    <span>Extracted Value</span>
                  </div>
                  <dl className="forensic-scroll max-h-60 divide-y divide-rule overflow-y-auto text-xs">
                    {beforeReport.fields.map((field) => (
                      <div
                        key={field.key}
                        className="flex items-start justify-between gap-3 px-3 py-2"
                      >
                        <dt className="flex items-center gap-2 font-medium text-ink-secondary">
                          <span
                            className={`h-1.5 w-1.5 shrink-0 ${
                              field.risk === 'high' ? 'bg-signal-red' : 'bg-signal-amber'
                            }`}
                            aria-hidden="true"
                          />
                          <span>{field.label}</span>
                        </dt>
                        <dd
                          className={`text-right font-mono text-[11px] break-all ${
                            field.risk === 'high' ? 'font-semibold text-signal-red' : 'text-ink'
                          }`}
                        >
                          {field.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : (
                <div className="border border-stamp-green-rule bg-stamp-green-tint p-3.5 text-xs text-stamp-green">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider">
                    0 EXIF / GPS TAGS PRESENT
                  </p>
                  <p className="mt-1 leading-relaxed text-ink-secondary">
                    No hidden camera or location tags were found. You can still draw blackout bars on the canvas and export a freshly re-encoded copy.
                  </p>
                </div>
              )}

              {/* Primary Scrub Trigger */}
              <button
                type="button"
                onClick={handleScrub}
                disabled={isProcessing}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xs bg-ink px-4 font-mono text-xs font-semibold uppercase tracking-wider text-paper-elevated transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {isProcessing ? 'Re-Encoding & Re-Scanning…' : 'Scrub Metadata & Re-Verify'}
                </span>
              </button>

              {/* Post-Scrub Double-Verification Audit Stamp */}
              {scrubResult && (
                <div
                  role="status"
                  aria-atomic="true"
                  className={`space-y-3 bg-paper-elevated p-4 ${
                    scrubResult.verifiedClean
                      ? 'audit-stamp'
                      : 'border-2 border-signal-red'
                  }`}
                >
                  <div className="space-y-1">
                    <p
                      className={`font-mono text-xs font-bold uppercase tracking-widest ${
                        scrubResult.verifiedClean ? 'text-stamp-green' : 'text-signal-red'
                      }`}
                    >
                      {scrubResult.verifiedClean
                        ? `STAMP // VERIFIED CLEAN (${scrubResult.originalTagCount} → 0 TAGS)`
                        : `ALERT // ${scrubResult.remainingTagCount} TAGS REMAINING`}
                    </p>
                    <p className="text-xs leading-relaxed text-ink-secondary">
                      Exported bytes re-scanned locally via{' '}
                      <code className="font-mono text-ink">exifr</code>.
                    </p>
                  </div>

                  <dl className="grid grid-cols-3 gap-px border border-rule bg-rule font-mono text-[11px]">
                    <div className="bg-paper px-2.5 py-2">
                      <dt className="text-[9px] uppercase tracking-wider text-ink-muted">Canvas</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums text-ink">
                        {scrubResult.width}×{scrubResult.height}
                      </dd>
                    </div>
                    <div className="bg-paper px-2.5 py-2">
                      <dt className="text-[9px] uppercase tracking-wider text-ink-muted">Size</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums text-stamp-green">
                        {formatKb(scrubResult.cleanSize)}
                      </dd>
                    </div>
                    <div className="bg-paper px-2.5 py-2">
                      <dt className="text-[9px] uppercase tracking-wider text-ink-muted">Blackouts</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums text-ink">
                        {boxes.length} burned
                      </dd>
                    </div>
                  </dl>

                  <button
                    type="button"
                    onClick={handleDownload}
                    className={`inline-flex h-10 w-full items-center justify-center gap-2 rounded-xs px-4 font-mono text-xs font-semibold uppercase tracking-wider text-paper-elevated transition-opacity hover:opacity-90 ${
                      scrubResult.verifiedClean ? 'bg-stamp-green' : 'bg-signal-red'
                    }`}
                  >
                    <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      Download {buildSafeFilename(sourceFile.name, scrubResult.mimeType)}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </section>
  )
}
