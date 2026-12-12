# PRD — B1 Speaking & Listening Test Simulator

## Problem
A family member is preparing for **PTE Home B1** (UK SELT for British citizenship): a 22–30 minute,
computer-based speaking and listening test, marked pass or fail. Free practice material gives the format
but no realistic timed run-through and no feedback on pronunciation.

## Goal
A private web app that feels like test day and tells the learner what to fix.

## Users
One learner (plus the family member who set it up). No accounts. A shared passcode protects paid APIs.

## Must have
- Same four tasks and counts as the real test: Repeat Sentence (17), Describe Image (4), Retell Story (3),
  Story: Listen and Answer (4 × 3 questions). Twenty-five full mocks with original content (11–20 and 21–25 added Dec 2026, same B1 level), plus a mixed mock drawn from all twenty-five. In mocks 22–25, two of the four Describe Image items are charts (bar, line, pie, table) instead of photos.
- **Strict mock**: audio once, no re-record, auto-start recording after the beep, stop on 3 s silence, no going back.
  Next is greyed out while a prompt plays or counts down, ignores double-clicks, and every answer ends on the same
  "Completed" screen, so a stray click can't skip a question or the Listen and Answer story.
- **Practice mode**: one task at a time, replay, slower audio, try again, instant feedback.
- British-English prompt audio.
- Pronunciation and fluency scores per answer, with the words that need work.
- Content marking against a B1 rubric, with a model answer for each item.
- Estimated pass / borderline / not yet, progress over time.
- Home is a guided dashboard: the next mock to take, a 25-mock tracker, how ready she is, tasks weakest first,
  the latest tips, and recent results, all on one laptop screen without scrolling through long sections.
- Word practice: every mispronounced word from all her mocks in one list. She hears each word, says it and gets a
  pronunciation score; 80 or more takes it off the list (it comes back if a later mock flags it again). Saved on the device.
- Progress: one small line chart per task over her last 12 mocks, with the pass mark marked.
- Light mode by default, with a switch in the header for dark mode (remembered on the device).
- Works in Chrome, Edge and Safari, desktop and phone.

## Not in scope
- Pearson's own scoring model or pass mark (not public).
- User accounts.

## Success
The learner can sit a full mock end to end without help, and sees her score and weak words improve across attempts.
