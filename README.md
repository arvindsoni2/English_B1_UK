# English B1 UK — speaking & listening test simulator

Practice simulator for **PTE Home B1**, the UK English test for British citizenship. Twenty-five full timed mock
tests (plus a mixed mock drawn from all twenty-five), a guided home dashboard with progress charts, word practice for mispronounced words, and per-task practice (from one mock or mixed from all twenty-five), with real photos for Describe Image (plus bar, line, pie and table charts in mocks 22–25), with British audio, real microphone recording, pronunciation scoring
(Azure Speech) and examiner-style content feedback (an LLM).

Independent practice tool. Not affiliated with Pearson. All questions are original. Describe Image photos are from
[Unsplash](https://unsplash.com) under the [Unsplash License](https://unsplash.com/license); each photo is credited in the review screens. The charts are drawn for this simulator (`tools/make_charts.py`).

## Life in the UK handbook

The site also hosts a study guide for the **Life in the UK Test**, the other test for settlement and British citizenship,
at [`/life-in-the-uk/`](public/life-in-the-uk/index.html). There is a link to it in the top bar. It has ten "floors" and 58 chapters built on the
official handbook *Life in the United Kingdom: A Guide for New Residents* (3rd edition). There are maps, timelines,
flip cards, memory tricks, a quiz and a practice bank on each floor, a revision kit, a search box (press /) and a timed 24-question
mock test. It is a single self-contained page; its pictures come from Wikimedia Commons, with the author and licence
under each one. It was moved here from the [arvindsoni2/Learning](https://github.com/arvindsoni2/Learning) repository.

- What and why: [docs/PRD.md](docs/PRD.md)
- How it works: [docs/architecture.md](docs/architecture.md)

## Stack
Cloudflare Worker with static assets · D1 (results) · KV (cached audio) · Workers AI (fallback marker) ·
Azure AI Speech (British TTS, speech-to-text, pronunciation assessment) · vanilla JS front end (no build step).

## Set up (one time)

### 1. Azure Speech (free tier)
1. In the Azure portal, create a **Speech** resource. Pricing tier **Free F0**, region **UK South**.
2. Open **Keys and Endpoint**. Copy **Key 1** and the **Location/Region** (for example `uksouth`).

### 2. Cloudflare
The D1 database (`english-b1-uk`, with the `attempts` table) and the KV namespace (`english-b1-uk-audio`)
already exist, and their ids are in `wrangler.jsonc`.

1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Import a repository** → `arvindsoni2/English_B1_UK`.
   Keep the default deploy command (`npx wrangler deploy`). Every merge to `main` then deploys.
2. In the Worker → **Settings → Variables and Secrets**, add these as **Secrets**. The names must match exactly (capitals and underscores); the site only looks for these names:

| Name | Value |
|---|---|
| `ACCESS_CODE` | a family passcode (needed to use the site) |
| `AZURE_SPEECH_KEY` | Key 1 from Azure |
| `AZURE_SPEECH_REGION` | e.g. `uksouth` |
| `ANTHROPIC_API_KEY` *or* `OPENCODE_API_KEY` | optional, see below |

### 3. Content marking: pick one
The Worker picks automatically: `ANTHROPIC_API_KEY`, then `OPENCODE_API_KEY`, then Workers AI.

| Option | What you set | Notes |
|---|---|---|
| Claude API (current choice) | `ANTHROPIC_API_KEY` (from console.anthropic.com) | Best feedback. Default model `claude-sonnet-5-5`; a `MARK_MODEL` is only used if it starts with `claude-`. A chat subscription login can't be used by a server; it needs a Console API key. Max, Ultra and Team plans include monthly API credits for a key from the linked Console organisation. |
| OpenCode Go | `OPENCODE_API_KEY` | Not recommended: OpenCode says Go is for coding agents and monitors its traffic. |
| Workers AI (fallback) | nothing | Free daily allowance on Cloudflare. Default `@cf/meta/llama-3.3-70b-instruct-fp8-fast`; override with a `MARK_MODEL` that starts with `@cf/`. Asks for strict JSON and retries once if the model can't manage it. |

## Deploys
Cloudflare Workers Builds deploys every merge to `main` on Cloudflare's own servers, not GitHub Actions,
so the **Actions** tab on GitHub stays empty. That's expected. To see a build, open
**Workers & Pages → english-b1-uk → Deployments**. Once Cloudflare's GitHub app has access to the repo,
each commit also gets a Cloudflare check on GitHub.

Each PR also gets a **preview** build (`npx wrangler preview`) with its own URL. Previews run in test mode (see the `previews` block in `wrangler.jsonc`): scores are fake, and they never touch production data or keys.

A production build only starts when something new lands on `main`. If a build failed or was missed, retry it from
the Deployments page, or merge the next change.

To check what's live, open `/api/status`: it shows which services are configured, without revealing secrets.

## Local development
```bash
npm install
cp .dev.vars.example .dev.vars   # fill in keys
npx wrangler d1 migrations apply english-b1-uk --local
npm run dev                       # http://localhost:8787
```

## Tests
Mock mode (`MOCK=1`) fakes Azure and the marker, so the whole flow runs without keys.
Chrome plays a generated WAV as the microphone.
```bash
pip install playwright
python3 tests/make_fake_mic.py
npm run dev:mock                  # passcode "test"
BASE=http://localhost:8787 python3 tests/e2e.py   # screenshots in tests/out/
```

## Costs
Azure's free tier gives 5 audio hours a month of speech-to-text and pronunciation assessment, and
0.5 million characters of neural text-to-speech. Prompt audio is generated once and cached in KV.
A full mock sends roughly 7–12 minutes of speech, and free speech is sent twice (transcribe, then
assess), so the free tier covers roughly 12–20 full mocks a month plus practice. Check the Azure portal
for current limits.
