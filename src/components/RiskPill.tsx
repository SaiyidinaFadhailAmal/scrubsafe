export type RiskPillVariant = 'high' | 'medium' | 'safe'

interface RiskPillProps {
  variant: RiskPillVariant
  label: string
  className?: string
}

const STYLES: Record<RiskPillVariant, { container: string; dot: string }> = {
  high: {
    container: 'bg-signal-red-tint text-signal-red border-signal-red-rule',
    dot: 'bg-signal-red',
  },
  medium: {
    container: 'bg-signal-amber-tint text-signal-amber border-signal-amber-rule',
    dot: 'bg-signal-amber',
  },
  safe: {
    container: 'bg-stamp-green-tint text-stamp-green border-stamp-green-rule',
    dot: 'bg-stamp-green',
  },
}

export function RiskPill({ variant, label, className = '' }: RiskPillProps) {
  const style = STYLES[variant]
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded-xs border px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-wider leading-tight ${style.container} ${className}`}
    >
      <span className={`h-1.5 w-1.5 shrink-0 ${style.dot}`} aria-hidden="true" />
      <span className="truncate">{label}</span>
    </span>
  )
}
