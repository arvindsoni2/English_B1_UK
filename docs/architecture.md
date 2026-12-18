# Architecture

One Cloudflare Worker serves the static app (`public/`) and a small API (`src/worker.js`).
Everything that needs a secret happens in the Worker. The browser never sees a key.

```mermaid
flowchart LR
  subgraph Browser
    UI[Test driver UI<br/>public/js/app.js]
    MIC[Mic recorder<br/>AudioWorklet → 16 kHz WAV<br/>silence detection]
  end
  subgraph Worker[Cloudflare Worker]
    AUTH[/api/login<br/>passcode cookie/]
    TTS[/api/tts/]
    IMG[/api/img/]
    ASSESS[/api/assess/]
    HEALTH[/api/health<br/>0.5 s silence check/]
    MARK[/api/mark/]
    ATT[/api/attempts/]
  end
  KV[(KV: AUDIO<br/>cached prompt MP3s + photos)]
  UNS[Unsplash<br/>free-licence photos]
  D1[(D1: attempts)]
  AZT[Azure neural TTS<br/>en-GB voices]
  AZS[Azure speech-to-text +<br/>pronunciation assessment]
  LLM[Claude API (default) /<br/>Workers AI fallback]

  UI --> AUTH
  UI -->|prompt text| TTS --> KV
  TTS -->|cache miss| AZT
  UI -->|"Describe Image: photos fetched at test start<br/>25 s prep starts once the photo shows<br/>3 tries, then Try again"| IMG --> KV
  IMG -->|cache miss, 1 retry, 10 s timeout| UNS
  UI -->|"charts (mocks 22-25)<br/>/charts/*.svg, static"| CH[public/charts<br/>tools/make_charts.py]
  UI -->|top bar link| LITU[/life-in-the-uk/<br/>Life in the UK handbook<br/>static page + img/]
  MIC -->|WAV| ASSESS --> AZS
  UI -->|before a test, and to retry| HEALTH --> AZS
  UI -->|transcripts| MARK --> LLM
  UI --> ATT --> D1
```

## Home screen (guided dashboard)

The home page is built in the browser from past attempts (D1, with a localStorage copy).
It answers "what do I do next?" on one screen; the test screens keep the test-centre look.

```mermaid
flowchart TD
  ATT[(Past attempts<br/>newest first)] --> NEXT[Next step<br/>first mock not taken,<br/>else lowest last score]
  ATT --> TRACK[25-mock tracker<br/>colour = last result]
  ATT --> L3[Last 3 mocks]
  L3 --> READY[How ready you are<br/>same rule as results:<br/>avg 60+, no task below 45]
  L3 --> TASKS[Practise one task<br/>weakest first, bar vs 60]
  ATT --> TIPS[Work on next<br/>latest tips]
  ATT --> WL[Words to practise<br/>problem words from all mocks,<br/>minus words said well since]
  WL --> WP((word practice<br/>hear, say, score via /api/assess;<br/>80+ takes it off the list))
  ATT --> PROG[Your progress<br/>4 small line charts, last 12 mocks,<br/>dashed pass line at 60]
  ATT --> REC[Recent results<br/>+ All results table]
  NEXT --> RUN((run mock))
  TRACK --> RUN
  MIX[Mixed mock<br/>17 + 4 + 3 + 4×3 drawn<br/>from all 25] --> RUN
  TASKS --> PR((run practice))
```

## Marking pipeline

```mermaid
sequenceDiagram
  participant B as Browser
  participant W as Worker
  participant A as Azure Speech
  participant L as LLM
  B->>B: beep, record until time or 3 s silence
  B-->>W: POST /api/assess (WAV, reference text for Repeat Sentence)
  Note over W: split into ≤29 s pieces (Azure limit is 30 s)
  alt Repeat Sentence (scripted)
    W->>A: recognise + assess against the sentence
  else free speech
    W->>A: recognise (transcript)
    W->>A: assess against its own transcript
  end
  W-->>B: transcript, accuracy, fluency, prosody, per-word errors
  opt Azure refuses (monthly limit used up, down)
    W-->>B: 503 "Speech scoring is not available right now"
    B->>B: pause the test, explain, Try again via /api/health
    B->>W: re-send the answers that failed
  end
  B->>W: POST /api/mark (transcripts + task details)
  W->>L: rubric prompt, JSON out
  W-->>B: content score, feedback, next-time tip
  B->>B: combine, estimate pass/fail, save to D1
```

If any answer still can't be scored when the mock ends, those answers show "not scored"
(never 0) and the attempt is **not** saved, so an outage can't spoil the progress chart.

## Item score

| Task | Score |
|---|---|
| Repeat Sentence | 50% words repeated (in order) + 50% speech (mean of accuracy, fluency, prosody) |
| Describe Image, Retell Story | 60% content (LLM) + 40% speech |
| Listen and Answer | content only (correct / partly / wrong) |

Pass estimate: average of the four task scores ≥ 60 and no task below 45. Borderline: ≥ 52 and none below 35.
This is our own rule. Pearson does not publish its cut score.
