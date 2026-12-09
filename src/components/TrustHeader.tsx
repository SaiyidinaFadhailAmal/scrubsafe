import { FileText, Image as ImageIcon, ShieldCheck } from 'lucide-react'
import { useRef, useSyncExternalStore, type KeyboardEvent } from 'react'

export type ActiveTab = 'text' | 'image'

interface TrustHeaderProps {
  activeTab: ActiveTab
  onSelectTab: (tab: ActiveTab) => void
  onOpenDossier: () => void
}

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

export function TrustHeader({ activeTab, onSelectTab, onOpenDossier }: TrustHeaderProps) {
  const isOnline = useSyncExternalStore(subscribeOnlineStatus, getOnlineSnapshot, () => true)
  const textTabRef = useRef<HTMLButtonElement | null>(null)
  const imageTabRef = useRef<HTMLButtonElement | null>(null)

  function handleTabKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    let next: ActiveTab | null = null
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      next = activeTab === 'text' ? 'image' : 'text'
    } else if (e.key === 'Home') {
      next = 'text'
    } else if (e.key === 'End') {
      next = 'image'
    }
    if (!next) return
    e.preventDefault()
    onSelectTab(next)
    ;(next === 'text' ? textTabRef : imageTabRef).current?.focus()
  }

  return (
    <header className="sticky top-0 z-30 border-b border-rule bg-paper-elevated">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-x-4 border-x border-rule px-4 sm:px-5">
        {/* Brand Wordmark */}
        <div className="flex h-13 items-center gap-3">
          <div
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xs bg-ink"
            aria-hidden="true"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
              <rect x="3" y="4" width="10" height="2.2" fill="#FCFBF7" />
              <rect x="3" y="9.2" width="18" height="4.2" fill="#C43018" />
              <rect x="3" y="16" width="14" height="2" fill="#FCFBF7" opacity="0.55" />
              <rect x="19" y="16" width="2" height="2" fill="#0A6847" />
            </svg>
          </div>
          <div className="flex items-baseline gap-2.5">
            <h1 className="text-sm font-bold tracking-[0.06em] uppercase text-ink">ScrubSafe</h1>
            <span className="hidden border-l border-rule pl-2.5 font-mono text-[11px] uppercase tracking-wider text-ink-muted lg:inline">
              Zero-Upload Secret &amp; EXIF Scrubber
            </span>
          </div>
        </div>

        {/* Architectural Tab Switcher */}
        <nav
          aria-label="ScrubSafe workflows"
          className="order-3 flex w-full border-t border-rule sm:order-2 sm:w-auto sm:border-t-0"
        >
          <div role="tablist" aria-label="ScrubSafe tools" className="flex w-full sm:w-auto">
            <button
              ref={textTabRef}
              type="button"
              role="tab"
              id="tab-text"
              aria-selected={activeTab === 'text'}
              aria-controls="panel-text"
              tabIndex={activeTab === 'text' ? 0 : -1}
              onClick={() => onSelectTab('text')}
              onKeyDown={handleTabKeyDown}
              className={`relative flex flex-1 sm:flex-initial h-11 sm:h-13 items-center justify-center gap-2 px-4 text-xs font-semibold tracking-wide transition-colors ${
                activeTab === 'text'
                  ? 'text-ink bg-paper/70 sm:bg-transparent'
                  : 'text-ink-muted hover:text-ink hover:bg-paper/50'
              }`}
            >
              <span className="font-mono text-[10px] text-ink-muted">01</span>
              <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Text &amp; Logs</span>
              {activeTab === 'text' && (
                <span
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-ink"
                  aria-hidden="true"
                />
              )}
            </button>

            <button
              ref={imageTabRef}
              type="button"
              role="tab"
              id="tab-image"
              aria-selected={activeTab === 'image'}
              aria-controls="panel-image"
              tabIndex={activeTab === 'image' ? 0 : -1}
              onClick={() => onSelectTab('image')}
              onKeyDown={handleTabKeyDown}
              className={`relative flex flex-1 sm:flex-initial h-11 sm:h-13 items-center justify-center gap-2 border-l border-rule sm:border-l-0 px-4 text-xs font-semibold tracking-wide transition-colors ${
                activeTab === 'image'
                  ? 'text-ink bg-paper/70 sm:bg-transparent'
                  : 'text-ink-muted hover:text-ink hover:bg-paper/50'
              }`}
            >
              <span className="font-mono text-[10px] text-ink-muted">02</span>
              <ImageIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Photo &amp; EXIF</span>
              {activeTab === 'image' && (
                <span
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-ink"
                  aria-hidden="true"
                />
              )}
            </button>
          </div>
        </nav>

        {/* Live Hardware-Style Zero-Network Telemetry & Dossier Trigger */}
        <div className="order-2 flex h-13 items-center gap-2 sm:order-3" role="status" aria-live="polite">
          <button
            type="button"
            onClick={onOpenDossier}
            title="Inspect privacy guarantee, offline proof, and honest limitations"
            className="inline-flex h-8 items-center gap-2 rounded-xs border border-stamp-green-rule bg-stamp-green-tint px-2.5 font-mono text-[11px] font-medium uppercase tracking-wider text-stamp-green transition-colors hover:border-stamp-green"
          >
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full rounded-full bg-stamp-green opacity-35" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-stamp-green" />
            </span>
            <span>{isOnline ? 'LOCAL · 0B SENT' : 'OFFLINE · AIR-GAPPED'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenDossier}
            className="hidden h-8 items-center gap-1.5 rounded-xs border border-rule bg-paper-elevated px-2.5 font-mono text-[11px] font-medium uppercase tracking-wider text-ink-secondary transition-colors hover:border-ink hover:text-ink lg:inline-flex"
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Trust Dossier</span>
          </button>
        </div>
      </div>
    </header>
  )
}
