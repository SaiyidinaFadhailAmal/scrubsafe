# ScrubSafe

**Zero-upload secret, PII, and image EXIF/GPS scrubber — running 100% inside your browser.**

> **Live Demo:** https://scrubsafe-ochre.vercel.app  
> **Demo Video (1080p60):** https://youtu.be/tGfg3_dWVfY  
> **Devpost Submission:** https://devpost.com/software/scrubsafe

## Problem & Target Users

Developers, support engineers, students, and everyday users routinely paste bug reports, stack traces, `.env` excerpts, screenshots, and phone photos into issue trackers, chat threads, or AI assistants. Those artifacts frequently hide live API keys, JWTs, database credentials, personal emails, or raw EXIF GPS coordinates.

ScrubSafe provides an immediate, zero-login pre-share checkpoint directly in the browser: inspect what is exposed, stay in control of uncertain heuristic flags, strip hidden photo metadata and burn opaque blackouts into pixels, and verify cleanliness before sharing.

---

## Test ScrubSafe in 30 Seconds (Judge Walkthrough)

Every built-in sample uses **100% synthetic, fictional data** — no real credentials, personal PII, or real-world coordinates are required to test the full workflow.

### Tab 1 — `01 Text & Logs` (Text & Log Scrubber)
1. Click **`01 Bug Report`** in the Fictional Fixtures bar to load a synthetic incident log containing a fake AWS key, fake JWT, fake Postgres URI, and fake email.
2. Inspect the live redacted output and the right-hand audit panel. Toggle **`[REDACTED]`** vs **`Mask`** (e.g. `a***@example.test`), and uncheck any finding to verify human-in-the-loop dismissal updates both the output and the verdict live.
3. Click **`02 Ambiguous Ticket`** to see uncertain heuristics flagged for manual review (non-Luhn 16-digit order ID, RFC1918 LAN IP `192.168.1.5`, keyword-adjacent token) with zero alarmist high-risk alerts.
4. Click **`03 Clean Note`** (verifies `0` false positives) or **`04 210KB Stress`** (verifies graceful 200 KB partial-scan cap and Unicode/emoji offset safety without freezing).
5. Click **`Copy Safe`** or **`Export + Receipt`** to download a scrubbed `.txt` paired with a Safety Receipt (receipts record only masked previews and counts — never raw secret values).

### Tab 2 — `02 Photo & EXIF` (Photo EXIF & Screenshot Blackout Studio)
1. Switch to **`02 Photo & EXIF`** (or press `ArrowRight` while focused on the tab bar).
2. Click **`Load Synthetic Photo (Fake GPS & EXIF)`** to generate a fictional JPEG at runtime with Null Island GPS (`0.0000°, 0.0000°`), `SyntheticCam`, `DemoPhone X1`, and `2026-12-09 12:00:00`.
3. Drag on the image to draw solid `#000000` blackout rectangles over visible text (or click **`Add Bar`** for a keyboard-accessible non-drag fallback; **`Undo`** and **`Clear Boxes`** adjust boxes).
4. Click **`Scrub Metadata & Re-Verify`**. ScrubSafe re-encodes the pixels through an HTML5 `<canvas>`, immediately re-parses the exported `Blob` bytes locally via `exifr`, and displays `STAMP // VERIFIED CLEAN (X → 0 TAGS)` alongside a **`Download`** button.
5. Open **`Trust Dossier`** in the header or footer at any time to review the live online/offline indicator and honest limitations.

---

## Privacy-by-Design Architecture & Independent Verification

ScrubSafe has no backend, no API endpoints, no analytics, and no external CDN calls — even the IBM Plex fonts are self-hosted inside the Vite bundle via `@fontsource`.

Production deployments (`vercel.json`, `public/_headers`, and local `vite preview`) enforce strict browser-level zero-exfiltration headers on all routes:

```http
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' blob: data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()
```

### How Judges Can Verify Zero Exfiltration Independently
1. **Inspect the CSP header:** Open DevTools → **Network** → select the document response and verify `Content-Security-Policy` contains `connect-src 'none'` (the browser itself blocks `fetch`, `XMLHttpRequest`, `WebSocket`, and `sendBeacon`).
2. **Watch live network traffic:** Keep DevTools → **Network** open and run both Text Scrubbing and Photo EXIF Scrubbing + Download. Confirm **0 outbound requests** and **0 bytes uploaded**.
3. **Test offline:** Enable **Airplane Mode** (or DevTools → Network → **Offline**) after the page loads. The header badge switches to `OFFLINE · AIR-GAPPED`, and every feature continues working identically.

