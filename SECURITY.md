# Security checklist

Done in code (moderation: see MODERATION.md): no secrets in the repo, block user, report post / report user (verified email), friend-gated private chats, 10 posts/day, server-side image moderation + JPEG check, security headers, CSP (report-only), App Check (when the key is set), account deletion cleanup.

Not available / known limits: no Firebase Storage (photos live in Firestore); no scheduled backups on the Spark plan (needs Blaze); profile photos set before the server check, and board cover/pin images, are not moderated; no per-message rate limit.

Manual tests with two accounts (A and B, not friends):
- B cannot open A's private boards or private profile.
- B cannot message A, nor read A's chats.
- A blocks B: B can no longer write to A.
- A browser cannot create a post directly (only /api/post).
- Deleting A removes boards, posts, messages and username.

User side: 2FA on GitHub, Vercel, Google/Firebase, OpenAI; republish `firestore.rules` after each update.

## Added in Dec 2026
- `CRON_SECRET` protects `/api/daily` (Vercel cron). Never expose it.
- `GROQ_API_KEY` (voice transcription) lives only in Vercel, never in a `VITE_` variable.
- Voice: server-only writes, friends only, 1 per minute, 60 per day; the microphone permission is limited to this site (`Permissions-Policy: microphone=(self)`).
- Firestore rules: reactions and typing can only change the caller's own key.
- Messages are not end-to-end encrypted; the project owner can read them in the Firebase console. Say so in the privacy policy.
