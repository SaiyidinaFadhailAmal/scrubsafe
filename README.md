<div align="center">

<img src="public/favicon.svg" alt="ScrubSafe Logo" width="56" height="56" />

# ScrubSafe

**Zero-upload secret, PII, and photo EXIF/GPS scrubber — running 100% inside your browser.**

*Built for **SafeSpace Hacks 2026** · Zero login · Zero backend · Browser-enforced `CSP: connect-src 'none'`*

<p>
  <a href="https://scrubsafe-ochre.vercel.app"><img src="https://img.shields.io/badge/Live_Demo-scrubsafe--ochre.vercel.app-0A6847?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo" /></a>
  <a href="https://youtu.be/tGfg3_dWVfY"><img src="https://img.shields.io/badge/Demo_Video-Watch_1080p60-C43018?style=for-the-badge&logo=youtube&logoColor=white" alt="Watch 1080p60 Demo Video" /></a>
  <a href="https://devpost.com/software/scrubsafe"><img src="https://img.shields.io/badge/Devpost-SafeSpace_Hacks-141412?style=for-the-badge&logo=devpost&logoColor=white" alt="Devpost Submission" /></a>
</p>

<p>
  <img src="https://img.shields.io/badge/Vitest-41%2F41_Passing-0A6847?style=flat-square&logo=vitest&logoColor=white" alt="41/41 Vitest Passing" />
  <img src="https://img.shields.io/badge/Oxlint-0_Errors-0A6847?style=flat-square" alt="Oxlint 0 Errors" />
  <img src="https://img.shields.io/badge/Privacy-CSP_connect--src_'none'-141412?style=flat-square" alt="CSP connect-src none" />
  <img src="https://img.shields.io/badge/Network-0_Bytes_Uploaded-0A6847?style=flat-square" alt="0 Bytes Uploaded" />
  <img src="https://img.shields.io/badge/Stack-React_19_+_TypeScript_+_Vite_8-43413B?style=flat-square" alt="React 19 TypeScript Vite 8" />
</p>

<br />

<a href="https://youtu.be/tGfg3_dWVfY">
  <img src="docs/screenshots/hero-banner.jpg" alt="ScrubSafe — Scrub leaks before you share (Click to watch 1080p60 demo video)" width="100%" />
</a>

<sub>Click the banner above to watch the <b>1:52 (1080p60) Demo Video</b>, or jump straight into the <a href="https://scrubsafe-ochre.vercel.app"><b>Live Zero-Login App →</b></a></sub>

</div>

---

## Table of Contents

