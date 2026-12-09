import { AlertCircle, ShieldCheck, Wifi, WifiOff, X } from 'lucide-react'
import { useEffect, useRef, useSyncExternalStore } from 'react'

function subscribeOnlineStatus(callback: () => void) {
  window.addEventListener('online', callback)
  window.addEventListener('offline', callback)
  return () => {
    window.removeEventListener('online', callback)
    window.removeEventListener('offline', callback)
  }
}

function getOnlineSnapshot(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine
}

interface TrustLimitationsFooterProps {
  onOpenDossier: () => void
}

export function TrustLimitationsFooter({ onOpenDossier }: TrustLimitationsFooterProps) {
  return (
    <footer className="border-t border-rule bg-paper">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-x border-rule px-4 py-2.5 sm:px-5">
        <p className="font-mono text-[11px] text-ink-muted">
          SCRUBSAFE · SAFESPACE HACKS · 100% CLIENT-SIDE · DEMO FIXTURES ARE 100% SYNTHETIC
        </p>
        <button
          type="button"
          onClick={onOpenDossier}
          className="inline-flex min-h-9 items-center py-1 font-mono text-[11px] font-medium uppercase tracking-wider text-ink underline decoration-rule-strong underline-offset-4 transition-colors hover:decoration-ink lg:min-h-0 lg:py-0"
        >
          Trust, Verification &amp; Honest Limitations →
        </button>
      </div>
    </footer>
  )
}

interface TrustDossierModalProps {
  open: boolean
  onClose: () => void
}

export function TrustDossierModal({ open, onClose }: TrustDossierModalProps) {
  const isOnline = useSyncExternalStore(subscribeOnlineStatus, getOnlineSnapshot, () => true)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!open) return
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    closeButtonRef.current?.focus()

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      previousFocus?.focus()
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trust-dossier-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto border border-ink bg-paper-elevated forensic-scroll">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-rule bg-paper px-5 py-4">
          <div className="space-y-1">
            <p className="font-mono text-[11px] uppercase tracking-widest text-ink-muted">
              AUDIT DOSSIER // ZERO-UPLOAD ARCHITECTURE
            </p>
            <h2 id="trust-dossier-title" className="text-lg font-bold tracking-tight text-ink">
              Trust, Verification &amp; Honest Limitations
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close Trust Dossier"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xs border border-rule bg-paper-elevated text-ink-secondary transition-colors hover:border-ink hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Live Verification Proof Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule bg-stamp-green-tint px-5 py-3">
          <div className="flex items-center gap-2.5 text-xs text-stamp-green">
            {isOnline ? (
              <Wifi className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span className="font-mono font-semibold uppercase tracking-wider">
              {isOnline
                ? 'RUNTIME: BROWSER ONLINE · 0 OUTBOUND REQUESTS REQUIRED'
                : 'RUNTIME: OFFLINE / AIR-GAPPED · RUNNING 100% LOCALLY'}
            </span>
          </div>
          <span className="font-mono text-[11px] text-stamp-green">
            Verify: DevTools → Network (0 B) or Airplane Mode
          </span>
        </div>

        {/* Two-Column Forensic Spec */}
        <div className="grid grid-cols-1 divide-y divide-rule md:grid-cols-2 md:divide-x md:divide-y-0">
          <section className="space-y-3.5 p-5">
            <div className="flex items-center gap-2 border-b border-rule pb-2.5">
              <ShieldCheck className="h-4 w-4 text-stamp-green shrink-0" aria-hidden="true" />
              <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                01 / How Privacy Is Guaranteed
              </h3>
            </div>
            <ul className="space-y-3 text-xs leading-relaxed text-ink-secondary">
              <li>
                <strong className="block font-semibold text-ink">Zero backend &amp; zero external assets</strong>
                All regex scanning, canvas re-encoding, and even the bundled IBM Plex fonts execute strictly inside your browser. Zero uploads, zero telemetry.
              </li>
              <li>
                <strong className="block font-semibold text-ink">Double-verified EXIF removal</strong>
                Exported photo bytes are re-parsed locally via <code className="font-mono text-ink">exifr</code> to confirm <code className="font-mono text-ink">0</code> remaining GPS, camera, or timestamp tags.
              </li>
              <li>
                <strong className="block font-semibold text-ink">Permanent pixel blackout</strong>
                Redaction boxes are burned as opaque <code className="font-mono text-ink">#000000</code> pixels — never reversible blur or mosaic filters.
              </li>
              <li>
                <strong className="block font-semibold text-ink">Zero-leak Safety Receipts</strong>
                Exported receipts record only masked previews and risk counts, never raw secret values.
              </li>
            </ul>
          </section>

          <section className="space-y-3.5 bg-paper/45 p-5">
            <div className="flex items-center gap-2 border-b border-rule pb-2.5">
              <AlertCircle className="h-4 w-4 text-signal-amber shrink-0" aria-hidden="true" />
              <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                02 / What ScrubSafe Cannot Guarantee
              </h3>
            </div>
            <ul className="space-y-3 text-xs leading-relaxed text-ink-secondary">
              <li>
                <strong className="block font-semibold text-ink">No automatic image OCR</strong>
                ScrubSafe does not read text printed inside screenshot pixels — drag blackout boxes manually over visible passwords, names, or faces.
              </li>
              <li>
                <strong className="block font-semibold text-ink">Proprietary secret formats</strong>
                Custom internal tokens without recognizable prefixes, keywords, or high entropy may not be flagged automatically.
              </li>
              <li>
                <strong className="block font-semibold text-ink">Already-exposed credentials</strong>
                Scrubbing a local copy cannot un-leak keys already pushed or pasted elsewhere — rotate compromised credentials immediately.
              </li>
              <li>
                <strong className="block font-semibold text-ink">Heuristic items need human review</strong>
                Ambiguous 16-digit IDs, RFC1918 LAN IPs, and phone-like patterns are flagged as uncertain for your final sign-off.
              </li>
            </ul>
          </section>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-rule bg-paper px-5 py-3">
          <span className="font-mono text-[11px] text-ink-muted">
            ALL SYNTHETIC PRESETS USE 100% FICTIONAL DATA
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xs bg-ink px-4 py-1.5 font-mono text-xs font-medium uppercase tracking-wider text-paper-elevated transition-opacity hover:opacity-90"
          >
            Close Dossier
          </button>
        </div>
      </div>
    </div>
  )
}
