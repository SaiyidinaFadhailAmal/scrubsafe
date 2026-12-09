import { describe, expect, it } from 'vitest'
import { SYNTHETIC_TEXT_SAMPLES } from '../syntheticSamples'
import {
  applyRedactions,
  buildMetrics,
  buildSafeExportBundle,
  buildSafetyReceipt,
  isPrivateRfc1918Ipv4,
  isValidLuhn,
  MAX_SAFE_SCAN_CHARS,
  scanText,
} from '../textScrubber'

describe('textScrubber — high-confidence detectors', () => {
  it('detects AWS Access Key IDs (AKIA...) with high confidence', () => {
    const raw = 'AWS_ACCESS_KEY_ID=AKIAFAKE00DEMO123456'
    const res = scanText(raw)
    expect(res.findings).toHaveLength(1)
    expect(res.findings[0].ruleId).toBe('aws-access-key')
    expect(res.findings[0].confidence).toBe('high')
    expect(res.redactedText).toBe('AWS_ACCESS_KEY_ID=[REDACTED_API_KEY_1]')
  })

  it('detects GitHub ghp_ and github_pat_ tokens', () => {
    const ghp = ['ghp', 'FakeDemoToken0123456789abcdef'].join('_')
    const pat = ['github', 'pat', 'FakeDemoFineGrainedToken0123456789'].join('_')
    const raw = `old=${ghp} new=${pat}`
    const res = scanText(raw)
    expect(res.findings).toHaveLength(2)
    expect(res.findings.every((f) => f.ruleId === 'github-token' && f.confidence === 'high')).toBe(
      true,
    )
    expect(res.redactedText).toBe('old=[REDACTED_API_KEY_1] new=[REDACTED_API_KEY_2]')
  })

  it('detects Stripe sk_live_ and sk_test_ keys', () => {
    const liveKey = ['sk', 'live', 'FakeDemoStripeKey000001'].join('_')
    const testKey = ['sk', 'test', 'FakeDemoStripeKey000002'].join('_')
    const raw = `live=${liveKey} test=${testKey}`
    const res = scanText(raw)
    expect(res.findings).toHaveLength(2)
    expect(res.findings.every((f) => f.ruleId === 'stripe-key' && f.confidence === 'high')).toBe(
      true,
    )
  })

  it('detects Google API keys (AIza...)', () => {
    const gKey = ['AIza', 'SyFakeDemoKey0123456789abcdefghijk1'].join('')
    const raw = `mapsKey: ${gKey}`
    const res = scanText(raw)
    expect(res.findings).toHaveLength(1)
    expect(res.findings[0].ruleId).toBe('google-api-key')
    expect(res.findings[0].confidence).toBe('high')
  })

  it('detects Slack xoxb- and xoxp- tokens', () => {
    const botTok = ['xoxb', '0000000000', '0000000000', 'FakeDemoSlackToken'].join('-')
    const userTok = ['xoxp', '1111111111', 'FakeUserTok'].join('-')
    const raw = `bot=${botTok} user=${userTok}`
    const res = scanText(raw)
    expect(res.findings).toHaveLength(2)
    expect(res.findings.every((f) => f.ruleId === 'slack-token' && f.confidence === 'high')).toBe(
      true,
    )
  })

  it('detects multi-line PEM private key blocks as a single finding', () => {
    const pem = [
      'header',
      '-----BEGIN RSA PRIVATE KEY-----',
      'MIIEowIBAAKCAQEAn0FakeSyntheticKeyLineOne123456',
      '-----END RSA PRIVATE KEY-----',
      'footer',
    ].join('\n')
    const res = scanText(pem)
    expect(res.findings).toHaveLength(1)
    expect(res.findings[0].ruleId).toBe('private-key')
    expect(res.findings[0].confidence).toBe('high')
    expect(res.redactedText).toBe('header\n[REDACTED_PRIVATE_KEY_1]\nfooter')
  })

  it('detects JWT tokens', () => {
    const jwt =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkZW1vX3VzZXIifQ.FakeSig00000000000000000000'
    const res = scanText(`Bearer ${jwt}`)
    expect(res.findings).toHaveLength(1)
    expect(res.findings[0].ruleId).toBe('jwt')
    expect(res.redactedText).toBe('Bearer [REDACTED_JWT_1]')
  })

  it('detects DB connection strings with credentials without double-flagging an email inside the URI', () => {
    const raw = 'DATABASE_URL=postgres://demo_user:FakePass99!@db.example.invalid:5432/orders'
    const res = scanText(raw)
    expect(res.findings).toHaveLength(1)
    expect(res.findings[0].ruleId).toBe('db-credentials')
    expect(res.redactedText).toBe('DATABASE_URL=[REDACTED_DB_URI_1]')
  })

  it('detects email addresses and masks them in j***@example.com style', () => {
    const raw = 'Contact jane.demo@example.com for details.'
    const res = scanText(raw, { mode: 'mask' })
    expect(res.findings).toHaveLength(1)
    expect(res.findings[0].ruleId).toBe('email')
    expect(res.findings[0].confidence).toBe('high')
    expect(res.findings[0].matchedText).toBe('j***@example.com')
    expect(res.redactedText).toBe('Contact j***@example.com for details.')
  })

  it('detects Luhn-valid credit cards as high confidence', () => {
    expect(isValidLuhn('4242 4242 4242 4242')).toBe(true)
    const res = scanText('Sandbox card: 4242 4242 4242 4242')
    expect(res.findings).toHaveLength(1)
    expect(res.findings[0].ruleId).toBe('credit-card')
    expect(res.findings[0].confidence).toBe('high')
    expect(res.findings[0].matchedText).toBe('**** **** **** 4242')
  })
})

