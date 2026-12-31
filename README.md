# LexiRead 中文 — Taiwanese Mandarin Graded Reader PWA

A responsive, local-first Progressive Web App (PWA) for practicing **Traditional Chinese (Taiwanese Mandarin / 臺灣華語)** reading using multi-source vocabulary lists, non-restrictive grammar practice targets, graded text adaptation, and a built-in flashcard review queue.

## Features

- **Taiwanese Mandarin First**: 100% Traditional Chinese (`繁體字`) learning content weighted toward Taiwanese Mandarin vocabulary, Taiwan MOE **Zhuyin / Bopomofo (注音符號)** as primary phonetics (with toggleable Pinyin), and `zh-TW` Web Speech API audio playback.
- **Multi-Source Deduplicated Vocabulary**:
  - **Dangdai Textbook (當代中文課程)**: Books 1–6 (`4,951` entries across 74 lessons) in a 3-level nested tree (`Dangdai Textbook → Book → Lesson`).
  - **TOCFL**: Official Levels 1–5 word list (`7,719` per-level entries, `7,261` globally unique words) with individual level toggles.
  - **Learned from Reading** + custom sources with automatic cross-source deduplication and AI-assisted bulk word import.
- **Dedicated Grammar Library**: Complete **Dangdai Books 1–6** grammar syllabus (`311` patterns with examples, Taiwan MOE Zhuyin, and English translations), search, pagination, and AI bulk grammar import.
- **i+1 Reader & Graded Translator**:
  - Whole-word tap-to-inspect popovers (play `zh-TW` audio, reveal Zhuyin/Pinyin, reveal definition, or update Known/Review/Hard status).
  - Multi-select **Vocabulary Priority Focus** and **Grammar Priority Focus** tree selectors.
  - Works out of the box in **Offline Demo Mode**, or connect **Google Gemini** / any **OpenAI-compatible API** in **Settings** (stored locally in IndexedDB).
- **Flashcards & Local-First Backup**: Review/Hard flashcard queue with full JSON export/import backup and offline PWA service worker caching.

## Local Development

```bash
npm install
npm run dev
```

Build and lint:

```bash
npm run lint
npm run build
npm run preview
```

## Deploying to Cloudflare Pages via GitHub Actions

This repository includes [`.github/workflows/deploy-cloudflare.yml`](.github/workflows/deploy-cloudflare.yml), which automatically lints, builds, and deploys `dist/` to **Cloudflare Pages** on every push to `main` (and via manual workflow dispatch).

### One-Time Setup

1. **Create a Cloudflare Pages project** (or use an existing one):
   - In the [Cloudflare Dashboard](https://dash.cloudflare.com/), go to **Workers & Pages → Create → Pages → Direct Upload** (or create via CLI: `npx wrangler pages project create lexiread-zh --production-branch=main`) and name it `lexiread-zh` (or your custom name).
2. **Create a Cloudflare API Token**:
   - Go to **My Profile → API Tokens → Create Token** and grant **Account → Cloudflare Pages → Edit** permission.
3. **Add GitHub Repository Secrets** (`Settings → Secrets and variables → Actions → Secrets`):
   - `CLOUDFLARE_API_TOKEN`: your Cloudflare API token
   - `CLOUDFLARE_ACCOUNT_ID`: your Cloudflare Account ID (found on the right sidebar of your Cloudflare dashboard)
4. *(Optional)* **Custom Project Name** (`Settings → Secrets and variables → Actions → Variables`):
   - `CLOUDFLARE_PAGES_PROJECT`: set this if your Cloudflare Pages project name is different from `lexiread-zh`.

Once secrets are configured, push to `main` or trigger **Actions → Deploy to Cloudflare Pages → Run workflow**.
