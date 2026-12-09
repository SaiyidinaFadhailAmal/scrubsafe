export type FindingConfidence = 'high' | 'medium-uncertain' | 'low-uncertain'

export type FindingCategory =
  | 'api_key'
  | 'private_key'
  | 'token'
  | 'credentials'
  | 'pii'
  | 'payment'
  | 'network'
  | 'secret'

export type RedactionMode = 'placeholder' | 'mask'

export const MAX_SAFE_SCAN_CHARS = 200_000
const MAX_FINDINGS_CAP = 1_000

export interface TextFinding {
  id: string
  ruleId: string
  category: FindingCategory
  label: string
  /** Masked preview safe to render in the UI without exposing the full secret. */
  matchedText: string
  start: number
  end: number
  confidence: FindingConfidence
  reason: string
  uncertaintyNote: string
  safeAction: string
  placeholderTag: string
}

export interface TextScrubMetrics {
  originalLength: number
  redactedLength: number
  scannedLength: number
  totalFindings: number
  redactedCount: number
  skippedCount: number
  byConfidence: {
    high: number
    mediumUncertain: number
    lowUncertain: number
  }
  remainingUnredactedHigh: number
  wasTruncated: boolean
  warning: string | null
}

export interface TextScanResult {
  input: string
  findings: TextFinding[]
  redactedText: string
  metrics: TextScrubMetrics
}

interface RawMatch {
  ruleId: string
  category: FindingCategory
  label: string
  confidence: FindingConfidence
  priority: number
  start: number
  end: number
  rawValue: string
  reason: string
  uncertaintyNote: string
  safeAction: string
  placeholderTag: string
}

interface RegexRule {
  id: string
  category: FindingCategory
  label: string
  confidence: FindingConfidence
  priority: number
  pattern: RegExp
  placeholderTag: string
  reason: string
  uncertaintyNote: string
  safeAction: string
  group?: number
  validate?: (value: string, fullMatch: string) => boolean
}

const PLACEHOLDER_RE =
  /^(?:\[REDACTED|your[_-]|example|changeme|replace[_-]?me|placeholder|dummy|sample|null|undefined|true|false|\*+|x{6,}|<[^>]+>|\$\{[^}]+\})/i

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const CARD_IIN_RE =
  /^(?:4\d{12}(?:\d{3})?(?:\d{3})?|(?:5[1-5]\d{2}|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[01]\d|2720)\d{12}|3[47]\d{13}|6(?:011|5\d{2})\d{12})$/

function isPlaceholder(value: string): boolean {
  const trimmed = value.trim()
  return trimmed.length === 0 || PLACEHOLDER_RE.test(trimmed)
}

export function isValidLuhn(raw: string): boolean {
  const digits = raw.replace(/\D/g, '')
  if (digits.length < 13 || digits.length > 19) return false
  let sum = 0
  let doubleNext = false
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = digits.charCodeAt(i) - 48
    if (doubleNext) {
      digit *= 2
      if (digit > 9) digit -= 9
    }
    sum += digit
    doubleNext = !doubleNext
  }
  return sum % 10 === 0
}

export function shannonEntropy(input: string): number {
  if (input.length === 0) return 0
  const freq = new Map<string, number>()
  for (const ch of input) {
    freq.set(ch, (freq.get(ch) ?? 0) + 1)
  }
  let entropy = 0
  for (const count of freq.values()) {
    const p = count / input.length
    entropy -= p * Math.log2(p)
  }
  return entropy
}

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.')
  if (parts.length !== 4) return null
  const octets: number[] = []
  for (const part of parts) {
    if (part.length === 0 || (part.length > 1 && part.startsWith('0'))) return null
    const n = Number(part)
    if (!Number.isInteger(n) || n < 0 || n > 255) return null
    octets.push(n)
  }
  return octets as [number, number, number, number]
}

export function isPrivateRfc1918Ipv4(ip: string): boolean {
  const octets = parseIpv4Octets(ip)
  if (!octets) return false
  const [a, b] = octets
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
}

function isNonRoutableSpecialIpv4(ip: string): boolean {
  const octets = parseIpv4Octets(ip)
  if (!octets) return true
  const [a, b] = octets
  return a === 0 || a === 127 || (a === 169 && b === 254)
}

function isValidPhone(raw: string): boolean {
  const trimmed = raw.trim()
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length < 10 || digits.length > 15) return false
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false
  if (/^(\d)\1+$/.test(digits)) return false
  return true
}