---

## Automated Verification

- **Unit & Edge-Case Tests (`npm test`):** **41** passing Vitest tests across `src/engine/__tests__/textScrubber.test.ts` (29 tests) and `src/engine/__tests__/imageScrubber.test.ts` (12 tests) covering every high-confidence and uncertain detector, Luhn pass vs fail, RFC1918 vs public IP classification, overlap resolution, deterministic repeated-secret placeholders, per-finding toggles, zero-secret Safety Receipts, UTF-16/emoji slicing, 200 KB cap, Null Island EXIF inspection, canvas stripping/re-verification, and invalid/corrupt/oversized file rejections.
- **Static Linting (`npm run lint`):** `oxlint` passes with **0 errors and 0 warnings**.
- **Strict TypeScript & Production Build (`npm run build`):** `tsc -b && vite build` compiles cleanly with zero errors.

---

## Quick Start

```bash
npm install
npm run dev      # Start local development server (with Vite HMR)
npm test         # Run all 41 Vitest unit & edge-case tests
npm run lint     # Run oxlint across the codebase
npm run build    # Type-check and build production bundle to dist/
npm run preview  # Serve dist/ locally with production CSP headers
```

---

## Honest Limitations

ScrubSafe is designed to reduce accidental data leaks before sharing, not to make impossible security promises:

- **No automatic image OCR:** ScrubSafe does not read text baked inside screenshot pixels. Draw blackout boxes manually over visible passwords, names, tokens, or faces.
- **Custom proprietary secret formats:** Internal tokens that lack recognizable provider prefixes, nearby secret keywords, or elevated entropy may not be flagged automatically.
- **Already-leaked credentials require rotation:** Scrubbing a local copy cannot undo exposure for keys already pushed to Git, pasted in chat, or logged remotely — revoke and rotate compromised credentials immediately.
- **200 KB partial-scan safeguard:** Inputs exceeding 200,000 characters scan the first 200,000 characters (on a clean UTF-16 boundary) with a clear `PARTIAL SCAN` warning to keep the browser responsive; split very large files for exhaustive coverage.
- **Heuristic findings require human review:** Uncertain flags (non-Luhn 16-digit IDs, private RFC1918 LAN IPs, phone-like patterns, and keyword-adjacent high-entropy strings) are intentionally surfaced for your manual sign-off.
- **Offline reload note:** Once loaded, ScrubSafe works fully offline with zero network calls, but it does not install a Service Worker cache for cold offline reloads.

---

## Credits & Attributions

- **Core Stack:** [React](https://react.dev/), [Vite](https://vite.dev/), [TypeScript](https://www.typescriptlang.org/), [Tailwind CSS](https://tailwindcss.com/)
- **Icons & Self-Hosted Typography:** [Lucide Icons](https://lucide.dev/) (`lucide-react`), [`@fontsource/ibm-plex-sans`](https://fontsource.org/fonts/ibm-plex-sans), [`@fontsource/ibm-plex-mono`](https://fontsource.org/fonts/ibm-plex-mono)
- **Client-Side EXIF Inspection & Synthetic Fixture Generation:** [`exifr`](https://github.com/MikeKovarik/exifr), [`piexifjs`](https://github.com/hMatoba/piexifjs)
- **Testing & Linting:** [Vitest](https://vitest.dev/), [Oxlint](https://oxc.rs/)
- **Synthetic Fixtures:** All bundled text presets, unit test inputs, and the runtime synthetic EXIF photo use 100% fictional data (RFC 2606 reserved domains, RFC 5737 documentation IPs, Stripe sandbox test card, NANP 555-01xx phone format, and Null Island `0.0000, 0.0000` GPS coordinates).
- **AI Assistance Disclosure (SafeSpace Hacks):** AI coding assistants were used during development for scaffolding, refactoring, UI iteration, and automated test authoring; all detection logic, security headers, edge-case tests, and live browser verifications were reviewed and validated against the running application.