- [Why ScrubSafe?](#why-scrubsafe)
- [One Concrete Safer Outcome](#one-concrete-safer-outcome)
- [Visual Tour](#visual-tour)
- [Detection Engine (15 Rules)](#detection-engine-15-rules)
- [Privacy-by-Design Architecture](#privacy-by-design-architecture)
- [Test ScrubSafe in 30 Seconds](#test-scrubsafe-in-30-seconds)
- [Automated Verification](#automated-verification)
- [Project Structure & Quick Start](#project-structure--quick-start)
- [Honest Limitations](#honest-limitations)
- [Credits & Attributions](#credits--attributions)

---

## Why ScrubSafe?

Students, developers, support engineers, and everyday community members routinely paste bug reports, stack traces, `.env` excerpts, screenshots, and phone photos into Discord, GitHub issues, forums, or AI assistants. In a hurry, it is remarkably easy to leave behind:

- **Live secrets & credentials:** AWS access keys, GitHub PATs, Stripe keys, bearer JWTs, PEM private keys, or database URIs with embedded passwords.
- **Personal identifiers:** personal email addresses, public IP addresses, payment card numbers, or phone numbers.
- **Hidden photo metadata:** embedded EXIF GPS coordinates pointing directly to a home or campus, plus camera serials and timestamps.

Most online "privacy scrubbers" ask you to **paste sensitive logs or upload personal photos to their remote servers** — creating a brand-new privacy risk to fix an old one.

**ScrubSafe flips that model:** a calm, zero-login pre-share workbench executed **100% locally in your browser**, verified both by automated tests and by browser-enforced `Content-Security-Policy: connect-src 'none'`.

---

## One Concrete Safer Outcome

| Scenario | Before ScrubSafe (Everyday Leak) | After ScrubSafe (Verified Local Output) |
| :--- | :--- | :--- |
| **Bug Report / Log** (`01 Bug Report`) | Synthetic log leaks an email (`alex.demo@example.test`), AWS IAM key (`AKIAFAKE00DEMO123456`), Postgres URI with password, and bearer JWT. | **4 high-risk leaks neutralized** into deterministic clickable censor bars (`[REDACTED_EMAIL_1]`, `[REDACTED_API_KEY_1]`, `[REDACTED_DB_URI_1]`, `[REDACTED_JWT_1]`) or partial masks (`a***@example.test`) + zero-secret Safety Receipt. |
| **Ambiguous Support Ticket** (`02 Ambiguous Ticket`) | Contains a non-Luhn 16-digit order reference, a local RFC1918 LAN IP (`192.168.1.5`), and a keyword-adjacent token. | **0 alarmist high-risk alerts.** All 3 items surface as **auto-expanded Review cards** explaining *why* they are uncertain (e.g., failed Luhn checksum) so humans stay in control. |
| **Phone Photo / Screenshot** (`Demo EXIF Photo`) | Synthetic JPEG carries **11 hidden EXIF tags** including Null Island GPS (`0.0000°, 0.0000°`), `SyntheticCam DemoPhone X1`, timestamps, plus visible text on the image. | Opaque `#000000` blackout bar burned permanently into pixels, pixels re-encoded via HTML5 `<canvas>`, and output bytes re-scanned locally via `exifr`: **`STAMP // VERIFIED CLEAN (11 → 0 TAGS)`**. |

---

## Visual Tour

### 1. `01 Text & Logs` — Interactive Forensic Censor Bars
Paste any bug report, stack trace, or `.env` snippet — or click **`01 Bug Report`**. ScrubSafe renders a locked 3-column Swiss drafting workbench (*Raw Input* · *Redacted Document* · *Forensic Audit*). Click any carbon censor bar directly to toggle redaction live, or switch between **`[REDACTED]`** placeholders and **`Mask`** mode (`a***@example.test`).

<img src="docs/screenshots/01-text-bug-report.png" alt="ScrubSafe Text & Log Scrubber with 4 Interactive Censor Bars and Forensic Audit rail" width="100%" />

---

### 2. Honest Uncertainty & Human-in-the-Loop Control
Not every pattern is a guaranteed secret. On **`02 Ambiguous Ticket`**, ScrubSafe validates 16-digit numbers with the **Luhn algorithm**, separates **RFC1918 private LAN IPs** from public IPs, and automatically expands **Review** cards explaining potential false positives so users never have to blindly trust a black box.

<img src="docs/screenshots/02-uncertainty-luhn-review.png" alt="ScrubSafe Honest Uncertainty view with auto-expanded Luhn checksum and RFC1918 LAN IP Review cards" width="100%" />

---

### 3. `02 Photo & EXIF` — Permanent Pixel Blackout & Double-Verified Removal
Drop a JPEG, PNG, or WebP — or click **`Load Synthetic Photo (Fake GPS & EXIF)`** to test safely without uploading personal photos. Inspect every hidden GPS & camera tag, drag opaque `#000000` blackout bars over visible sensitive text (or use the keyboard-accessible **`Add Bar`** button), and click **`Scrub Metadata & Re-Verify`** to re-scan the freshly exported bytes via `exifr` and prove **`11 → 0 TAGS`**.

<img src="docs/screenshots/03-photo-exif-verified-clean.png" alt="ScrubSafe Photo EXIF Studio showing permanent black redaction bar over fictional address and STAMP VERIFIED CLEAN 11 to 0 tags" width="100%" />

---

### 4. Edge-Case Resilience & Trust Dossier

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/screenshots/04-stress-partial-scan.png">
        <img src="docs/screenshots/04-stress-partial-scan.png" alt="210 KB Unicode stress log with bounded scrolling and explicit Partial Scan banner" width="100%" />
      </a>
      <br />
      <strong>210 KB Stress Log &amp; <code>PARTIAL SCAN</code> Safeguard</strong><br />
      <sub>Inputs exceeding 200 KB cap scanning cleanly on a UTF-16 surrogate boundary without freezing the UI, while explicitly warning in both the banner and Safety Receipt that the unscanned tail remains in the output.</sub>
    </td>
    <td width="50%" valign="top">
      <a href="docs/screenshots/05-trust-dossier.png">
        <img src="docs/screenshots/05-trust-dossier.png" alt="Trust Dossier modal detailing Privacy Guarantees and Honest Limitations" width="100%" />
      </a>
      <br />
      <strong>Trust Dossier &amp; Honest Limitations</strong><br />
      <sub>Accessible from the header and footer at any time — shows live online/offline status, independent DevTools verification instructions, and a transparent list of what ScrubSafe cannot guarantee.</sub>
    </td>
  </tr>
</table>

---

## Detection Engine (15 Rules)

All text scanning lives in [`src/engine/textScrubber.ts`](src/engine/textScrubber.ts) with deterministic priority-based overlap resolution, UTF-16 emoji-safe slicing, and consistent numbering for repeated secrets (`[REDACTED_API_KEY_1]`).

| Confidence | Rule | Category | Verification / Safeguard Logic |
| :--- | :--- | :--- | :--- |
| **High Risk** | Private Key Block (`-----BEGIN ... PRIVATE KEY-----`) | `private_key` | Multi-line PEM block match |
| **High Risk** | AWS Access Key (`AKIA` / `ASIA`) | `api_key` | Strict 20-char IAM key prefix |
| **High Risk** | GitHub Token (`ghp_`, `github_pat_`, `gho_`, `ghu_`, `ghs_`, `ghr_`) | `api_key` | Strict prefix + length validation |
| **High Risk** | Stripe API Key (`sk_live_`, `sk_test_`, `rk_*`) | `api_key` | Strict Stripe key format |
| **High Risk** | Google API Key (`AIza...`) | `api_key` | Exact 39-char Cloud/Firebase format |
| **High Risk** | Slack Token (`xoxb-`, `xoxp-`, `xoxa-`, `xoxr-`, `xoxs-`) | `token` | Strict Slack token prefix |
| **High Risk** | JWT Token (`eyJ...eyJ...`) | `token` | 3-segment Base64URL header/payload/signature |
| **High Risk** | Database Connection String (`postgres://`, `mongodb+srv://`, `redis://`, etc.) | `credentials` | Embeds `user:pass@host` (prevents double-flagging inner emails) |
| **High Risk** | Credit Card Number | `payment` | Major card IIN prefix **+ Luhn checksum PASS** |
| **High Risk** | Email Address | `pii` | Standard email pattern; smart mask `j***@domain` |
| **High Risk** | Public IPv4 Address | `network` | Valid octets, excludes RFC1918, `127.x`, `0.x`, `169.254.x` |
| **Medium · Review** | Ambiguous 16-digit ID | `payment` | 16 digits where **Luhn checksum FAILS** (likely order/tracking ID) |
| **Medium · Review** | High-Entropy Secret Near Keyword | `secret` | Adjacent to `secret`/`token`/`apikey`/`password` + ≥2 char classes + Shannon entropy ≥ 3.0 (skips UUIDs & placeholders) |
| **Low · Review** | Private RFC1918 IPv4 | `network` | `10.x`, `172.16–31.x`, `192.168.x` — optional redaction for internal logs |
| **Low · Review** | Phone-like Pattern | `pii` | 10–15 digits; excludes ISO dates (`YYYY-MM-DD`) and repeated digits (`000-000-0000`) |

---

## Privacy-by-Design Architecture

ScrubSafe has **no backend, no API endpoints, no analytics, and no external CDN calls** — even the **IBM Plex Sans** and **IBM Plex Mono** fonts are self-hosted inside the Vite bundle via `@fontsource`.

```mermaid
flowchart LR
    U["User Input (Logs, Text, or Photos)"] --> B["Browser Sandbox (100% Local)"]
    subgraph Local["Zero-Upload Client Runtime"]
      B --> T["textScrubber.ts (15 Rules + Luhn + Entropy)"]
      B --> I["imageScrubber.ts (exifr Inspect -> HTML5 Canvas -> exifr Re-Scan)"]
      T --> R["Safe Text + Zero-Secret Safety Receipt"]
      I --> C["Clean Image (0 Metadata Tags + #000000 Blackouts)"]
    end
    B -. "Blocked by CSP: connect-src 'none'" .-> X["External Servers / APIs (0 Bytes Sent)"]
```

### Browser-Enforced Zero-Exfiltration HTTP Headers

Enforced across [`vercel.json`](vercel.json), [`public/_headers`](public/_headers), and local `vite preview` ([`vite.config.ts`](vite.config.ts)):

```http
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' blob: data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()
```

### How Judges Can Verify Zero Exfiltration Independently
1. **Inspect the live CSP header:** Open **DevTools → Network** on [scrubsafe-ochre.vercel.app](https://scrubsafe-ochre.vercel.app), select the document response, and verify `Content-Security-Policy` contains `connect-src 'none'` (the browser itself blocks `fetch`, `XMLHttpRequest`, `WebSocket`, and `sendBeacon`).
2. **Watch live network traffic:** Keep **DevTools → Network** open while running both Text Scrubbing and Photo EXIF Scrubbing + Download. Confirm **0 outbound requests** and **0 bytes uploaded**.
3. **Test offline:** Enable **Airplane Mode** (or DevTools → Network → **Offline**) after the page loads. The header telemetry switches to `OFFLINE · AIR-GAPPED`, and every feature continues running identically.

---

## Test ScrubSafe in 30 Seconds

Every built-in sample uses **100% synthetic, fictional data** — no real credentials, personal PII, or real-world coordinates are needed.

<details open>
<summary><b>Tab 1 — <code>01 Text &amp; Logs</code> (15 seconds)</b></summary>

1. Open **[https://scrubsafe-ochre.vercel.app](https://scrubsafe-ochre.vercel.app)** (zero login required).
2. Click **`Try Live Demo — Bug Report`** (`01 Bug Report`) to neutralize 4 high-risk leaks into clickable censor bars.
3. Click **`[REDACTED_EMAIL_1]`** directly to toggle redaction live, then switch **`[REDACTED]`** ↔ **`Mask`**.
4. Click **`02 Ambiguous Ticket`** to see the 3 auto-expanded uncertain Review cards (non-Luhn 16-digit ID, RFC1918 LAN IP `192.168.1.5`, keyword-adjacent token).
5. Click **`03 Clean Note`** (`0` false positives) or **`04 210KB Stress`** (`PARTIAL SCAN` cap + instant bounded scrolling).
6. Click **`Copy Safe`** or **`Export + Receipt`** (Safety Receipts contain masked previews and counts only — never raw secret values).

</details>

<details open>
<summary><b>Tab 2 — <code>02 Photo &amp; EXIF</code> (15 seconds)</b></summary>

1. Switch to **`02 Photo & EXIF`** (or press `ArrowRight` while focused on the tab bar).
2. Click **`Load Synthetic Photo (Fake GPS & EXIF)`** to generate a fictional JPEG at runtime with Null Island GPS (`0.0000°, 0.0000°`), `SyntheticCam DemoPhone X1`, and `2026-12-09 12:00:00` (`11` tags).
3. Drag across the image to burn solid `#000000` blackout boxes over visible text (or click **`Add Bar`** for a keyboard-accessible non-drag fallback; **`Undo`** and **`Clear`** adjust boxes).
4. Click **`Scrub Metadata & Re-Verify`** → confirm **`STAMP // VERIFIED CLEAN (11 → 0 TAGS)`** and download the scrubbed copy.
5. Click **`Trust Dossier`** in the header or footer to inspect live runtime status and honest limitations.

</details>

---

## Automated Verification

| Check | Command | Result | Coverage Highlights |
| :--- | :--- | :--- | :--- |
| **Text Scrubber Tests** | `npm test` | **29 / 29 passed** | All 15 rules, Luhn pass vs. fail, RFC1918 vs. public IP, overlap resolution, repeated-secret numbering, per-finding toggles, zero-secret Safety Receipts, UTF-16 emoji slicing, 200 KB `PARTIAL SCAN` receipt warning |
| **Image Scrubber Tests** | `npm test` | **12 / 12 passed** | Synthetic Null Island EXIF generation, GPS/camera extraction, Canvas blackout + post-strip `exifr` re-verification (`0` tags & honest `verifiedClean: false` detection), corrupt/disguised/empty/oversized (`>25 MB`)/unsupported (`.pdf`, `.txt`, `.svg`) rejections |
| **Static Linting** | `npm run lint` | **0 errors · 0 warnings** | `oxlint` across 14 source files (116 rules) |
| **TypeScript & Build** | `npm run build` | **Clean build** | `tsc -b && vite build` with strict linting flags (`noUnusedLocals`, `noUnusedParameters`, `erasableSyntaxOnly`) |
| **Live Browser QA** | `npm run preview` & Vercel | **Verified** | Desktop `1440×900` + Mobile `375×812` (`0` overflow), `0` console errors, `0` CSP violations, `0` outbound requests |

---

## Project Structure & Quick Start

```text
scrubsafe/
├── docs/screenshots/             # Visual showcase & banner assets for README
├── public/
│   ├── _headers                  # Cloudflare Pages / Netlify CSP headers
│   └── favicon.svg               # Custom ScrubSafe SVG mark
├── src/
│   ├── components/
│   │   ├── TrustHeader.tsx       # Brand bar, tablist, live online/offline pill
│   │   ├── TextScrubberPanel.tsx # 3-column workbench, interactive censor bars, audit rail
│   │   ├── ImageScrubberPanel.tsx# Contact-sheet dropzone, blackout canvas, EXIF rail & stamp
│   │   ├── TrustLimitationsFooter.tsx # Footer + keyboard-accessible Trust Dossier modal
│   │   └── RiskPill.tsx          # Accessible semantic risk badges
│   ├── engine/
│   │   ├── textScrubber.ts       # 15 detection rules, Luhn, entropy, redaction & receipts
│   │   ├── imageScrubber.ts      # Magic-byte validation, exifr parse, Canvas strip & re-verify
│   │   ├── syntheticSamples.ts   # 4 fictional text presets + runtime synthetic EXIF JPEG
│   │   └── __tests__/            # 41 Vitest unit & edge-case tests
│   ├── index.css                 # "Declassified Forensic Paper" Swiss design tokens
│   ├── main.tsx                  # Self-hosted Latin @fontsource IBM Plex imports
│   └── App.tsx                   # App shell & modal state
├── vercel.json                   # Production zero-exfiltration HTTP security headers
└── vite.config.ts                # Vite build + local preview CSP header parity
```

### Quick Start

```bash
git clone https://github.com/SaiyidinaFadhailAmal/scrubsafe.git
cd scrubsafe
npm install

npm run dev      # Start local dev server (with Vite HMR)
npm test         # Run all 41 Vitest unit & edge-case tests
npm run lint     # Run oxlint (0 errors, 0 warnings)
npm run build    # Type-check and build production bundle to dist/
npm run preview  # Serve dist/ locally with production CSP headers
```

---

## Honest Limitations

ScrubSafe is built to make everyday pre-share checks calmer and verifiable — not to make impossible security claims:

- **No automatic image OCR:** ScrubSafe does not read text baked inside screenshot pixels. Draw solid `#000000` blackout boxes manually over visible passwords, names, tokens, or faces.
- **Custom proprietary secret formats:** Internal tokens without recognizable provider prefixes, adjacent secret keywords, or elevated entropy may not be flagged automatically.
- **Already-leaked credentials require rotation:** Scrubbing a local copy cannot undo exposure for keys already pushed to Git, pasted in chat, or logged remotely — revoke and rotate compromised credentials immediately.
- **200 KB partial-scan safeguard:** Inputs exceeding 200,000 characters scan the first 200,000 characters (on a clean UTF-16 boundary) with an explicit `PARTIAL SCAN` warning in the UI and Safety Receipt to prevent browser freezes; split very large files before sharing.
- **Heuristic findings require human review:** Uncertain flags (non-Luhn 16-digit IDs, private RFC1918 LAN IPs, phone-like patterns, and keyword-adjacent high-entropy strings) always require final human judgment.
- **Cold offline reloads:** Once loaded in the browser, ScrubSafe works fully offline with zero network calls, though it does not install a Service Worker cache for cold offline reloads.

---

## Credits & Attributions

- **Core Stack:** [React 19](https://react.dev/), [Vite 8](https://vite.dev/), [TypeScript](https://www.typescriptlang.org/), [Tailwind CSS v4](https://tailwindcss.com/)
- **Icons & Self-Hosted Typography:** [Lucide Icons](https://lucide.dev/) (`lucide-react`), [`@fontsource/ibm-plex-sans`](https://fontsource.org/fonts/ibm-plex-sans), [`@fontsource/ibm-plex-mono`](https://fontsource.org/fonts/ibm-plex-mono)
- **Client-Side EXIF & Synthetic Photo Generation:** [`exifr`](https://github.com/MikeKovarik/exifr), [`piexifjs`](https://github.com/hMatoba/piexifjs)
- **Testing & Linting:** [Vitest](https://vitest.dev/), [Oxlint](https://oxc.rs/)
- **Synthetic Data:** All built-in presets, unit test inputs, and runtime synthetic EXIF photos use 100% fictional data (RFC 2606 reserved domains, RFC 5737 documentation IPs, sandbox test card format, NANP `555-01xx` format, and Null Island `0.0000°, 0.0000°` GPS).
- **AI Assistance Disclosure (SafeSpace Hacks):** AI coding assistants were used during development for scaffolding, UI iteration, refactoring, and automated unit test authoring; all detection rules, CSP headers, edge-case safeguards, and live browser verifications were reviewed and validated directly against the running application. Demo video narration uses Kokoro TTS (`af_heart`) with synthesized background music.