/** Produces a readable masked preview (e.g. j***@example.com, **** **** **** 4242). */
export function maskSensitiveValue(value: string, category: FindingCategory, ruleId: string): string {
  if (ruleId === 'private-key') {
    const firstLine = value.split(/\r?\n/)[0] ?? '-----BEGIN PRIVATE KEY-----'
    return `${firstLine} [MASKED]`
  }

  if (ruleId === 'email') {
    const at = value.indexOf('@')
    if (at > 0) {
      return `${value[0]}***${value.slice(at)}`
    }
  }

  if (ruleId === 'db-credentials') {
    return value.replace(
      /^([a-z0-9+.-]+:\/\/)([^:\s/@]+):([^@\s/]+)@/i,
      (_m, scheme: string, user: string) => `${scheme}${user[0] ?? '*'}***:****@`,
    )
  }

  if (category === 'payment' || ruleId === 'ambiguous-16-digit') {
    const digits = value.replace(/\D/g, '')
    const last4 = digits.slice(-4)
    return value.includes('-')
      ? `****-****-****-${last4}`
      : `**** **** **** ${last4}`
  }

  if (category === 'network') {
    const parts = value.split('.')
    if (parts.length === 4) return `${parts[0]}.${parts[1]}.***.***`
  }

  if (ruleId === 'phone-like') {
    const digits = value.replace(/\D/g, '')
    return `***-***-${digits.slice(-4)}`
  }

  const singleLine = value.replace(/\s+/g, ' ').trim()
  if (singleLine.length <= 6) return `${singleLine[0] ?? '*'}***`
  if (singleLine.length <= 12) return `${singleLine.slice(0, 2)}***${singleLine.slice(-2)}`
  return `${singleLine.slice(0, 4)}***${singleLine.slice(-4)}`
}

