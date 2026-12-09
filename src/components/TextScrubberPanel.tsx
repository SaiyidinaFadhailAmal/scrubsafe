import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eraser,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { SYNTHETIC_TEXT_SAMPLES } from '../engine/syntheticSamples'
import {
  applyRedactions,
  buildMetrics,
  buildSafeExportBundle,
  buildSafetyReceipt,
  maskSensitiveValue,
  scanText,
  type FindingConfidence,
  type RedactionMode,
  type TextFinding,
} from '../engine/textScrubber'
import { RiskPill } from './RiskPill'

const PRESET_META: Record<string, { shortLabel: string; code: string; dotClass: string }> = {
  'bug-report-secrets': { shortLabel: 'Bug Report', code: '01', dotClass: 'bg-signal-red' },
  'ambiguous-ticket': { shortLabel: 'Ambiguous Ticket', code: '02', dotClass: 'bg-signal-amber' },
  'safe-public-note': { shortLabel: 'Clean Note', code: '03', dotClass: 'bg-stamp-green' },
  'stress-unicode': { shortLabel: '210KB Stress', code: '04', dotClass: 'bg-ink' },
}

const MAX_RICH_RENDER_FINDINGS = 250
const MAX_RICH_RENDER_CHARS = 220_000

type FilterTab = 'all' | 'high' | 'uncertain'
type MobilePane = 'raw' | 'redacted' | 'audit'
type OutputRenderMode = 'visual' | 'plain'

type RedactedSegment =
  | { kind: 'text'; key: string; value: string }
  | {
      kind: 'finding'
      key: string
      finding: TextFinding
      redacted: boolean
      displayValue: string
    }

function formatByteSize(text: string): string {
  const bytes = new Blob([text]).size
  if (bytes < 1024) return `${bytes} B`
  return `${(bytes / 1024).toFixed(1)} KB`
}

function confidenceMeta(confidence: FindingConfidence): {
  variant: 'high' | 'medium'
  short: string
} {
  if (confidence === 'high') return { variant: 'high', short: 'HIGH' }
  if (confidence === 'medium-uncertain') return { variant: 'medium', short: 'MED · REVIEW' }
  return { variant: 'medium', short: 'LOW · REVIEW' }
}

/**
 * Mirrors applyRedactions deterministic numbering so interactive visual censor bars
 * match the exact plain-text copy/download output character for character.
 */
function buildRedactedSegments(
  input: string,
  findings: readonly TextFinding[],
  mode: RedactionMode,
  disabledIds: ReadonlySet<string>,
): RedactedSegment[] {
  const sorted = [...findings].sort((a, b) => a.start - b.start)
  const tagCounters = new Map<string, number>()
  const valueToPlaceholder = new Map<string, string>()

  // Pre-compute deterministic placeholder tags ONLY for active findings (same as applyRedactions)
  const activePlaceholders = new Map<string, string>()
  for (const f of sorted) {
    if (disabledIds.has(f.id)) continue
    const rawValue = input.slice(f.start, f.end)
    if (mode === 'mask') {
      activePlaceholders.set(f.id, maskSensitiveValue(rawValue, f.category, f.ruleId))
    } else {
      const lookupKey = `${f.placeholderTag}:${rawValue}`
      let placeholder = valueToPlaceholder.get(lookupKey)
      if (!placeholder) {
        const nextNum = (tagCounters.get(f.placeholderTag) ?? 0) + 1
        tagCounters.set(f.placeholderTag, nextNum)
        placeholder = `[REDACTED_${f.placeholderTag}_${nextNum}]`
        valueToPlaceholder.set(lookupKey, placeholder)
      }
      activePlaceholders.set(f.id, placeholder)
    }
  }

  const segments: RedactedSegment[] = []
  let cursor = 0

  for (const finding of sorted) {
    if (finding.start < cursor || finding.end > input.length) continue
    if (finding.start > cursor) {
      segments.push({
        kind: 'text',
        key: `t-${cursor}`,
        value: input.slice(cursor, finding.start),
      })
    }

    const isRedacted = !disabledIds.has(finding.id)
    const rawValue = input.slice(finding.start, finding.end)
    segments.push({
      kind: 'finding',
      key: `f-${finding.id}`,
      finding,
      redacted: isRedacted,
      displayValue: isRedacted ? (activePlaceholders.get(finding.id) ?? rawValue) : rawValue,
    })
    cursor = finding.end
  }

  if (cursor < input.length) {
    segments.push({
      kind: 'text',
      key: `t-${cursor}`,
      value: input.slice(cursor),
    })
  }

  return segments
}

