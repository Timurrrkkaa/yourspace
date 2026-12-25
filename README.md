# YourSpace

**Discover. Save. Share.** — a personal digital space that combines a daily dashboard (Today), Pinterest-style inspiration boards (Boards), a personalised content feed (Feed), friends and messaging (Social) and a profile (Profile).

Stack: React 18 · TypeScript · Tailwind CSS 4 · Vite · Firebase (Authentication + Cloud Firestore).

## Getting started

```bash
npm install
cp .env.example .env        # then fill in your Firebase web app config
npm run dev
```

Other scripts: `npm run typecheck`, `npm run build`, `npm run preview`.

## Firebase setup

1. Create a project at <https://console.firebase.google.com> and register a **Web app**.
2. **Authentication → Sign-in method**: enable *Email/Password* (and *Google* if you want the Google buttons to work).
3. **Firestore Database**: create a database (Standard edition, an EU region, production mode).
4. Publish the security rules from `firestore.rules` (console → Firestore → Rules, or `npx firebase-tools deploy --only firestore:rules`).
5. Put the web config values in `.env` (see `.env.example`). These keys are not secrets; access is enforced by the Firestore rules.
6. Before deploying, add your production domain under **Authentication → Settings → Authorized domains**.

## Data model (Firestore)

| Path | Content |
|---|---|
| `users/{uid}` | profile, interests, city, likes, bookmarks, hidden posts, reminders, friends |
| `usernames/{username}` | `{ uid }` — reserves unique usernames |
| `boards/{boardId}` | `ownerId`, `name`, `description`, `visibility` (`public`/`private`), `cover`, `pinCount`, `savedSrc` |
| `boards/{boardId}/pins/{pinId}` | saved items: images, links, articles, notes |

Uploaded images (avatars, covers, pins) are resized client-side and stored as small JPEG data URLs inside the documents (1 MiB limit per document). Move to Cloud Storage when larger media is needed (requires the Blaze plan).

## Project structure

```
src/
  context/   Auth, Boards, Prefs (device-level), Toast providers
  pages/     Welcome, Setup (profile creation), Today, Boards, Feed, Social, Profile
  components/ Icon, Avatar, Modal, feed cards and save/share flows
  lib/       firebase init, boards API, weather (Open-Meteo), generated artwork, router
  data/      sample feed, sample people, World in 5 snapshot
```

## Status and roadmap

Working now (PRD Phase 1): registration, login, Google sign-in, password reset, profile creation, Today (live weather, reminders, World in 5, daily discovery), boards (create/edit/delete, covers, public/private, images/links/articles/notes), Feed (interest-based ranking, infinite scroll, like, bookmark, save to board, hide, not interested, follow topics), Social (friend list, discover, public profiles), Profile (edit, saved, settings, delete account).

Known limits / next steps:

- **Feed content and imagery are samples** (generated artwork, fictional sources). Connect a photo API (Unsplash/Pexels) and a content source.
- **World in 5 is a dated snapshot** (18 Dec 2026). Replace with a daily pipeline (scheduled Cloud Function reading news APIs/RSS, writing to Firestore).
- **Messaging is a local mock**; real-time chat (Firestore listeners) is Phase 2, as are collaborative boards and enforcement of private profiles.
- **Premium is a local demo toggle.** Use a server-verified subscription (e.g. Stripe + Cloud Functions) before charging users.
- Friend connections are one-directional (your own `friends` list); friend requests and acceptance come with Phase 2.
- Tests: the code type-checks and builds, and pages were smoke-tested against a mocked Firebase. Run it against your real project and test the rules with the Firebase emulator before launch.


## Live news (no API key)

`api/news.ts` is a Vercel serverless function that reads public RSS feeds (BBC News, BBC Sport, The Guardian),
returns clean JSON and is cached for 30 minutes. Feed, "World in 5" and "Daily discovery" all use it, so content
refreshes by itself. It only exists on Vercel (use `vercel dev` locally). Feed list: edit `SOURCES` in `api/news.ts`.
Social shows real members only. Messaging is real-time (Firestore `chats/{uidA_uidB}/messages`); re-publish `firestore.rules` after pulling.

## Push notifications (app closed)