const RULES: readonly RegexRule[] = [
  {
    id: 'private-key',
    category: 'private_key',
    label: 'Private Key Block',
    confidence: 'high',
    priority: 100,
    pattern:
      /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----[\s\S]*?-----END (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/g,
    placeholderTag: 'PRIVATE_KEY',
    reason: 'Contains PEM-encoded private key material that grants direct cryptographic access.',
    uncertaintyNote: 'Low false-positive rate; only uncheck if this is an intentional documentation dummy.',
    safeAction: 'Remove the key block before sharing and rotate the keypair if it was ever live.',
  },
  {
    id: 'aws-access-key',
    category: 'api_key',
    label: 'AWS Access Key',
    confidence: 'high',
    priority: 96,
    pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
    placeholderTag: 'API_KEY',
    reason: 'Matches the AWS IAM access key ID prefix (AKIA/ASIA) and 20-character format.',
    uncertaintyNote: 'Could be an official AWS doc placeholder like AKIAIOSFODNN7EXAMPLE.',
    safeAction: 'Redact before sharing and deactivate/rotate in AWS IAM if tied to a real account.',
  },
  {
    id: 'github-token',
    category: 'api_key',
    label: 'GitHub Token',
    confidence: 'high',
    priority: 96,
    pattern:
      /\b(?:ghp_[A-Za-z0-9]{20,255}|github_pat_[A-Za-z0-9_]{22,255}|(?:gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,255})\b/g,
    placeholderTag: 'API_KEY',
    reason: 'Matches GitHub personal access or OAuth token prefix capable of repository access.',
    uncertaintyNote: 'Rarely false-positive; double-check if it is a synthetic test string.',
    safeAction: 'Redact immediately and revoke the token in GitHub Settings if live.',
  },
  {
    id: 'stripe-key',
    category: 'api_key',
    label: 'Stripe API Key',
    confidence: 'high',
    priority: 96,
    pattern: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g,
    placeholderTag: 'API_KEY',
    reason: 'Matches Stripe secret/restricted key format used for billing and payment operations.',
    uncertaintyNote: 'Keys prefixed sk_test_ are sandbox keys, but still should not be shared publicly.',
    safeAction: 'Redact and roll the key in your Stripe Dashboard if it belongs to an active workspace.',
  },
  {
    id: 'google-api-key',
    category: 'api_key',
    label: 'Google API Key',
    confidence: 'high',
    priority: 96,
    pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g,
    placeholderTag: 'API_KEY',
    reason: 'Matches the 39-character Google Cloud / Firebase API key format.',
    uncertaintyNote: 'Some browser Firebase keys are public-by-design when domain-restricted, but still merit review.',
    safeAction: 'Redact and restrict or rotate the key in Google Cloud Console.',
  },
  {
    id: 'slack-token',
    category: 'token',
    label: 'Slack Token',
    confidence: 'high',
    priority: 95,
    pattern: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g,
    placeholderTag: 'TOKEN',
    reason: 'Matches Slack bot or user token format granting workspace API access.',
    uncertaintyNote: 'Very low false-positive rate due to strict xox* prefix.',
    safeAction: 'Redact and revoke the token in your Slack App configuration if live.',
  },
  {
    id: 'jwt',
    category: 'token',
    label: 'JWT Token',
    confidence: 'high',
    priority: 93,
    pattern: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
    placeholderTag: 'JWT',
    reason: 'Signed JSON Web Token can expose decoded user claims and authorize active sessions.',
    uncertaintyNote: 'May already be expired, though payload claims remain readable without the signing key.',
    safeAction: 'Redact the full token before sharing logs or HAR captures.',
  },
  {
    id: 'db-credentials',
    category: 'credentials',
    label: 'Database Connection String',
    confidence: 'high',
    priority: 92,
    pattern:
      /\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|rediss|amqp|amqps|mssql):\/\/[^:\s/@]+:[^@\s/]+@[^\s'"`<>]+/gi,
    placeholderTag: 'DB_URI',
    reason: 'Connection string embeds database username, password, and host coordinates.',
    uncertaintyNote: 'May point to a local Docker database; still unsafe to leave credentials in shared logs.',
    safeAction: 'Redact the URI and rotate database credentials if the host is reachable.',
  },
  {
    id: 'credit-card',
    category: 'payment',
    label: 'Credit Card Number',
    confidence: 'high',
    priority: 88,
    pattern: /(?<![0-9A-Za-z])(?:\d[ -]?){13,18}\d(?![0-9A-Za-z])/g,
    placeholderTag: 'CREDIT_CARD',
    reason: 'Matches a major payment card network prefix and passes the Luhn checksum.',
    uncertaintyNote: 'Could be a known sandbox card (such as 4242 4242 4242 4242) used in QA.',
    safeAction: 'Redact completely before storing or pasting into support threads.',
    validate: (value) => {
      const digits = value.replace(/\D/g, '')
      return CARD_IIN_RE.test(digits) && isValidLuhn(digits)
    },
  },
  {
    id: 'email',
    category: 'pii',
    label: 'Email Address',
    confidence: 'high',
    priority: 75,
    pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    placeholderTag: 'EMAIL',
    reason: 'Personally identifiable contact address that can link logs to a real person.',
    uncertaintyNote: 'Might be a public support alias (e.g. support@example.com) that you intend to keep.',
    safeAction: 'Redact or mask to j***@domain before posting publicly.',
  },
  {
    id: 'public-ipv4',
    category: 'network',
    label: 'Public IPv4 Address',
    confidence: 'high',
    priority: 70,
    pattern: /(?<![.\dA-Za-z])(?:\d{1,3}\.){3}\d{1,3}(?![.\dA-Za-z])/g,
    placeholderTag: 'PUBLIC_IP',
    reason: 'Publicly routable IPv4 address can expose server endpoints or approximate user location.',
    uncertaintyNote: 'Could be a public DNS resolver (e.g. 1.1.1.1) or documentation example range.',
    safeAction: 'Redact public client and server IPs before sharing logs externally.',
    validate: (value) =>
      parseIpv4Octets(value) !== null &&
      !isPrivateRfc1918Ipv4(value) &&
      !isNonRoutableSpecialIpv4(value),
  },
  {
    id: 'ambiguous-16-digit',
    category: 'payment',
    label: 'Ambiguous 16-digit ID',
    confidence: 'medium-uncertain',
    priority: 65,
    pattern: /(?<![0-9A-Za-z])(?:\d{16}|\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{4})(?![0-9A-Za-z])/g,
    placeholderTag: 'POSSIBLE_ID',
    reason: 'Ambiguous 16-digit ID — could be order/tracking number, verify manually.',
    uncertaintyNote:
      'Failed the Luhn checksum, so it is not a standard payment card, but could still be a sensitive order, account, or tracking ID.',
    safeAction: 'Verify manually; uncheck if it is a safe public reference code.',
    validate: (value) => {
      const digits = value.replace(/\D/g, '')
      return digits.length === 16 && !isValidLuhn(digits)
    },
  },
  {
    id: 'keyword-high-entropy',
    category: 'secret',
    label: 'High-Entropy Secret Near Keyword',
    confidence: 'medium-uncertain',
    priority: 60,
    pattern:
      /(?:^|[\s{,;])["']?[A-Za-z0-9_.-]*(?:secret|token|api[_-]?key|password|passwd)["']?\s*(?:=|:|\s+)\s*["']?([^\s'",;}\]]{8,128})["']?/gim,
    group: 1,
    placeholderTag: 'SECRET',
    reason: 'High-entropy value appears immediately next to a secret, token, apikey, or password keyword.',
    uncertaintyNote:
      'Heuristic match — could be a non-sensitive correlation code, sample fixture, or short lookup token.',
    safeAction: 'Review the surrounding key name and keep redacted unless confirmed non-sensitive.',
    validate: (value) => {
      if (isPlaceholder(value) || UUID_RE.test(value)) return false
      const classes =
        Number(/[A-Z]/.test(value)) +
        Number(/[a-z]/.test(value)) +
        Number(/\d/.test(value)) +
        Number(/[^A-Za-z0-9]/.test(value))
      return classes >= 2 && shannonEntropy(value) >= 3.0
    },
  },
  {
    id: 'private-ipv4',
    category: 'network',
    label: 'Private RFC1918 IPv4',
    confidence: 'low-uncertain',
    priority: 55,
    pattern: /(?<![.\dA-Za-z])(?:\d{1,3}\.){3}\d{1,3}(?![.\dA-Za-z])/g,
    placeholderTag: 'PRIVATE_IP',
    reason: 'Internal RFC1918 LAN address (10.x, 172.16–31.x, or 192.168.x) may reveal internal topology.',
    uncertaintyNote:
      'Private LAN IPs are not directly reachable from the public internet and are often safe in local bug reports.',
    safeAction: 'Optional to redact — keep redacted for corporate networks, or uncheck for local dev logs.',
    validate: (value) => isPrivateRfc1918Ipv4(value),
  },
  {
    id: 'phone-like',
    category: 'pii',
    label: 'Phone-like Pattern',
    confidence: 'low-uncertain',
    priority: 50,
    pattern:
      /(?<![0-9A-Za-z])(?:\+\d{1,3}[\s.-]?(?:\(\d{2,4}\)|\d{2,4})[\s.-]?\d{3,4}[\s.-]?\d{3,4}|\(\d{3}\)\s*\d{3}[\s.-]\d{4}|\d{3}[\s.-]\d{3}[\s.-]\d{4})(?![0-9A-Za-z])/g,
    placeholderTag: 'PHONE',
    reason: 'Matches a formatted telephone number that may identify an individual.',
    uncertaintyNote: 'Numeric patterns with dashes can occasionally match SKU codes, fax lines, or test numbers.',
    safeAction: 'Confirm whether this belongs to a person before sharing.',
    validate: isValidPhone,
  },
]

function safeUtf16SliceEnd(input: string, limit: number): number {
  if (input.length <= limit) return input.length
  const code = input.charCodeAt(limit - 1)
  // Avoid splitting a UTF-16 surrogate pair (e.g. emoji) across the truncation boundary
  return code >= 0xd800 && code <= 0xdbff ? limit - 1 : limit
}

function collectMatches(scannedText: string): RawMatch[] {
  const matches: RawMatch[] = []

  for (const rule of RULES) {
    rule.pattern.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = rule.pattern.exec(scannedText)) !== null) {
      const fullMatch = match[0]
      let rawValue = fullMatch
      let start = match.index

      if (rule.group !== undefined) {
        const captured = match[rule.group]
        if (!captured) continue
        // Locate capture near the end of fullMatch so duplicate substrings in key names don't mislead indexOf
        const offset = fullMatch.lastIndexOf(captured)
        if (offset < 0) continue
        rawValue = captured
        start = match.index + offset
      }

      const end = start + rawValue.length
      if (rule.validate && !rule.validate(rawValue, fullMatch)) continue

      matches.push({
        ruleId: rule.id,
        category: rule.category,
        label: rule.label,
        confidence: rule.confidence,
        priority: rule.priority,
        start,
        end,
        rawValue,
        reason: rule.reason,
        uncertaintyNote: rule.uncertaintyNote,
        safeAction: rule.safeAction,
        placeholderTag: rule.placeholderTag,
      })

      if (matches.length >= MAX_FINDINGS_CAP * 2) break
    }
  }

  return matches
}

function resolveOverlaps(raw: RawMatch[]): RawMatch[] {
  const sorted = [...raw].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority
    const lenDiff = b.end - b.start - (a.end - a.start)
    if (lenDiff !== 0) return lenDiff
    return a.start - b.start
  })

  const accepted: RawMatch[] = []
  for (const candidate of sorted) {
    const overlaps = accepted.some(
      (existing) => candidate.start < existing.end && candidate.end > existing.start,
    )
    if (!overlaps) accepted.push(candidate)
    if (accepted.length >= MAX_FINDINGS_CAP) break
  }

  return accepted.sort((a, b) => a.start - b.start)
}