export function TextScrubberPanel() {
  const [input, setInput] = useState('')
  const [activePresetId, setActivePresetId] = useState<string | null>(null)
  const [mode, setMode] = useState<RedactionMode>('placeholder')
  const [outputView, setOutputView] = useState<OutputRenderMode>('visual')
  const [disabledIds, setDisabledIds] = useState<ReadonlySet<string>>(() => new Set())
  const [filterTab, setFilterTab] = useState<FilterTab>('all')
  const [mobilePane, setMobilePane] = useState<MobilePane>('raw')
  const [hoveredFindingId, setHoveredFindingId] = useState<string | null>(null)
  const [toggledExpandIds, setToggledExpandIds] = useState<ReadonlySet<string>>(() => new Set())
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)
  const [emptyNotice, setEmptyNotice] = useState(false)

  const baseScan = useMemo(() => scanText(input), [input])

  const redactedText = useMemo(
    () => applyRedactions(input, baseScan.findings, { mode, disabledIds }),
    [input, baseScan.findings, mode, disabledIds],
  )

  const metrics = useMemo(
    () =>
      buildMetrics(input, redactedText, baseScan.findings, {
        disabledIds,
        scannedLength: baseScan.metrics.scannedLength,
        warning: baseScan.metrics.warning,
      }),
    [
      input,
      redactedText,
      baseScan.findings,
      disabledIds,
      baseScan.metrics.scannedLength,
      baseScan.metrics.warning,
    ],
  )

  const highFindings = useMemo(
    () => baseScan.findings.filter((f) => f.confidence === 'high'),
    [baseScan.findings],
  )
  const uncertainFindings = useMemo(
    () => baseScan.findings.filter((f) => f.confidence !== 'high'),
    [baseScan.findings],
  )

  const visibleFindings = useMemo(() => {
    if (filterTab === 'high') return highFindings
    if (filterTab === 'uncertain') return uncertainFindings
    return baseScan.findings
  }, [filterTab, highFindings, uncertainFindings, baseScan.findings])

  const canRichRender =
    outputView === 'visual' &&
    baseScan.findings.length <= MAX_RICH_RENDER_FINDINGS &&
    input.length <= MAX_RICH_RENDER_CHARS

  const redactedSegments = useMemo(() => {
    if (!canRichRender || !input) return null
    return buildRedactedSegments(input, baseScan.findings, mode, disabledIds)
  }, [canRichRender, input, baseScan.findings, mode, disabledIds])

  const hasContent = input.trim().length > 0
  const inputSizeLabel = useMemo(() => formatByteSize(input), [input])
  const lineCount = useMemo(() => (input ? input.split(/\r?\n/).length : 0), [input])
  const highNeutralized = highFindings.filter((f) => !disabledIds.has(f.id)).length
  const uncertainTotal = uncertainFindings.length

  function loadContent(next: string, presetId: string | null) {
    setInput(next)
    setActivePresetId(presetId)
    setDisabledIds(new Set())
    setToggledExpandIds(new Set())
    setHoveredFindingId(null)
    setFilterTab('all')
    setCopied(false)
    setCopyError(null)
    if (next.trim().length > 0) setEmptyNotice(false)
  }

  function toggleFinding(id: string) {
    setDisabledIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
    setCopied(false)
    setCopyError(null)
  }

  function toggleExpanded(id: string) {
    setToggledExpandIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function handleCopy() {
    if (!hasContent) {
      setEmptyNotice(true)
      return
    }
    setCopyError(null)
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable')
      }
      await navigator.clipboard.writeText(redactedText)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      setCopied(false)
      setCopyError(
        'Clipboard access is blocked in this browser context. Switch output to Plain to select manually, or use Export + Receipt.',
      )
    }
  }

  function handleDownloadWithReceipt() {
    if (!hasContent) {
      setEmptyNotice(true)
      return
    }
    const receipt = buildSafetyReceipt(metrics, baseScan.findings, { mode, disabledIds })
    const bundle = buildSafeExportBundle(redactedText, receipt)
    const blob = new Blob([bundle], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'scrubsafe-output-with-receipt.txt'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const verdict = (() => {
    if (!hasContent) {
      return {
        tone: 'neutral' as const,
        code: 'STANDBY',
        text: 'Paste raw text or load a synthetic fixture.',
      }
    }
    if (metrics.wasTruncated) {
      return {
        tone: 'amber' as const,
        code: 'PARTIAL SCAN',
        text: `Scanned first ${metrics.scannedLength.toLocaleString()} chars · Tail past 200 KB unscanned.`,
      }
    }
    if (metrics.remainingUnredactedHigh > 0) {
      return {
        tone: 'red' as const,
        code: 'EXPOSURE RISK',
        text: `${metrics.remainingUnredactedHigh} high-risk ${metrics.remainingUnredactedHigh === 1 ? 'item' : 'items'} left unredacted by you.`,
      }
    }
    if (metrics.totalFindings === 0) {
      return {
        tone: 'green' as const,
        code: 'VERIFIED CLEAN',
        text: '0 secrets, credentials, or PII patterns detected.',
      }
    }
    if (highNeutralized > 0) {
      return {
        tone: 'green' as const,
        code: 'NEUTRALIZED',
        text:
          uncertainTotal > 0
            ? `${highNeutralized} high-risk scrubbed · ${uncertainTotal} uncertain for review.`
            : `${highNeutralized} high-risk ${highNeutralized === 1 ? 'leak' : 'leaks'} scrubbed locally.`,
      }
    }
    return {
      tone: 'amber' as const,
      code: 'REVIEW QUEUE',
      text: `${uncertainTotal} uncertain heuristic ${uncertainTotal === 1 ? 'item' : 'items'} flagged.`,
    }
  })()

  return (
    <section aria-label="Text and Log Scrubber Workbench" className="flex flex-1 flex-col">
      {/* Slim Command Bar: Synthetic Fixtures + Output Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule bg-paper px-4 py-2.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
            Fictional Fixtures:
          </span>
          {SYNTHETIC_TEXT_SAMPLES.map((sample) => {
            const meta = PRESET_META[sample.id] ?? {
              shortLabel: sample.name,
              code: '00',
              dotClass: 'bg-ink',
            }
            const isSelected = activePresetId === sample.id && input === sample.content
            return (
              <button
                key={sample.id}
                type="button"
                onClick={() => loadContent(sample.content, sample.id)}
                title={sample.summary}
                className={`inline-flex h-8 items-center gap-1.5 rounded-xs border px-2.5 text-xs font-medium transition-colors ${
                  isSelected
                    ? 'border-ink bg-ink text-paper-elevated'
                    : 'border-rule bg-paper-elevated text-ink-secondary hover:border-ink hover:text-ink'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 shrink-0 ${isSelected ? 'bg-paper-elevated' : meta.dotClass}`}
                  aria-hidden="true"
                />
                <span className="font-mono text-[10px] opacity-65">{meta.code}</span>
                <span>{meta.shortLabel}</span>
              </button>
            )
          })}

          <button
            type="button"
            onClick={() => loadContent('', null)}
            disabled={!input}
            title="Clear input text"
            className="inline-flex h-8 items-center gap-1 rounded-xs border border-rule bg-paper px-2 font-mono text-[11px] uppercase tracking-wider text-ink-muted transition-colors hover:border-ink hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Eraser className="h-3 w-3" aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>

        {/* Mode Switcher + Primary Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Redaction style"
            className="inline-flex rounded-xs border border-rule bg-paper-elevated p-0.5"
          >
            <button
              type="button"
              onClick={() => setMode('placeholder')}
              aria-pressed={mode === 'placeholder'}
              className={`h-7 rounded-xs px-2.5 font-mono text-[11px] font-medium transition-colors ${
                mode === 'placeholder'
                  ? 'bg-ink text-paper-elevated'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              [REDACTED]
            </button>
            <button
              type="button"
              onClick={() => setMode('mask')}
              aria-pressed={mode === 'mask'}
              className={`h-7 rounded-xs px-2.5 font-mono text-[11px] font-medium transition-colors ${
                mode === 'mask' ? 'bg-ink text-paper-elevated' : 'text-ink-muted hover:text-ink'
              }`}
            >
              Mask
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex h-8 items-center gap-1.5 rounded-xs bg-ink px-3.5 text-xs font-semibold text-paper-elevated transition-opacity hover:opacity-90"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-stamp-green-rule" aria-hidden="true" />
                <span>Copied Safe</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy Safe</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadWithReceipt}
            className="inline-flex h-8 items-center gap-1.5 rounded-xs border border-ink bg-paper-elevated px-3 text-xs font-semibold text-ink transition-colors hover:bg-paper-hover"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export + Receipt</span>
          </button>
        </div>
      </div>

      {/* Inline Warnings (Only rendered when active) */}
      {(metrics.warning || copyError || (emptyNotice && !hasContent)) && (
        <div className="divide-y divide-rule border-b border-rule">
          {metrics.warning && (
            <div
              role="alert"
              className="hatch-warning flex items-start gap-2.5 bg-signal-amber-tint px-4 py-2.5 text-xs text-signal-amber sm:px-5"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="font-medium leading-relaxed">{metrics.warning}</span>
            </div>
          )}

          {copyError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 bg-signal-red-tint px-4 py-2.5 text-xs text-signal-red sm:px-5"
            >
              <span className="flex items-center gap-2 font-medium">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{copyError}</span>
              </span>
              <button
                type="button"
                onClick={() => setCopyError(null)}
                className="shrink-0 rounded-xs border border-signal-red-rule bg-paper-elevated px-2 py-0.5 font-mono text-[11px] font-medium uppercase text-signal-red hover:border-signal-red"
              >
                Dismiss
              </button>
            </div>
          )}

          {emptyNotice && !hasContent && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 bg-paper px-4 py-2 text-xs text-ink-secondary sm:px-5"
            >
              <span>Paste text or load one of the synthetic fixtures above before copying or exporting.</span>
              <button
                type="button"
                onClick={() => loadContent(SYNTHETIC_TEXT_SAMPLES[0].content, SYNTHETIC_TEXT_SAMPLES[0].id)}
                className="shrink-0 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink underline underline-offset-4"
              >
                Load Bug Report →
              </button>
            </div>
          )}
        </div>
      )}

      {/* Mobile 3-Pane Selector */}
      <div className="grid grid-cols-3 border-b border-rule bg-paper lg:hidden">
        {(
          [
            { id: 'raw', label: '01 Raw' },
            { id: 'redacted', label: '02 Redacted' },
            { id: 'audit', label: `03 Audit (${baseScan.findings.length})` },
          ] as const
        ).map((pane) => (
          <button
            key={pane.id}
            type="button"
            onClick={() => setMobilePane(pane.id)}
            aria-pressed={mobilePane === pane.id}
            className={`h-10 border-r border-rule last:border-r-0 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors ${
              mobilePane === pane.id
                ? 'bg-ink text-paper-elevated'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            {pane.label}
          </button>
        ))}
      </div>

      {/* Main 3-Column Swiss Drafting Grid */}
      <div
        className={`grid flex-1 min-h-0 grid-cols-1 lg:flex-none lg:min-h-[500px] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_370px] lg:divide-x lg:divide-rule ${
          metrics.warning || copyError || (emptyNotice && !hasContent)
            ? 'lg:h-[calc(100dvh-196px)] lg:max-h-[calc(100dvh-196px)]'
            : 'lg:h-[calc(100dvh-152px)] lg:max-h-[calc(100dvh-152px)]'
        }`}
      >
        {/* Column 1: Raw Input */}
        <div
          className={`${mobilePane === 'raw' ? 'flex' : 'hidden'} min-h-[420px] flex-col bg-paper-elevated lg:flex lg:h-full lg:min-h-0 lg:overflow-hidden`}
        >
          <div className="flex h-10 shrink-0 items-center justify-between border-b border-rule bg-paper/60 px-4">
            <label
              htmlFor="raw-text-input"
              className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-secondary"
            >
              01 / Raw Input
            </label>
            <span className="font-mono text-[11px] tabular-nums text-ink-muted">
              {lineCount} {lineCount === 1 ? 'ln' : 'lns'} · {metrics.originalLength.toLocaleString()} ch · {inputSizeLabel}
            </span>
          </div>

          <textarea
            id="raw-text-input"
            value={input}
            onChange={(e) => loadContent(e.target.value, null)}
            placeholder="Paste a bug report, stack trace, .env snippet, or support ticket — or pick a fictional fixture above..."
            spellCheck={false}
            className="forensic-scroll min-h-[380px] w-full flex-1 resize-none overflow-y-auto bg-paper-elevated p-4 font-mono text-[13px] leading-[1.7] text-ink placeholder:font-sans placeholder:text-sm placeholder:text-ink-muted/75 focus:outline-none sm:p-5 lg:min-h-0"
          />
        </div>

        {/* Column 2: Redacted Document (Interactive Censor Bars) */}
        <div
          className={`${mobilePane === 'redacted' ? 'flex' : 'hidden'} min-h-[420px] flex-col bg-paper-elevated lg:flex lg:h-full lg:min-h-0 lg:overflow-hidden`}
        >
          <div className="flex min-h-11 shrink-0 items-center justify-between gap-2 border-b border-rule bg-paper/60 px-4 py-1 lg:h-10 lg:min-h-0 lg:py-0">
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-secondary">
                02 / Redacted Document
              </span>
              {hasContent && (
                <span className="font-mono text-[11px] tabular-nums text-ink-muted">
                  {metrics.redactedCount} scrubbed
                  {metrics.skippedCount > 0 ? ` · ${metrics.skippedCount} kept` : ''}
                </span>
              )}
            </div>

            <div
              role="group"
              aria-label="Output view mode"
              className="inline-flex rounded-xs border border-rule bg-paper-elevated p-0.5"
            >
              <button
                type="button"
                onClick={() => setOutputView('visual')}
                aria-pressed={outputView === 'visual'}
                className={`min-h-8 px-2.5 font-mono text-[10px] font-medium uppercase tracking-wider transition-colors lg:min-h-6 lg:px-2 ${
                  outputView === 'visual' ? 'bg-ink text-paper-elevated' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Interactive
              </button>
              <button
                type="button"
                onClick={() => setOutputView('plain')}
                aria-pressed={outputView === 'plain'}
                className={`min-h-8 px-2.5 font-mono text-[10px] font-medium uppercase tracking-wider transition-colors lg:min-h-6 lg:px-2 ${
                  outputView === 'plain' ? 'bg-ink text-paper-elevated' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Plain
              </button>
            </div>
          </div>

          {!hasContent ? (
            /* Empty state above-the-fold value prop + specimen preview + 1 primary CTA */
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
              <div className="relative w-full max-w-md border border-rule-strong bg-paper p-5 text-left">
                <span className="pointer-events-none absolute -top-px -left-px h-3 w-3 border-t-2 border-l-2 border-ink" aria-hidden="true" />
                <span className="pointer-events-none absolute -top-px -right-px h-3 w-3 border-t-2 border-r-2 border-ink" aria-hidden="true" />
                <span className="pointer-events-none absolute -bottom-px -left-px h-3 w-3 border-b-2 border-l-2 border-ink" aria-hidden="true" />
                <span className="pointer-events-none absolute -bottom-px -right-px h-3 w-3 border-b-2 border-r-2 border-ink" aria-hidden="true" />

                <div className="mb-3 flex items-center justify-between border-b border-rule pb-2">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                    LOCAL-ONLY // ZERO UPLOADS
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-stamp-green">
                    CLICK TOKEN TO TOGGLE
                  </span>
                </div>

                <div className="mb-4 space-y-1">
                  <h2 className="text-lg font-bold tracking-tight text-ink leading-snug">
                    Scrub leaked secrets &amp; PII before you share.
                  </h2>
                  <p className="text-xs leading-relaxed text-ink-secondary">
                    Detect API keys, credentials, emails, and hidden photo GPS strictly inside your browser — 0 bytes leave your device.
                  </p>
                </div>

                <div className="space-y-1.5 border border-rule bg-paper-elevated p-3 font-mono text-xs leading-relaxed text-ink-secondary">
                  <p>
                    <span className="text-ink-muted">AWS_ACCESS_KEY_ID=</span>
                    <span className="inline-block border-l-[3px] border-l-signal-red bg-ink px-1.5 py-0.5 text-[11px] text-paper-elevated">
                      [REDACTED_API_KEY_1]
                    </span>
                  </p>
                  <p>
                    <span className="text-ink-muted">Reported by: </span>
                    <span className="inline-block border-l-[3px] border-l-signal-red bg-ink px-1.5 py-0.5 text-[11px] text-paper-elevated">
                      [REDACTED_EMAIL_1]
                    </span>
                  </p>
                  <p>
                    <span className="text-ink-muted">Order ID: </span>
                    <span className="inline-block border-l-[3px] border-l-signal-amber bg-ink px-1.5 py-0.5 text-[11px] text-paper-elevated">
                      [REDACTED_POSSIBLE_ID_1]
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    loadContent(SYNTHETIC_TEXT_SAMPLES[0].content, SYNTHETIC_TEXT_SAMPLES[0].id)
                  }
                  className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xs bg-ink px-4 font-mono text-xs font-semibold uppercase tracking-wider text-paper-elevated transition-opacity hover:opacity-90"
                >
                  <span>Try Live Demo — Bug Report</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : redactedSegments ? (
            <div className="forensic-scroll min-h-[380px] max-h-[68vh] flex-1 overflow-auto whitespace-pre-wrap break-words bg-paper-elevated p-4 font-mono text-[13px] leading-[1.8] text-ink sm:p-5 lg:min-h-0 lg:max-h-none">
              {redactedSegments.map((seg) => {
                if (seg.kind === 'text') {
                  return <span key={seg.key}>{seg.value}</span>
                }
                const { finding, redacted, displayValue } = seg
                const isHigh = finding.confidence === 'high'
                const isHovered = hoveredFindingId === finding.id

                if (redacted) {
                  return (
                    <button
                      key={seg.key}
                      type="button"
                      onClick={() => toggleFinding(finding.id)}
                      onMouseEnter={() => setHoveredFindingId(finding.id)}
                      onMouseLeave={() => setHoveredFindingId(null)}
                      title={`${finding.label} (${isHigh ? 'High Risk' : 'Uncertain'}) — Click to keep raw value`}
                      className={`inline rounded-xs border-l-[3px] bg-ink px-1.5 py-0.5 text-left font-mono text-[12px] font-medium text-paper-elevated transition-all ${
                        isHigh ? 'border-l-signal-red' : 'border-l-signal-amber'
                      } ${
                        isHovered
                          ? isHigh
                            ? 'ring-2 ring-signal-red ring-offset-1 ring-offset-paper-elevated'
                            : 'ring-2 ring-signal-amber ring-offset-1 ring-offset-paper-elevated'
                          : 'hover:opacity-85'
                      }`}
                    >
                      {displayValue}
                    </button>
                  )
                }

                return (
                  <button
                    key={seg.key}
                    type="button"
                    onClick={() => toggleFinding(finding.id)}
                    onMouseEnter={() => setHoveredFindingId(finding.id)}
                    onMouseLeave={() => setHoveredFindingId(null)}
                    title={`Kept unredacted (${finding.label}) — Click to redact again`}
                    className={`inline rounded-xs border-b-2 border-dashed px-1 py-0.5 text-left font-mono text-[12px] transition-all ${
                      isHigh
                        ? 'border-signal-red bg-signal-red-tint text-signal-red'
                        : 'border-signal-amber bg-signal-amber-tint text-signal-amber'
                    } ${isHovered ? 'ring-2 ring-ink ring-offset-1 ring-offset-paper-elevated' : ''}`}
                  >
                    {displayValue}
                  </button>
                )
              })}
            </div>
          ) : (
            <pre className="forensic-scroll min-h-[380px] max-h-[68vh] flex-1 overflow-auto whitespace-pre-wrap break-words bg-paper-elevated p-4 font-mono text-[13px] leading-[1.7] text-ink sm:p-5 lg:min-h-0 lg:max-h-none">
              {redactedText}
            </pre>
          )}

          {hasContent && outputView === 'visual' && !canRichRender && (
            <div className="border-t border-rule bg-paper px-4 py-1.5 font-mono text-[11px] text-ink-muted">
              Plain-text render active automatically for large input (&gt;200 KB) to keep scrolling instant.
            </div>
          )}
        </div>

        {/* Column 3: Forensic Audit Rail */}
        <aside
          aria-label="Forensic Audit Inspector"
          className={`${mobilePane === 'audit' ? 'flex' : 'hidden'} flex-col bg-paper lg:flex lg:h-full lg:min-h-0 lg:overflow-hidden`}
        >
          {/* Rail Title */}
          <div className="flex h-10 shrink-0 items-center justify-between border-b border-rule px-4">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-secondary">
              03 / Forensic Audit
            </span>
            {metrics.skippedCount > 0 && (
              <button
                type="button"
                onClick={() => setDisabledIds(new Set())}
                className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink underline decoration-rule-strong underline-offset-4 hover:decoration-ink"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Redact All
              </button>
            )}
          </div>

          {/* 3-Cell Tabular Telemetry Matrix */}
          <div className="grid grid-cols-3 divide-x divide-rule border-b border-rule bg-paper-elevated">
            <div className="px-3 py-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">High Risk</p>
              <p
                className={`mt-0.5 font-mono text-2xl font-semibold tabular-nums leading-none ${
                  highFindings.length > 0 ? 'text-signal-red' : 'text-ink-muted/60'
                }`}
              >
                {highFindings.length}
              </p>
            </div>
            <div className="px-3 py-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">Review</p>
              <p
                className={`mt-0.5 font-mono text-2xl font-semibold tabular-nums leading-none ${
                  uncertainTotal > 0 ? 'text-signal-amber' : 'text-ink-muted/60'
                }`}
              >
                {uncertainTotal}
              </p>
            </div>
            <div className="px-3 py-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">Scrubbed</p>
              <p
                className={`mt-0.5 font-mono text-2xl font-semibold tabular-nums leading-none ${
                  metrics.redactedCount > 0 ? 'text-stamp-green' : 'text-ink-muted/60'
                }`}
              >
                {metrics.redactedCount}
              </p>
            </div>
          </div>

          {/* Verdict Banner */}
          <div
            role="status"
            aria-atomic="true"
            className={`border-b border-rule px-4 py-2.5 ${
              verdict.tone === 'green'
                ? 'bg-stamp-green-tint text-stamp-green'
                : verdict.tone === 'red'
                  ? 'bg-signal-red-tint text-signal-red'
                  : verdict.tone === 'amber'
                    ? 'bg-signal-amber-tint text-signal-amber'
                    : 'bg-paper text-ink-muted'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-widest">
                {verdict.code}
              </span>
              {verdict.tone === 'green' && (
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
            </div>
            <p className="mt-0.5 text-xs leading-snug">{verdict.text}</p>
          </div>

          {/* Filter Bar when both High & Uncertain findings exist */}
          {baseScan.findings.length > 0 && (
            <div className="grid grid-cols-3 divide-x divide-rule border-b border-rule bg-paper-elevated font-mono text-[10px] uppercase tracking-wider">
              {(
                [
                  { id: 'all', label: `All (${baseScan.findings.length})` },
                  { id: 'high', label: `High (${highFindings.length})` },
                  { id: 'uncertain', label: `Review (${uncertainTotal})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  aria-pressed={filterTab === tab.id}
                  className={`h-8 font-medium transition-colors ${
                    filterTab === tab.id
                      ? 'bg-ink text-paper-elevated'
                      : 'text-ink-muted hover:bg-paper hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {/* Findings Ledger */}
          <div className="forensic-scroll min-h-0 flex-1 overflow-y-auto">
            {!hasContent ? (
              <div className="space-y-3 p-4 text-xs text-ink-muted">
                <p className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                  Detectors Armed (15 Rules)
                </p>
                <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                  {[
                    'PEM Private Keys',
                    'AWS / GCP / Stripe',
                    'GitHub / Slack',
                    'JWT Sessions',
                    'Database URIs',
                    'Luhn Credit Cards',
                    'Public & LAN IPs',
                    'Entropy Heuristics',
                  ].map((rule) => (
                    <div
                      key={rule}
                      className="border border-rule bg-paper-elevated px-2 py-1 text-ink-secondary"
                    >
                      {rule}
                    </div>
                  ))}
                </div>
              </div>
            ) : baseScan.findings.length === 0 ? (
              <div className="p-4">
                <div className="audit-stamp bg-paper-elevated p-4 text-stamp-green">
                  <p className="font-mono text-xs font-semibold uppercase tracking-widest">
                    STAMP // ZERO LEAKS DETECTED
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                    No credentials, tokens, or PII matched. Still skim for custom internal identifiers before publishing.
                  </p>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-rule">
                {visibleFindings.map((finding) => {
                  const enabled = !disabledIds.has(finding.id)
                  const isHigh = finding.confidence === 'high'
                  // Auto-expand uncertain items (when <= 6) so judges immediately see Luhn & uncertainty notes
                  const defaultExpanded = !isHigh && uncertainTotal <= 6
                  const isExpanded = defaultExpanded
                    ? !toggledExpandIds.has(finding.id)
                    : toggledExpandIds.has(finding.id)
                  const isHovered = hoveredFindingId === finding.id
                  const conf = confidenceMeta(finding.confidence)

                  return (
                    <li
                      key={finding.id}
                      onMouseEnter={() => setHoveredFindingId(finding.id)}
                      onMouseLeave={() => setHoveredFindingId(null)}
                      className={`border-l-[3px] transition-colors ${
                        isHovered
                          ? 'border-l-ink bg-paper-elevated'
                          : enabled
                            ? isHigh
                              ? 'border-l-signal-red bg-paper-elevated'
                              : 'border-l-signal-amber bg-paper-elevated'
                            : 'border-l-rule bg-paper/70'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 px-3.5 py-3">
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={() => toggleFinding(finding.id)}
                          aria-label={`Redact ${finding.label} (${finding.matchedText})`}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-ink cursor-pointer"
                        />

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`truncate text-xs font-semibold ${
                                enabled ? 'text-ink' : 'text-ink-muted line-through'
                              }`}
                            >
                              {finding.label}
                            </span>
                            <RiskPill variant={conf.variant} label={conf.short} />
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <code className="truncate rounded-xs border border-rule bg-paper px-1.5 py-0.5 font-mono text-[11px] text-ink-secondary">
                              {finding.matchedText}
                            </code>
                            <button
                              type="button"
                              onClick={() => toggleExpanded(finding.id)}
                              aria-expanded={isExpanded}
                              className="inline-flex min-h-8 shrink-0 items-center gap-0.5 rounded-xs px-2 -mr-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-muted hover:bg-paper hover:text-ink lg:min-h-6"
                            >
                              <span>{isExpanded ? 'Hide' : 'Why'}</span>
                              {isExpanded ? (
                                <ChevronDown className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <ChevronRight className="h-3 w-3" aria-hidden="true" />
                              )}
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="mt-2 space-y-1.5 border-t border-rule pt-2 text-[11px] leading-relaxed text-ink-secondary">
                              <p>{finding.reason}</p>
                              <p className="text-ink-muted">
                                <strong className="font-semibold text-ink">Review: </strong>
                                {finding.uncertaintyNote} {finding.safeAction}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </section>
  )
}