describe('textScrubber — uncertain detectors & IP classification', () => {
  it('flags 16-digit numbers that FAIL Luhn as ambiguous medium-uncertain IDs', () => {
    expect(isValidLuhn('9812 3456 7890 1234')).toBe(false)
    const res = scanText('Order reference: 9812 3456 7890 1234')
    expect(res.findings).toHaveLength(1)
    expect(res.findings[0].ruleId).toBe('ambiguous-16-digit')
    expect(res.findings[0].confidence).toBe('medium-uncertain')
    expect(res.findings[0].reason).toContain('order/tracking number')
    expect(res.findings[0].uncertaintyNote).toContain('Luhn')
  })

  it('distinguishes public IPv4 (high) from private RFC1918 IPv4 (low-uncertain)', () => {
    expect(isPrivateRfc1918Ipv4('10.0.0.5')).toBe(true)
    expect(isPrivateRfc1918Ipv4('172.16.4.2')).toBe(true)
    expect(isPrivateRfc1918Ipv4('172.31.255.1')).toBe(true)
    expect(isPrivateRfc1918Ipv4('192.168.1.5')).toBe(true)
    expect(isPrivateRfc1918Ipv4('172.32.0.1')).toBe(false)
    expect(isPrivateRfc1918Ipv4('203.0.113.42')).toBe(false)

    const res = scanText('public=203.0.113.42 edge=172.32.0.1 lan=192.168.1.5 corp=10.20.30.40')
    const byId = new Map(res.findings.map((f) => [res.input.slice(f.start, f.end), f]))
    expect(byId.get('203.0.113.42')?.confidence).toBe('high')
    expect(byId.get('203.0.113.42')?.ruleId).toBe('public-ipv4')
    expect(byId.get('172.32.0.1')?.confidence).toBe('high')
    expect(byId.get('192.168.1.5')?.confidence).toBe('low-uncertain')
    expect(byId.get('192.168.1.5')?.ruleId).toBe('private-ipv4')
    expect(byId.get('10.20.30.40')?.confidence).toBe('low-uncertain')
  })

  it('ignores loopback, unspecified, semver versions, and out-of-range IPv4 octets', () => {
    const res = scanText('local=127.0.0.1 any=0.0.0.0 ver=v1.2.3.4 bad=999.1.2.3')
    expect(res.findings).toHaveLength(0)
  })

  it('detects high-entropy values adjacent to secret/token/apikey/password keywords as medium-uncertain', () => {
    const raw = [
      'secret: Q7mK9xP2vL4nR8tW',
      'token=A9xK4m2P8qZ1',
      'apikey="H3nR8vK2pL6xM9wQ"',
      'password: Zx9!kP4mR7qL2vW',
    ].join('\n')
    const res = scanText(raw)
    expect(res.findings).toHaveLength(4)
    expect(
      res.findings.every(
        (f) => f.ruleId === 'keyword-high-entropy' && f.confidence === 'medium-uncertain',
      ),
    ).toBe(true)
  })

  it('does not flag obvious placeholders or UUIDs next to secret keywords', () => {
    const raw = [
      'apikey=your_api_key_here',
      'password=changeme',
      'secret=<replace_me>',
      'token=550e8400-e29b-41d4-a716-446655440000',
    ].join('\n')
    const res = scanText(raw)
    expect(res.findings).toHaveLength(0)
  })

  it('detects phone-like patterns as low-uncertain while skipping dates and repeated digits', () => {
    const raw = 'Call +1 (415) 555-0194 on 2026-12-09 (ignore 000-000-0000)'
    const res = scanText(raw)
    expect(res.findings).toHaveLength(1)
    expect(res.findings[0].ruleId).toBe('phone-like')
    expect(res.findings[0].confidence).toBe('low-uncertain')
  })
})

