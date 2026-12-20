# Moderation procedure

## Automatic checks (server, before anything is published)
- Photo + caption go to OpenAI moderation. Clear violation → refused. Doubtful → not published, kept in `reviews` until a moderator decides. Fine → published.
- Captions with links or phone numbers are refused (anti-spam). Max 10 posts/day, max 5 photos waiting for review per person. Verified email required.

## Moderator screen
Set `ADMIN_UIDS` (Secret) and `VITE_ADMIN_UIDS` (Config) in Vercel to your Account ID (Profile → Settings → Account), then Redeploy. Profile → Settings → **Moderation** lists:
- doubtful photos (Approve / Delete),
- photos hidden after 3 reports (Restore / Delete).
In the Feed, the ⋯ menu of a community photo shows "Remove this photo (moderator)".

## Routine
1. Open the Moderation panel at least once a day. Member reports: Firebase console → Firestore → `userReports`.
2. Abusive member: Firebase console → Authentication → disable or delete the account.
3. Illegal content: remove within 24 h. Never download or forward child sexual abuse material; report it to Pharos (internet-signalement.gouv.fr).

## Forbidden content
See the in-app Community rules (`#rules`, file `src/pages/Legal.tsx`).
