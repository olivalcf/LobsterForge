# LobsterForge

**LobsterForge** is a lobster-themed OpenClaw skill builder that helps you draft and export complete skill starter packages from a guided form.

Tagline: **"Craft your claws, one skill at a time."**

## What it does
- Uses a simplified "quick mode" flow for non-technical users:
  - Fill only Skill ID, one-line description, and instructions to get started fast.
  - Open "Advanced fields" only when needed.
- Adds tooltip help (`?`) across fields and action buttons.
- Can load the full OpenRouter model catalog so users can pick from all currently available models.
- Shows generation progress in a lock overlay and blocks all other actions while AI generation is running.
- Collects skill metadata in a form mapped to `SKILL.md` fields.
- Lets you provide your OpenRouter API key and generate `SKILL.md` with AI.
- Generates local starter outputs for `manifest.json`, `index.js`, and `README.md`.
- Supports copy/download for `SKILL.md`.
- Exports a full skill folder ZIP containing:
  - `SKILL.md`
  - `manifest.json`
  - `index.js`
  - `README.md`

## API key handling
- Your OpenRouter API key is stored **only for the current browser session** (`sessionStorage`).
- The app does **not** use `localStorage` and does **not** persist keys permanently.
- Clearing the key in the UI removes it from session memory.

## Getting started
1. Open `index.html` in your browser.
2. Enter your OpenRouter API key in **Step 1** and click **Use Key for Session**.
3. Fill in skill details in **Step 2**.
4. In **Step 3**, click:
   - **🦞 Generate with AI** for `SKILL.md`
   - **🦞 Generate manifest.json** for the manifest
   - **🦞 Generate index.js skeleton** for starter code
5. In **Step 4**, edit output inline, copy/download files, or export ZIP.
6. In **Step 5**, install in OpenClaw:
   - Use **Option A** to copy a chat prompt that includes full content for `SKILL.md`, `manifest.json`, `index.js`, and `README.md`.
   - Use **Option B** to copy terminal commands and install manually.

## Tech stack
- `index.html`
- `style.css`
- `app.js`
- External CDNs: Prism.js (syntax highlighting), JSZip (ZIP export), Google Fonts (Inter)
- SEO/share assets: Open Graph + Twitter meta tags and `og-image.png`

## Project structure
```text
lobsterforge/
├── index.html
├── style.css
├── app.js
├── og-image.png
├── og-image.svg
└── README.md
```