export function applyRedactions(
  input: string,
  findings: readonly TextFinding[],
  options: {
    mode?: RedactionMode
    disabledIds?: ReadonlySet<string>
  } = {},
): string {
  const mode = options.mode ?? 'placeholder'
  const disabledIds = options.disabledIds
  const active = findings
    .filter((f) => !disabledIds?.has(f.id))
    .sort((a, b) => a.start - b.start)

  if (active.length === 0) return input

  // Deterministic per-tag numbering: identical repeated secrets receive the same placeholder index
  const tagCounters = new Map<string, number>()
  const valueToPlaceholder = new Map<string, string>()

  let cursor = 0
  const chunks: string[] = []

  for (const finding of active) {
    if (finding.start < cursor || finding.end > input.length) continue
    const rawValue = input.slice(finding.start, finding.end)
    chunks.push(input.slice(cursor, finding.start))

    if (mode === 'mask') {
      chunks.push(maskSensitiveValue(rawValue, finding.category, finding.ruleId))
    } else {
      const lookupKey = `${finding.placeholderTag}:${rawValue}`
      let placeholder = valueToPlaceholder.get(lookupKey)
      if (!placeholder) {
        const nextNum = (tagCounters.get(finding.placeholderTag) ?? 0) + 1
        tagCounters.set(finding.placeholderTag, nextNum)
        placeholder = `[REDACTED_${finding.placeholderTag}_${nextNum}]`
        valueToPlaceholder.set(lookupKey, placeholder)
      }
      chunks.push(placeholder)
    }

    cursor = finding.end
  }

  chunks.push(input.slice(cursor))
  return chunks.join('')
}

