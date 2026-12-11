# CLAUDE.md

- Cloudflare Worker (`src/worker.js`) + static app in `public/` (vanilla JS, no build step).
- Never put secrets in code or `wrangler.jsonc`. Secrets: ACCESS_CODE, AZURE_SPEECH_KEY, AZURE_SPEECH_REGION, ANTHROPIC_API_KEY / OPENCODE_API_KEY.
- `MOCK=1` is for local tests and PR previews (the `previews` block in wrangler.jsonc) only; never set it at the top level of wrangler.jsonc.
- Questions live in `public/js/bank.js` (20 mocks, original content, never real Pearson items).
- Describe Image photos are in `public/js/photos.js`: free Unsplash License photos only (ids start `photo-`, never `premium_photo-`/Unsplash+), wide (landscape) only, like the real test. `keys` must describe what is really in the photo. Served through `/api/img` (cached in KV).
- Before a PR: `python3 tests/make_fake_mic.py && npm run dev:mock` then `BASE=http://localhost:8787 python3 tests/e2e.py` must exit 0.
- Keep docs/architecture.md (Mermaid) in step with changes.