Web Push with VAPID keys, no Firebase billing plan needed. `public/sw.js` shows notifications;
`api/notify.ts` (Vercel) sends them after a message is written, reading Firestore through the caller's own
ID token so security rules apply. Vercel env vars: `VITE_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`
(generate with `npx web-push generate-vapid-keys`). Users opt in from Social → Messages.
On iPhone, push only works once the site is added to the Home Screen (iOS 16.4+).

## Community photos (Pinterest-style)

Members publish photos from Feed → Post. Flow: the browser shrinks the photo (≈900 px JPEG, stored in Firestore)
→ `POST /api/post` → the server checks it with OpenAI's free `omni-moderation-latest` (fails closed if the check
is unavailable) → only then writes `posts/{id}` with the Firebase Admin SDK. Firestore rules forbid creating posts
from the browser, so the check cannot be bypassed. Other members can report (`/api/report`); 3 reports hide the
photo and erase its image. Authors can delete their photos (Profile → My photos). Limit: 10 photos/day/user.
Vercel env vars (type Secret): `FIREBASE_SERVICE_ACCOUNT` (the whole service-account JSON), `OPENAI_API_KEY`.
Known limits: automatic checks are not perfect (OpenAI's image model does not classify sexual content involving
minors), so keep the report button and review reports; add Terms/contact before a public launch.

## Security hardening (Dec 2026)

- Private profiles are enforced by Firestore rules (hidden from Discover; readable only by owner and people they added).
- A first message needs the recipient to be in your friends list (rules), so strangers cannot cold-message.
- Profile fields have size limits in rules. Pin links are only rendered if they start with http(s).
- Posting photos requires a verified email (checked on the server).
- `vercel.json` sets security headers (HSTS, nosniff, no framing, referrer policy). Not yet done: strict CSP, Firebase App Check,
  user blocking, Terms/Privacy pages.

## Security hardening, part 2

- **Blocking:** `users/{uid}.blocked`. Blocked people cannot message you (rules), and their photos/chats are hidden for you.
- **Legal pages:** `#terms` and `#privacy` (templates, not legal advice). Set `VITE_CONTACT_EMAIL` and `VITE_OPERATOR_NAME` in Vercel.
- **App Check:** set `VITE_RECAPTCHA_SITE_KEY`; in the Firebase console register the reCAPTCHA v3 secret and keep "Unenforced"
  until the metrics look healthy, then enforce Firestore. Server functions use the service account, which App Check does not block.
- **CSP:** enforced by the `Content-Security-Policy` header in `vercel.json`. If something stops loading, check Profile →
  Settings → "Security check" for blocked resources and add the missing source (or rename the header back to
  `Content-Security-Policy-Report-Only` while investigating).
- `api/notify.ts` now reads Firestore with the service account; `pushSubs` and `presence` are owner-only in the rules.

## Aesthetic photos (Pexels)
Add `PEXELS_API_KEY` (Secret) in Vercel and redeploy. `/api/news` then also returns Pexels photos for 11 categories (a new set every hour, cached 30 min), each credited "Photo by … / Pexels" with a link back. They mix with articles and member photos in the Feed. Without the key nothing changes.

Unsplash works too: add `UNSPLASH_ACCESS_KEY` (Secret; free demo app = 50 requests/hour, photos are cached ~1 h). Pexels and Unsplash can be used together.

## Social features (Dec 2026)
- **Community photos**: likes and comments (`/api/comment`: verified email, text moderation, 40/day).
- **Collaborative boards**: owner invites friends (`collaborators`, max 10); collaborators can add pins and leave.
- **Feed views**: For you / Friends / Explore (trending photos and popular public boards).
- **Today**: reminders with due dates, notes, and a morning push digest (`/api/daily`, Vercel cron, needs `CRON_SECRET`).
- **Boards**: list (checklist) pins.
- **Messages**: emoji reactions and replies, "is typing…", Sent/Seen.
- **Theme**: dark / light / auto, free accent colors (Profile → Appearance).

## Voice messages
Off by default. Set `VITE_VOICE=1` in Vercel to show the microphone. The server (`/api/voice`) transcribes the audio (free Groq `GROQ_API_KEY` first, paid OpenAI as fallback), moderates the transcript with OpenAI (free) and only then stores it. Recording uses the Web Audio API into an 8 kHz WAV (max 30 s) because Safari's MediaRecorder returned empty files. Limits: 1 per minute and 60 per day per person. Enable Zero Data Retention in the Groq console (Data Controls).