export function buildMetrics(
  input: string,
  redactedText: string,
  findings: readonly TextFinding[],
  options: {
    disabledIds?: ReadonlySet<string>
    scannedLength?: number
    warning?: string | null
  } = {},
): TextScrubMetrics {
  const disabledIds = options.disabledIds
  let high = 0
  let mediumUncertain = 0
  let lowUncertain = 0
  let redactedCount = 0
  let skippedCount = 0
  let remainingUnredactedHigh = 0

  for (const f of findings) {
    const isSkipped = disabledIds?.has(f.id) ?? false
    if (f.confidence === 'high') {
      high += 1
      if (isSkipped) remainingUnredactedHigh += 1
    } else if (f.confidence === 'medium-uncertain') {
      mediumUncertain += 1
    } else {
      lowUncertain += 1
    }

    if (isSkipped) skippedCount += 1
    else redactedCount += 1
  }

  const scannedLength = options.scannedLength ?? input.length
  return {
    originalLength: input.length,
    redactedLength: redactedText.length,
    scannedLength,
    totalFindings: findings.length,
    redactedCount,
    skippedCount,
    byConfidence: { high, mediumUncertain, lowUncertain },
    remainingUnredactedHigh,
    wasTruncated: scannedLength < input.length,
    warning: options.warning ?? null,
  }
}