describe('textScrubber — redaction, overlap, toggles, Unicode & limits', () => {
  it('populates complete finding metadata and never leaks raw secrets in matchedText', () => {
    const rawKey = ['sk', 'live', 'FakeDemoStripeSecret999999'].join('_')
    const res = scanText(`STRIPE_KEY=${rawKey}`)
    expect(res.findings).toHaveLength(1)
    const f = res.findings[0]
    expect(f.id).toBeTruthy()
    expect(f.category).toBe('api_key')
    expect(f.label).toBeTruthy()
    expect(f.matchedText).not.toBe(rawKey)
    expect(f.matchedText).toContain('***')
    expect(f.start).toBe('STRIPE_KEY='.length)
    expect(f.end).toBe(`STRIPE_KEY=${rawKey}`.length)
    expect(f.reason.length).toBeGreaterThan(10)
    expect(f.uncertaintyNote.length).toBeGreaterThan(10)
    expect(f.safeAction.length).toBeGreaterThan(10)
  })

  it('resolves overlapping rules cleanly without corrupting string slices', () => {
    const raw =
      'secret_token=AKIAFAKE00DEMO123456 token=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIn0.FakeSig0000000000000000'
    const res = scanText(raw)
    expect(res.findings).toHaveLength(2)
    expect(res.findings[0].ruleId).toBe('aws-access-key')
    expect(res.findings[1].ruleId).toBe('jwt')
    expect(res.findings[1].start).toBeGreaterThanOrEqual(res.findings[0].end)
    expect(res.redactedText).toBe('secret_token=[REDACTED_API_KEY_1] token=[REDACTED_JWT_1]')
  })

  it('assigns deterministic numbered placeholders and reuses the same index for repeated secrets', () => {
    const raw =
      'first=AKIAFAKE00DEMO123456 second=AKIAFAKE00DEMO999999 repeat=AKIAFAKE00DEMO123456'
    const res = scanText(raw)
    expect(res.findings).toHaveLength(3)
    expect(res.redactedText).toBe(
      'first=[REDACTED_API_KEY_1] second=[REDACTED_API_KEY_2] repeat=[REDACTED_API_KEY_1]',
    )
  })

  it('supports smart masking mode for mixed secrets and network data', () => {
    const raw =
      'email=jane@example.test ip=203.0.113.42 db=postgres://admin:Pass123!@db.test:5432/app'
    const res = scanText(raw, { mode: 'mask' })
    expect(res.redactedText).toContain('email=j***@example.test')
    expect(res.redactedText).toContain('ip=203.0.***.***')
    expect(res.redactedText).toContain('db=postgres://a***:****@db.test:5432/app')
  })

  it('supports selective per-finding toggle and computes Before vs After metrics', () => {
    const raw = 'Email: alex@example.test | Order: 9812 3456 7890 1234 | LAN: 192.168.1.5'
    const initial = scanText(raw)
    expect(initial.findings).toHaveLength(3)

    const orderFinding = initial.findings.find((f) => f.ruleId === 'ambiguous-16-digit')!
    const disabledIds = new Set([orderFinding.id])
    const redacted = applyRedactions(raw, initial.findings, { mode: 'placeholder', disabledIds })
    const metrics = buildMetrics(raw, redacted, initial.findings, { disabledIds })

    expect(redacted).toContain('9812 3456 7890 1234')
    expect(redacted).toContain('[REDACTED_EMAIL_1]')
    expect(redacted).toContain('[REDACTED_PRIVATE_IP_1]')
    expect(metrics.totalFindings).toBe(3)
    expect(metrics.redactedCount).toBe(2)
    expect(metrics.skippedCount).toBe(1)
    expect(metrics.remainingUnredactedHigh).toBe(0)
    expect(metrics.originalLength).toBe(raw.length)
    expect(metrics.redactedLength).toBe(redacted.length)
  })

  it('handles empty and whitespace-only strings gracefully', () => {
    const empty = scanText('')
    expect(empty.findings).toHaveLength(0)
    expect(empty.redactedText).toBe('')
    expect(empty.metrics.warning).toBeNull()

    const ws = scanText('   \n\t  ')
    expect(ws.findings).toHaveLength(0)
    expect(ws.redactedText).toBe('   \n\t  ')
  })

  it('preserves exact UTF-16 offsets with emojis, ZWJ sequences, and CJK text', () => {
    const raw = '🔒 日本語 👨‍👩‍👧‍👦 AKIAFAKE00DEMO123456 café jane@example.test ✅'
    const res = scanText(raw)
    expect(res.findings).toHaveLength(2)
    expect(res.redactedText).toBe(
      '🔒 日本語 👨‍👩‍👧‍👦 [REDACTED_API_KEY_1] café [REDACTED_EMAIL_1] ✅',
    )
  })

  it('enforces the 200 KB safe cap with a soft warning without splitting surrogate pairs', () => {
    // Place a 2-unit emoji right across index MAX_SAFE_SCAN_CHARS - 1
    const prefix = 'a'.repeat(MAX_SAFE_SCAN_CHARS - 1)
    const huge = `${prefix}🔒 tail AKIAFAKE00DEMO123456`
    const res = scanText(huge)

    expect(res.metrics.wasTruncated).toBe(true)
    expect(res.metrics.scannedLength).toBe(MAX_SAFE_SCAN_CHARS - 1)
    expect(res.metrics.warning).toContain('200 KB')
    expect(res.redactedText.length).toBe(huge.length)
  })

  it('validates all 4 synthetic text presets match their expected risk profiles', () => {
    const [bugReport, ambiguous, safeNote, stress] = SYNTHETIC_TEXT_SAMPLES

    const bugRes = scanText(bugReport.content)
    expect(bugRes.metrics.byConfidence.high).toBeGreaterThanOrEqual(4)

    const ambRes = scanText(ambiguous.content)
    expect(ambRes.metrics.byConfidence.high).toBe(0)
    expect(ambRes.metrics.byConfidence.mediumUncertain).toBeGreaterThanOrEqual(2)
    expect(ambRes.metrics.byConfidence.lowUncertain).toBeGreaterThanOrEqual(1)

    const safeRes = scanText(safeNote.content)
    expect(safeRes.findings).toHaveLength(0)

    const stressRes = scanText(stress.content)
    expect(stressRes.metrics.wasTruncated).toBe(true)
    expect(stressRes.metrics.warning).toContain('200 KB')
    expect(stressRes.redactedText).toContain('[REDACTED_API_KEY_1]')
    expect(stressRes.redactedText).toContain('[REDACTED_EMAIL_1]')
  })

  it('is idempotent when re-scanning already-redacted placeholder output', () => {
    for (const sample of SYNTHETIC_TEXT_SAMPLES.slice(0, 3)) {
      const first = scanText(sample.content)
      const second = scanText(first.redactedText)
      expect(second.findings).toHaveLength(0)
    }
  })

  it('builds a Safety Receipt that NEVER contains raw secret values', () => {
    const bugSample = SYNTHETIC_TEXT_SAMPLES[0].content
    const scan = scanText(bugSample)
    const receipt = buildSafetyReceipt(scan.metrics, scan.findings, {
      mode: 'placeholder',
      timestamp: '2026-12-09T12:00:00.000Z',
    })
    const bundle = buildSafeExportBundle(scan.redactedText, receipt)

    expect(receipt).toContain('SCRUBSAFE SAFETY RECEIPT')
    expect(receipt).toContain('0 bytes uploaded')
    expect(receipt).not.toContain('AKIAFAKE00DEMO123456')
    expect(receipt).not.toContain('FakePass99!')
    expect(receipt).not.toContain('alex.demo@example.test')
    expect(receipt).not.toContain('FakeSig000000000000000000000000000000000000')
    expect(bundle).not.toContain('AKIAFAKE00DEMO123456')
    expect(bundle).toContain('[REDACTED_API_KEY_1]')
  })

  it('warns in the Safety Receipt when a user intentionally keeps a high-risk finding', () => {
    const raw = 'AWS_ACCESS_KEY_ID=AKIAFAKE00DEMO123456'
    const scan = scanText(raw)
    const disabledIds = new Set([scan.findings[0].id])
    const redacted = applyRedactions(raw, scan.findings, { disabledIds })
    const metrics = buildMetrics(raw, redacted, scan.findings, { disabledIds })
    const receipt = buildSafetyReceipt(metrics, scan.findings, { disabledIds })

    expect(receipt).toContain('WARNING')
    expect(receipt).toContain('1 high-risk finding(s) intentionally kept unredacted')
    expect(receipt).toContain('Kept by user')
    expect(receipt).not.toContain('AKIAFAKE00DEMO123456')
  })

  it('includes an explicit PARTIAL SCAN WARNING in the Safety Receipt when input exceeds 200 KB', () => {
    const stressSample = SYNTHETIC_TEXT_SAMPLES[3].content
    const scan = scanText(stressSample)
    const receipt = buildSafetyReceipt(scan.metrics, scan.findings, {
      timestamp: '2026-12-09T12:00:00.000Z',
    })

    expect(scan.metrics.wasTruncated).toBe(true)
    expect(scan.metrics.warning).toContain('unscanned tail')
    expect(receipt).toContain('PARTIAL SCAN WARNING')
    expect(receipt).toContain('unscanned tail may still contain secrets')
    expect(receipt).not.toContain('AKIAFAKE00DEMO123456')
    expect(receipt).not.toContain('AKIAFAKE99BEYOND200K')
  })
})
