# AGLIS DocScan — Acronym Intelligence Engine v5.0

**Professional-grade acronym intelligence for India's educational and government documents.**

Built with React + TypeScript + Vite. Deployable to Vercel in one click.

## Features

- **Document Upload** — PDF, DOCX, TXT/CSV parsing (fully client-side)
- **Smart Extraction** — Tabular, inline, dash-pattern, and keyword detection
- **AI Scan** — Claude API for additional acronym extraction
- **Knowledge Base** — 1,175+ built-in acronyms across 7 categories
- **Smart Suggest** — Edit-distance KB search + AI-powered online lookup
- **Acronym Generator** — First/last/mid/vowel/nth/custom letter patterns
- **Import** — Bulk import from TXT/CSV files
- **Export** — CSV, Excel, JSON, TXT
- **Saved Bookmarks** — Save and export favourite acronyms
- **Category Management** — Add, rename, move entries across categories
- **100% Offline** (except AI Scan + Smart Suggest Online modes)
- **NEP 2020 / Samagra Shiksha aligned**

## Quick Start

```bash
npm install
npm run dev
```

## Build & Deploy

```bash
npm run build
# Deploy dist/ folder to Vercel, Netlify, or any static host
```

### Vercel (recommended)
1. Push this repo to GitHub
2. Import in [vercel.com](https://vercel.com)
3. Framework: **Vite** — Build command: `npm run build` — Output: `dist`
4. Deploy ✓

## Tech Stack

- React 19 + TypeScript
- Vite 8
- PDF.js (CDN) — client-side PDF parsing
- Mammoth.js (CDN) — client-side DOCX parsing
- SheetJS/XLSX (CDN) — Excel export
- Font Awesome 6 (CDN)
- Anthropic Claude API (optional, for AI Scan + Smart Suggest)
- Zero backend — all processing in browser

## Categories

| Category | Description |
|----------|-------------|
| Science  | Biology, Chemistry, Physics, Research |
| Tech     | Computing, Networks, Software, Hardware |
| Govt     | Indian Government, Schemes, Policies |
| Edu      | Education, Universities, NEP 2020 |
| Medical  | Health, Medicine, Public Health |
| Defence  | Military, Strategic, Security |
| General  | Cross-domain and miscellaneous |

---

*AGLIS — Acronym Generator for Learning, Innovation & Student Success*