export function scanText(
  input: string,
  options: {
    mode?: RedactionMode
    disabledIds?: ReadonlySet<string>
  } = {},
): TextScanResult {
  if (!input || input.trim().length === 0) {
    return {
      input,
      findings: [],
      redactedText: input,
      metrics: buildMetrics(input, input, [], { scannedLength: input.length }),
    }
  }

  const scannedLength = safeUtf16SliceEnd(input, MAX_SAFE_SCAN_CHARS)
  const wasTruncated = scannedLength < input.length
  const scannedSlice = wasTruncated ? input.slice(0, scannedLength) : input

  const resolved = resolveOverlaps(collectMatches(scannedSlice))
  const findings: TextFinding[] = resolved.map((m, index) => ({
    id: `${m.ruleId}-${m.start}-${index}`,
    ruleId: m.ruleId,
    category: m.category,
    label: m.label,
    matchedText: maskSensitiveValue(m.rawValue, m.category, m.ruleId),
    start: m.start,
    end: m.end,
    confidence: m.confidence,
    reason: m.reason,
    uncertaintyNote: m.uncertaintyNote,
    safeAction: m.safeAction,
    placeholderTag: m.placeholderTag,
  }))

  let warning: string | null = null
  if (wasTruncated) {
    warning = `Input exceeds the 200 KB safe browser limit. Only the first ${scannedLength.toLocaleString()} of ${input.length.toLocaleString()} characters were scanned — the remaining unscanned tail is still present in the output. Split large files before sharing.`
  } else if (findings.length >= MAX_FINDINGS_CAP) {
    warning = `Reached the ${MAX_FINDINGS_CAP}-finding safety cap. Split very repetitive logs for exhaustive scanning.`
  }

  const redactedText = applyRedactions(input, findings, options)
  const metrics = buildMetrics(input, redactedText, findings, {
    disabledIds: options.disabledIds,
    scannedLength,
    warning,
  })

  return { input, findings, redactedText, metrics }
}

/**
 * Generates a shareable plain-text Safety Receipt summarizing neutralized leaks.
 * Security invariant: uses only masked previews and category labels — NEVER raw secret values.
 */
export function buildSafetyReceipt(
  metrics: TextScrubMetrics,
  findings: readonly TextFinding[],
  options: {
    mode?: RedactionMode
    disabledIds?: ReadonlySet<string>
    timestamp?: string
  } = {},
): string {
  const mode = options.mode ?? 'placeholder'
  const disabledIds = options.disabledIds
  const timestamp = options.timestamp ?? new Date().toISOString()

  const highRedacted = findings.filter(
    (f) => f.confidence === 'high' && !disabledIds?.has(f.id),
  ).length
  const uncertainFlagged =
    metrics.byConfidence.mediumUncertain + metrics.byConfidence.lowUncertain

  const lines = [
    '========================================',
    'SCRUBSAFE SAFETY RECEIPT (LOCAL-ONLY)',
    '========================================',
    `Generated (UTC)         : ${timestamp}`,
    'Processing Guarantee    : 100% client-side in browser · 0 bytes uploaded',
    `Redaction Style         : ${mode === 'mask' ? 'Partial Mask' : '[REDACTED_TYPE] Placeholders'}`,
    `Original vs Safe Length : ${metrics.originalLength.toLocaleString()} -> ${metrics.redactedLength.toLocaleString()} chars`,
    `High-Risk Neutralized   : ${highRedacted} of ${metrics.byConfidence.high}`,
    `Uncertain Flagged       : ${uncertainFlagged} (${metrics.skippedCount} dismissed by human review)`,
  ]

  if (metrics.remainingUnredactedHigh > 0) {
    lines.push(
      `WARNING                 : ${metrics.remainingUnredactedHigh} high-risk finding(s) intentionally kept unredacted by user`,
    )
  }
  if (metrics.wasTruncated) {
    lines.push(
      `PARTIAL SCAN WARNING    : Only the first ${metrics.scannedLength.toLocaleString()} of ${metrics.originalLength.toLocaleString()} chars were scanned; the unscanned tail may still contain secrets`,
    )
  }
  if (metrics.warning) {
    lines.push(`Scan Notice             : ${metrics.warning}`)
  }

  lines.push('', 'Itemized Findings (masked previews only — raw values excluded):')
  if (findings.length === 0) {
    lines.push('  - None detected (0 risks found)')
  } else {
    for (const f of findings) {
      const status = disabledIds?.has(f.id) ? 'Kept by user' : 'Redacted'
      lines.push(`  - [${f.confidence}] ${f.label} (${f.matchedText}) -> ${status}`)
    }
  }

  return lines.join('\n')
}

export function buildSafeExportBundle(redactedText: string, receipt: string): string {
  return `${redactedText}\n\n${receipt}\n`
}
