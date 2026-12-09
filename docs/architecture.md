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
  UI -->|Describe Image| IMG --> KV
  IMG -->|cache miss| UNS
  MIC -->|WAV| ASSESS --> AZS
  UI -->|transcripts| MARK --> LLM
  UI --> ATT --> D1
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
  B->>W: POST /api/mark (transcripts + task details)
  W->>L: rubric prompt, JSON out
  W-->>B: content score, feedback, next-time tip
  B->>B: combine, estimate pass/fail, save to D1
```

## Item score

| Task | Score |
|---|---|
| Repeat Sentence | 50% words repeated (in order) + 50% speech (mean of accuracy, fluency, prosody) |
| Describe Image, Retell Story | 60% content (LLM) + 40% speech |
| Listen and Answer | content only (correct / partly / wrong) |

Pass estimate: average of the four task scores ≥ 60 and no task below 45. Borderline: ≥ 52 and none below 35.
This is our own rule. Pearson does not publish its cut score.
