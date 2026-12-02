# Dubu Relent 🐻 — free student organizer (proof of concept)

Static site, no build step, no paid APIs. All data is stored in your browser (localStorage + IndexedDB).

**Live:** https://jwardell15.github.io/dubu-relent/

## Features
Assignments (status, difficulty, due tags, live countdown), calendar with per-day bell schedules and tutoring tag, Tests and Exams tabs, Missing Work with photo/PDF/rubric attachments, Google Classroom import (OAuth with your own Client ID, .ics, copy-paste), Paste-to-Organize (local rule-based parser), voice notes (Web Speech API, key points, Q&A, speaker detection), Notes plus Ideas/Vault, Routine & Goals, a theme picker, Trash, JSON export/import, and a Privacy toggle.

## Local demo mode
Accounts, friends, groups/chat (cross-tab realtime), reports, bans, admin and reviews run **only in this browser**. Passwords are PBKDF2-hashed, but client-side "RLS" is not real security. For real multi-user use, add a backend such as Supabase's free tier (Auth, Postgres RLS, Realtime).

- Owner emails: set `ownerEmails` in `config.js`. When the list is empty, the first account created in a browser becomes Owner (demo setting).
- Clickjacking: a JS frame-buster (`js/framebust.js`). GitHub Pages can't send `X-Frame-Options`/`frame-ancestors` headers, so on a real host add those headers too.

## Dev
`npm test` (Node built-in test runner) · `npm start` (serves on :8080)
