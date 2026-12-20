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
